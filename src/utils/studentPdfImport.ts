import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type { CurriculumCourse } from '../types/curriculum';
import type { StudentImportDraft } from '../types/student';
import { cleanPdfStr, type PositionedTextItem } from './pdfParserCore';
import {
  createBrowserOcrWorker,
  recognizeTranscriptCanvasWithOcr,
} from './studentOcrImport';
import {
  parseOcrLinesToStudentRecords,
  type OcrLineInput,
} from './studentOcrParserCore';
import {
  analyzeStudentPdfPages,
  parseStudentResultsFromPdfPages,
  type HandwrittenCellDetection,
  type PdfAnnotationLite,
  type PdfHandwrittenPageMeta,
  type StudentPdfPageInput,
} from './studentPdfParserCore';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function rectsOverlap(
  a: [number, number, number, number],
  b: [number, number, number, number],
  padding = 4,
): boolean {
  return (
    a[0] <= b[2] + padding &&
    a[2] >= b[0] - padding &&
    a[1] <= b[3] + padding &&
    a[3] >= b[1] - padding
  );
}

function isPastelHighlightPixel(r: number, g: number, b: number): boolean {
  // Light-blue / cyan / yellow / pink highlighter strokes over white paper remain bright
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  if (luminance >= 170) return true;
  if (b > 175 && g > 155 && r > 110) return true;
  return false;
}

async function renderPageToCanvas(
  page: pdfjsLib.PDFPageProxy,
  viewport: pdfjsLib.PageViewport,
  annotationMode: number,
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({
    canvas,
    viewport,
    annotationMode,
    intent: 'any',
  }).promise;
  return canvas;
}

async function detectHandwrittenCellsOnPage(
  page: pdfjsLib.PDFPageProxy,
  meta: PdfHandwrittenPageMeta,
): Promise<HandwrittenCellDetection[]> {
  if (typeof document === 'undefined' || meta.unmatchedRows.length === 0) {
    return [];
  }

  // Only render pages that have Stamp/Ink annotations OR have a curriculum table with zero machine-readable grades (flattened fallback)
  const shouldInspectCanvas =
    meta.hasValidHandwrittenAnnot ||
    (meta.hasCurriculumTableHeader && meta.matchedCount === 0);

  if (!shouldInspectCanvas) return [];

  const candidateRows = meta.hasValidHandwrittenAnnot
    ? meta.unmatchedRows.filter((row) =>
        meta.handwrittenAnnotRects.some((annotRect) =>
          rectsOverlap(row.cellRect, annotRect, 5),
        ),
      )
    : meta.unmatchedRows;

  if (candidateRows.length === 0) return [];

  const scale = 1.6;
  const viewport = page.getViewport({ scale });

  let annotCanvas: HTMLCanvasElement | null = null;
  let baseCanvas: HTMLCanvasElement | null = null;
  let cropCanvas: HTMLCanvasElement | null = null;

  try {
    annotCanvas = await renderPageToCanvas(
      page,
      viewport,
      pdfjsLib.AnnotationMode.ENABLE,
    );
    const annotCtx = annotCanvas.getContext('2d', { willReadFrequently: true });
    if (!annotCtx) return [];

    let baseCtx: CanvasRenderingContext2D | null = null;
    if (meta.hasValidHandwrittenAnnot) {
      baseCanvas = await renderPageToCanvas(
        page,
        viewport,
        pdfjsLib.AnnotationMode.DISABLE,
      );
      baseCtx = baseCanvas.getContext('2d', { willReadFrequently: true });
    }

    cropCanvas = document.createElement('canvas');
    const cropCtx = cropCanvas.getContext('2d');

    const detections: HandwrittenCellDetection[] = [];
    const canvasW = annotCanvas.width;
    const canvasH = annotCanvas.height;

    for (const row of candidateRows) {
      const p1 = viewport.convertToViewportPoint(
        row.cellRect[0],
        row.cellRect[1],
      );
      const p2 = viewport.convertToViewportPoint(
        row.cellRect[2],
        row.cellRect[3],
      );
      const minX = Math.max(0, Math.floor(Math.min(p1[0], p2[0])));
      const maxX = Math.min(canvasW, Math.ceil(Math.max(p1[0], p2[0])));
      const minY = Math.max(0, Math.floor(Math.min(p1[1], p2[1])));
      const maxY = Math.min(canvasH, Math.ceil(Math.max(p1[1], p2[1])));

      const boxW = maxX - minX;
      const boxH = maxY - minY;
      if (boxW < 10 || boxH < 8) continue;

      let darkInkCount = 0;

      if (baseCtx) {
        // Diff ENABLE vs DISABLE to cancel out table borders cleanly
        const annotData = annotCtx.getImageData(minX, minY, boxW, boxH).data;
        const baseData = baseCtx.getImageData(minX, minY, boxW, boxH).data;
        for (let i = 0; i < annotData.length; i += 4) {
          const a1 = annotData[i + 3];
          if (a1 < 40) continue;
          const r1 = annotData[i];
          const g1 = annotData[i + 1];
          const b1 = annotData[i + 2];
          const diff =
            Math.abs(r1 - baseData[i]) +
            Math.abs(g1 - baseData[i + 1]) +
            Math.abs(b1 - baseData[i + 2]);
          if (diff < 85) continue;
          if (isPastelHighlightPixel(r1, g1, b1)) continue;
          darkInkCount += 1;
        }
      } else {
        // Flattened PDF fallback: inspect inset interior away from black cell borders
        const insetX = Math.min(7, Math.floor(boxW / 5));
        const insetY = Math.min(5, Math.floor(boxH / 5));
        const innerW = boxW - insetX * 2;
        const innerH = boxH - insetY * 2;
        if (innerW >= 6 && innerH >= 6) {
          const innerData = annotCtx.getImageData(
            minX + insetX,
            minY + insetY,
            innerW,
            innerH,
          ).data;
          for (let i = 0; i < innerData.length; i += 4) {
            const a1 = innerData[i + 3];
            if (a1 < 40) continue;
            const r1 = innerData[i];
            const g1 = innerData[i + 1];
            const b1 = innerData[i + 2];
            if (isPastelHighlightPixel(r1, g1, b1)) continue;
            const luminance = 0.299 * r1 + 0.587 * g1 + 0.114 * b1;
            if (luminance < 155) {
              darkInkCount += 1;
            }
          }
        }
      }

      if (darkInkCount >= 12) {
        let previewUrl: string | undefined;
        if (cropCtx) {
          cropCanvas.width = boxW;
          cropCanvas.height = boxH;
          cropCtx.clearRect(0, 0, boxW, boxH);
          cropCtx.drawImage(
            annotCanvas,
            minX,
            minY,
            boxW,
            boxH,
            0,
            0,
            boxW,
            boxH,
          );
          previewUrl = cropCanvas.toDataURL('image/png');
        }
        detections.push({
          courseCode: row.courseCode,
          previewUrl,
        });
      }
    }

    return detections;
  } finally {
    if (annotCanvas) {
      annotCanvas.width = 0;
      annotCanvas.height = 0;
    }
    if (baseCanvas) {
      baseCanvas.width = 0;
      baseCanvas.height = 0;
    }
    if (cropCanvas) {
      cropCanvas.width = 0;
      cropCanvas.height = 0;
    }
  }
}

export async function parseStudentResultsPdf(
  file: File,
  publishedCourses: CurriculumCourse[],
  startPage?: number,
  endPage?: number,
): Promise<StudentImportDraft> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;
  const totalPages = pdf.numPages;

  // Default to pages 5-10 when the uploaded PDF matches the 17-page curriculum form; otherwise scan all pages
  const defaultStart = totalPages >= 10 ? 5 : 1;
  const defaultEnd = totalPages >= 10 ? 10 : totalPages;

  const safeStart = Math.max(
    1,
    Math.min(startPage ?? defaultStart, totalPages),
  );
  const safeEnd = Math.max(
    safeStart,
    Math.min(endPage ?? defaultEnd, totalPages),
  );

  const pages: StudentPdfPageInput[] = [];
  const pdfPageProxies = new Map<number, pdfjsLib.PDFPageProxy>();

  for (let pageNum = safeStart; pageNum <= safeEnd; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    pdfPageProxies.set(pageNum, page);

    const [content, rawAnnots] = await Promise.all([
      page.getTextContent(),
      page.getAnnotations({ intent: 'any' }),
    ]);

    const items: PositionedTextItem[] = [];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const cleaned = cleanPdfStr(item.str);
      if (!cleaned) continue;
      const transform = item.transform;
      const x = typeof transform?.[4] === 'number' ? transform[4] : 0;
      const y = typeof transform?.[5] === 'number' ? transform[5] : 0;
      items.push({ x, y, str: cleaned });
    }

    const annotations: PdfAnnotationLite[] = rawAnnots.map((annot) => {
      const rec = annot as unknown as {
        subtype?: string;
        rect?: number[];
        contentsObj?: { str?: string };
        contents?: string;
        textPosition?: number[];
      };
      return {
        subtype: rec.subtype ?? '',
        rect: Array.isArray(rec.rect) ? rec.rect : [],
        contentsStr: rec.contentsObj?.str ?? rec.contents ?? '',
        textPosY:
          Array.isArray(rec.textPosition) &&
          typeof rec.textPosition[1] === 'number'
            ? rec.textPosition[1]
            : undefined,
      };
    });

    pages.push({
      pageNumber: pageNum,
      items,
      annotations,
    });
  }

  const pageMetas = analyzeStudentPdfPages(pages, publishedCourses);
  const handwrittenDetectionsByPage = new Map<number, HandwrittenCellDetection[]>();

  for (const meta of pageMetas) {
    const pageProxy = pdfPageProxies.get(meta.pageNumber);
    if (!pageProxy) continue;
    const detections = await detectHandwrittenCellsOnPage(pageProxy, meta);
    if (detections.length > 0) {
      handwrittenDetectionsByPage.set(meta.pageNumber, detections);
    }
  }

  const textAndAnnotDraft = parseStudentResultsFromPdfPages(
    pages,
    file.name,
    totalPages,
    publishedCourses,
    handwrittenDetectionsByPage,
  );

  // If no selectable text or annotation records were found, check if pages are image-only scans/screenshots and run browser-side OCR
  const imageOnlyPages = pages.filter(
    (p) => p.items.length < 15 && p.annotations.length === 0,
  );

  if (
    textAndAnnotDraft.rows.length === 0 &&
    imageOnlyPages.length > 0 &&
    typeof document !== 'undefined'
  ) {
    const worker = await createBrowserOcrWorker();
    const allOcrLines: OcrLineInput[] = [];
    const ocrPages: number[] = [];

    try {
      for (const imgPage of imageOnlyPages) {
        const pageProxy = pdfPageProxies.get(imgPage.pageNumber);
        if (!pageProxy) continue;
        const viewport = pageProxy.getViewport({ scale: 3.5 });
        const pageCanvas = await renderPageToCanvas(
          pageProxy,
          viewport,
          pdfjsLib.AnnotationMode.ENABLE,
        );
        try {
          const lines = await recognizeTranscriptCanvasWithOcr(
            pageCanvas,
            imgPage.pageNumber,
            worker,
          );
          if (lines.length > 0) {
            ocrPages.push(imgPage.pageNumber);
            allOcrLines.push(...lines);
          }
        } finally {
          pageCanvas.width = 0;
          pageCanvas.height = 0;
        }
      }
    } finally {
      await worker.terminate();
    }

    const ocrParsed = parseOcrLinesToStudentRecords(
      allOcrLines,
      publishedCourses,
    );

    if (ocrParsed.records.length > 0) {
      const parserNotices: string[] = [
        `ไฟล์ PDF นี้เป็นภาพถ่าย/ภาพหน้าจอในเอกสาร (ไม่พบข้อความ Text Layer) ระบบจึงใช้ OCR ในเบราว์เซอร์อ่านข้อมูลหน้า ${ocrPages.join(', ')} โดยอัตโนมัติ (ไม่มีค่าใช้จ่าย และไม่อัปโหลดไฟล์)`,
        `สกัดรายวิชาได้ ${ocrParsed.records.length} รายวิชา (อ่านอัตโนมัติชัดเจน ${ocrParsed.autoMatchedCount} วิชา · แนะนำตรวจสอบเทียบกับภาพ ${ocrParsed.needsReviewCount} วิชา)`,
      ];

      return {
        sourceFileName: file.name,
        sourceFormat: 'pdf',
        importedAt: new Date().toISOString(),
        rows: ocrParsed.records,
        skippedBlankCount: 0,
        parserNotices,
        pdfHandwrittenPages: ocrParsed.needsReviewCount > 0 ? ocrPages : [],
        pdfHandwrittenDetectedCount: ocrParsed.needsReviewCount,
      };
    }
  }

  return textAndAnnotDraft;
}
