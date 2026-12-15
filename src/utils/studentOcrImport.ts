import { createWorker, PSM, type Block, type Worker } from 'tesseract.js';
import type { CurriculumCourse } from '../types/curriculum';
import type { StudentImportDraft } from '../types/student';
import {
  parseOcrLinesToStudentRecords,
  type OcrLineInput,
} from './studentOcrParserCore';

function findContentBounds(
  canvas: HTMLCanvasElement,
): { x: number; y: number; w: number; h: number } | null {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const { width, height } = canvas;
  const imgData = ctx.getImageData(0, 0, width, height).data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  // Sample every 2nd pixel for speed on large canvases
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const idx = (y * width + x) * 4;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      const a = imgData[idx + 3];
      if (a < 30) continue;
      if (r < 240 || g < 240 || b < 240) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) return null;

  const pad = 16;
  const cx = Math.max(0, minX - pad);
  const cy = Math.max(0, minY - pad);
  const cw = Math.min(width - cx, maxX - cx + pad);
  const ch = Math.min(height - cy, maxY - cy + pad);

  return { x: cx, y: cy, w: cw, h: ch };
}

function detectTwoColumnTableLayout(
  canvas: HTMLCanvasElement,
  bounds: { x: number; y: number; w: number; h: number },
): boolean {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || bounds.w < 400) return false;

  const data = ctx.getImageData(bounds.x, bounds.y, bounds.w, bounds.h).data;
  let leftTextPixels = 0;
  let rightTextPixels = 0;
  let midTextPixels = 0;

  // Check dark text pixels in Left Course Zone (4%..24%), Center Divider (49.2%..50.8%), Right Course Zone (52%..72%)
  for (let y = 0; y < bounds.h; y += 3) {
    for (let x = 0; x < bounds.w; x += 2) {
      const idx = (y * bounds.w + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      if (lum >= 120) continue;

      const fx = x / bounds.w;
      if (fx >= 0.04 && fx <= 0.24) leftTextPixels += 1;
      else if (fx >= 0.492 && fx <= 0.508) midTextPixels += 1;
      else if (fx >= 0.52 && fx <= 0.72) rightTextPixels += 1;
    }
  }

  // Two-column transcripts have substantial dark text in both left and right halves
  return leftTextPixels > 60 && rightTextPixels > 60 && midTextPixels < leftTextPixels * 0.45;
}

function cropLinePreview(
  sourceCanvas: HTMLCanvasElement,
  y0: number,
  y1: number,
  cropHelperCanvas: HTMLCanvasElement,
): string | undefined {
  const padY = 5;
  const sy = Math.max(0, Math.floor(y0 - padY));
  const ey = Math.min(sourceCanvas.height, Math.ceil(y1 + padY));
  const sh = ey - sy;
  if (sh < 6 || sh > 120) return undefined;

  const sw = sourceCanvas.width;
  cropHelperCanvas.width = sw;
  cropHelperCanvas.height = sh;
  const ctx = cropHelperCanvas.getContext('2d');
  if (!ctx) return undefined;

  ctx.clearRect(0, 0, sw, sh);
  ctx.drawImage(sourceCanvas, 0, sy, sw, sh, 0, 0, sw, sh);
  return cropHelperCanvas.toDataURL('image/png');
}

function extractLinesFromBlocks(
  blocks: Block[] | null,
  regionCanvas: HTMLCanvasElement,
  pageNumber: number,
): OcrLineInput[] {
  if (!blocks || blocks.length === 0) return [];
  const results: OcrLineInput[] = [];
  const cropHelper = document.createElement('canvas');

  try {
    for (const block of blocks) {
      for (const para of block.paragraphs) {
        for (const line of para.lines) {
          const text = line.text.trim();
          if (!text) continue;
          const previewUrl = cropLinePreview(
            regionCanvas,
            line.bbox.y0,
            line.bbox.y1,
            cropHelper,
          );
          results.push({
            text,
            confidence: line.confidence,
            previewUrl,
            pageNumber,
          });
        }
      }
    }
    return results;
  } finally {
    cropHelper.width = 0;
    cropHelper.height = 0;
  }
}

export async function recognizeTranscriptCanvasWithOcr(
  canvas: HTMLCanvasElement,
  pageNumber: number,
  worker: Worker,
): Promise<OcrLineInput[]> {
  const bounds = findContentBounds(canvas) ?? {
    x: 0,
    y: 0,
    w: canvas.width,
    h: canvas.height,
  };

  const isTwoColumn = detectTwoColumnTableLayout(canvas, bounds);
  const regions = isTwoColumn
    ? [
        {
          x: bounds.x,
          y: bounds.y,
          w: Math.ceil(bounds.w * 0.505),
          h: bounds.h,
        },
        {
          x: bounds.x + Math.floor(bounds.w * 0.495),
          y: bounds.y,
          w: Math.ceil(bounds.w * 0.505),
          h: bounds.h,
        },
      ]
    : [bounds];

  const allLines: OcrLineInput[] = [];
  const regionCanvas = document.createElement('canvas');

  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    });

    for (const reg of regions) {
      // Upscale narrow table columns so small ~9px screenshots become crisp ~28px glyphs
      const targetMinWidth = isTwoColumn ? 1350 : 1800;
      const upscale = reg.w < targetMinWidth ? targetMinWidth / reg.w : 1;
      const clampedScale = Math.min(3.5, Math.max(1, upscale));

      regionCanvas.width = Math.max(1, Math.round(reg.w * clampedScale));
      regionCanvas.height = Math.max(1, Math.round(reg.h * clampedScale));

      const ctx = regionCanvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, regionCanvas.width, regionCanvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        canvas,
        reg.x,
        reg.y,
        reg.w,
        reg.h,
        0,
        0,
        regionCanvas.width,
        regionCanvas.height,
      );

      const result = await worker.recognize(regionCanvas, undefined, {
        text: true,
        blocks: true,
      });

      const lines = extractLinesFromBlocks(
        result.data.blocks,
        regionCanvas,
        pageNumber,
      );
      allLines.push(...lines);
    }

    return allLines;
  } finally {
    regionCanvas.width = 0;
    regionCanvas.height = 0;
  }
}

export async function createBrowserOcrWorker(): Promise<Worker> {
  return createWorker('eng');
}

export async function parseStudentResultsImageFile(
  file: File,
  publishedCourses: CurriculumCourse[],
): Promise<StudentImportDraft> {
  const objectUrl = URL.createObjectURL(file);
  const canvas = document.createElement('canvas');

  let worker: Worker | null = null;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error('ไม่สามารถเปิดอ่านไฟล์รูปภาพผลการเรียนได้'));
      image.src = objectUrl;
    });

    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('เบราว์เซอร์ไม่รองรับการประมวลผลภาพ Canvas');
    }
    ctx.drawImage(img, 0, 0);

    worker = await createBrowserOcrWorker();
    const lines = await recognizeTranscriptCanvasWithOcr(canvas, 1, worker);
    const parsed = parseOcrLinesToStudentRecords(lines, publishedCourses);

    const parserNotices: string[] = [
      'สกัดข้อมูลจากรูปภาพผลการเรียนด้วยระบบ OCR ในเบราว์เซอร์โดยตรง (ไม่มีค่าใช้จ่าย และไม่อัปโหลดไฟล์ต้นฉบับขึ้นเซิร์ฟเวอร์)',
      `อ่านรายวิชาได้ทั้งหมด ${parsed.records.length} รายวิชา (อ่านอัตโนมัติชัดเจน ${parsed.autoMatchedCount} วิชา · แนะนำตรวจสอบเทียบกับภาพ ${parsed.needsReviewCount} วิชา)`,
    ];

    if (parsed.records.length === 0) {
      parserNotices.push(
        'ไม่พบรหัสวิชาและเกรดจากรูปภาพนี้ กรุณาตรวจสอบว่าภาพชัดเจนไม่เบลอหรือลองใช้แท็บ "กรอกเกรดตามหลักสูตร 2566"',
      );
    }

    return {
      sourceFileName: file.name,
      sourceFormat: 'pdf',
      importedAt: new Date().toISOString(),
      rows: parsed.records,
      skippedBlankCount: 0,
      parserNotices,
      pdfHandwrittenPages: parsed.needsReviewCount > 0 ? [1] : [],
      pdfHandwrittenDetectedCount: parsed.needsReviewCount,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
    canvas.width = 0;
    canvas.height = 0;
    if (worker) {
      await worker.terminate();
    }
  }
}
