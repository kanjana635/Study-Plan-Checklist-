import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type {
  CurriculumImportDraft,
  DegreePlanImportDraft,
} from '../types/curriculum';
import {
  cleanPdfStr,
  clusterPageTextItems,
  parseCurriculumRowsFromClusters,
  parseDegreePlanRowsFromClusters,
  type PdfClusterRow,
  type PositionedTextItem,
} from './pdfParserCore';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

async function extractRowClustersFromPdfPages(
  file: File,
  startPage: number,
  endPage: number,
): Promise<{ rows: PdfClusterRow[]; totalPages: number }> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;
  const totalPages = pdf.numPages;

  const safeStart = Math.max(1, Math.min(startPage, totalPages));
  const safeEnd = Math.max(safeStart, Math.min(endPage, totalPages));
  const rows: PdfClusterRow[] = [];

  for (let pageNum = safeStart; pageNum <= safeEnd; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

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

    rows.push(...clusterPageTextItems(pageNum, items));
  }

  return { rows, totalPages };
}

export async function parseCurriculumPdf(
  file: File,
  startPage = 5,
  endPage = 10,
): Promise<CurriculumImportDraft> {
  const { rows, totalPages } = await extractRowClustersFromPdfPages(
    file,
    startPage,
    endPage,
  );
  return parseCurriculumRowsFromClusters(
    rows,
    file.name,
    startPage,
    endPage,
    totalPages,
  );
}

export async function parseDegreePlanPdf(
  file: File,
  startPage = 11,
  endPage = 17,
): Promise<DegreePlanImportDraft> {
  const { rows, totalPages } = await extractRowClustersFromPdfPages(
    file,
    startPage,
    endPage,
  );
  return parseDegreePlanRowsFromClusters(
    rows,
    file.name,
    startPage,
    endPage,
    totalPages,
  );
}
