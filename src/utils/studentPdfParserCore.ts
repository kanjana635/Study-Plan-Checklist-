import type { CurriculumCourse } from '../types/curriculum';
import type { StudentCourseRecord, StudentImportDraft } from '../types/student';
import { normalizeCourseCode } from './curriculumValidation';
import {
  clusterPageTextItems,
  type PositionedTextItem,
} from './pdfParserCore';
import {
  isKnownStudentGrade,
  matchStudentRecordToCurriculum,
  normalizeStudentGrade,
} from './studentValidation';

export interface PdfAnnotationLite {
  subtype: string;
  rect: number[];
  contentsStr: string;
  textPosY?: number;
}

export interface StudentPdfPageInput {
  pageNumber: number;
  items: PositionedTextItem[];
  annotations: PdfAnnotationLite[];
}

export interface PdfCourseCellCandidate {
  courseCode: string;
  courseTitle: string;
  credits: number;
  topY: number;
  bottomY: number;
  /** PDF coordinates [x1, y1, x2, y2] around the Grade box for this row */
  cellRect: [number, number, number, number];
}

export interface PdfHandwrittenPageMeta {
  pageNumber: number;
  hasCurriculumTableHeader: boolean;
  hasValidHandwrittenAnnot: boolean;
  handwrittenAnnotRects: Array<[number, number, number, number]>;
  matchedCount: number;
  unmatchedRows: PdfCourseCellCandidate[];
}

export interface HandwrittenCellDetection {
  courseCode: string;
  previewUrl?: string;
}

interface ParsedPageCourseRow {
  courseCode: string;
  courseTitle: string;
  credits: number;
  topY: number;
  bottomY: number;
  textLayerGrade?: string;
}

interface ExtractedPageResult {
  pageNumber: number;
  hasCurriculumTableHeader: boolean;
  hasValidHandwrittenAnnot: boolean;
  handwrittenAnnotRects: Array<[number, number, number, number]>;
  gradeCellLeftX: number;
  gradeCellRightX: number;
  courseRows: ParsedPageCourseRow[];
  matchedRowGrades: Map<ParsedPageCourseRow, { raw: string; source: 'text' | 'annot' }>;
  freeTextExternalRecords: StudentCourseRecord[];
  fallbackTextRecords: StudentCourseRecord[];
  unmappedAnnotationCount: number;
}

function repairCourseCode(raw: string): string {
  const repaired = raw.replace(/(\d)\s+(\d)/g, '$1$2').trim();
  const normalized = normalizeCourseCode(repaired);
  return normalized.replace(/^([A-Z]{2,5})(\d{3,4})$/, '$1 $2');
}

function isValidRect(rect: number[]): boolean {
  if (!Array.isArray(rect) || rect.length < 4) return false;
  return rect.every((n) => Number.isFinite(n) && Math.abs(n) < 10000);
}

function normalizeRectTuple(rect: number[]): [number, number, number, number] {
  const x1 = Math.min(rect[0], rect[2]);
  const y1 = Math.min(rect[1], rect[3]);
  const x2 = Math.max(rect[0], rect[2]);
  const y2 = Math.max(rect[1], rect[3]);
  return [x1, y1, x2, y2];
}

function matchAnnotationToCourseRow(
  ay: number,
  courseRows: ParsedPageCourseRow[],
): ParsedPageCourseRow | null {
  let bestInSpan: ParsedPageCourseRow | null = null;
  let bestInSpanDist = Infinity;

  let bestNearby: ParsedPageCourseRow | null = null;
  let bestNearbyDist = Infinity;

  for (const row of courseRows) {
    const midY = (row.topY + row.bottomY) / 2;
    const dist = Math.abs(midY - ay);

    if (ay <= row.topY + 12 && ay >= row.bottomY - 12) {
      if (dist < bestInSpanDist) {
        bestInSpanDist = dist;
        bestInSpan = row;
      }
    } else if (dist <= 22 && dist < bestNearbyDist) {
      bestNearbyDist = dist;
      bestNearby = row;
    }
  }

  return bestInSpan ?? bestNearby;
}

function computeRowGradeCellRect(
  rowIndex: number,
  courseRows: ParsedPageCourseRow[],
  gradeCellLeftX: number,
  gradeCellRightX: number,
): [number, number, number, number] {
  const row = courseRows[rowIndex];
  const prev = rowIndex > 0 ? courseRows[rowIndex - 1] : null;
  const next = rowIndex < courseRows.length - 1 ? courseRows[rowIndex + 1] : null;

  const cellTopY =
    prev && prev.bottomY - row.topY <= 35
      ? Math.min(row.topY + 18, prev.bottomY - 8)
      : row.topY + 23;

  const cellBottomY =
    next && row.bottomY - next.topY <= 35
      ? Math.max(row.bottomY - 9, next.topY + 14)
      : row.bottomY - 9;

  return [gradeCellLeftX, cellBottomY, gradeCellRightX, cellTopY];
}

function extractSinglePage(
  page: StudentPdfPageInput,
  publishedCourses: CurriculumCourse[],
): ExtractedPageResult {
  const clusters = clusterPageTextItems(page.pageNumber, page.items);
  const codeMaxX = 96;
  const creditsMinX = 365;
  let gradeMinX = 410;
  let gradeMaxX = 485;
  let gradeCellLeftX = 419;
  let gradeCellRightX = 472;
  let hasCurriculumTableHeader = false;

  const courseCodeStrictRegex = /^[A-Z]{2,5}\s\d{3,4}$/;
  const courseRows: ParsedPageCourseRow[] = [];

  for (const row of clusters) {
    if (
      row.joinedText.includes('รหัสวิชา') &&
      (row.joinedText.includes('รายชื่อวิชา') || row.joinedText.includes('เกรด'))
    ) {
      hasCurriculumTableHeader = true;
      const gradeH = row.items.find((it) => it.str.includes('เกรด'));
      const prereqH = row.items.find((it) =>
        it.str.includes('วิชาบังคับก่อน'),
      );
      if (gradeH) {
        gradeMinX = gradeH.x - 22;
        gradeMaxX = prereqH
          ? Math.min(prereqH.x - 18, gradeH.x + 36)
          : gradeH.x + 40;
        gradeCellLeftX = gradeH.x - 15;
        gradeCellRightX = gradeH.x + 37;
      }
      continue;
    }

    if (
      row.y < 55 &&
      (row.joinedText.includes('หลักสูตรปริญญาตรี') ||
        row.joinedText.includes('ปีการศึกษา'))
    ) {
      continue;
    }

    const codeStr = repairCourseCode(
      row.items
        .filter((it) => it.x < codeMaxX)
        .map((it) => it.str)
        .join(' '),
    );

    if (courseCodeStrictRegex.test(codeStr)) {
      const titleStr = row.items
        .filter((it) => it.x >= codeMaxX && it.x < creditsMinX)
        .map((it) => it.str)
        .join(' ')
        .trim();

      const creditStr = row.items
        .filter((it) => it.x >= creditsMinX && it.x < gradeMinX)
        .map((it) => it.str)
        .join(' ')
        .trim();

      const gradeStr = row.items
        .filter((it) => it.x >= gradeMinX && it.x <= gradeMaxX)
        .map((it) => it.str)
        .join(' ')
        .trim();

      const parsedCredit = Number(creditStr);
      const credits =
        creditStr !== '' &&
        !Number.isNaN(parsedCredit) &&
        parsedCredit >= 0 &&
        parsedCredit <= 12
          ? parsedCredit
          : 3;

      courseRows.push({
        courseCode: codeStr,
        courseTitle: titleStr || codeStr,
        credits,
        topY: row.y,
        bottomY: row.y,
        textLayerGrade:
          gradeStr && isKnownStudentGrade(normalizeStudentGrade(gradeStr))
            ? gradeStr
            : undefined,
      });
    } else if (
      courseRows.length > 0 &&
      !row.joinedText.startsWith('กลุ่มวิชา') &&
      !row.joinedText.startsWith('รวม')
    ) {
      const last = courseRows[courseRows.length - 1];
      if (
        last.topY - row.y <= 30 &&
        row.items.some((it) => it.x >= codeMaxX && it.x < creditsMinX)
      ) {
        last.bottomY = row.y;
        const extraTitle = row.items
          .filter((it) => it.x >= codeMaxX && it.x < creditsMinX)
          .map((it) => it.str)
          .join(' ')
          .trim();
        if (extraTitle) {
          last.courseTitle = `${last.courseTitle} ${extraTitle}`.trim();
        }
        if (!last.textLayerGrade) {
          const extraGrade = row.items
            .filter((it) => it.x >= gradeMinX && it.x <= gradeMaxX)
            .map((it) => it.str)
            .join(' ')
            .trim();
          if (
            extraGrade &&
            isKnownStudentGrade(normalizeStudentGrade(extraGrade))
          ) {
            last.textLayerGrade = extraGrade;
          }
        }
      }
    }
  }

  let hasValidHandwrittenAnnot = false;
  const handwrittenAnnotRects: Array<[number, number, number, number]> = [];
  const freeTextCodeAnnots: Array<{ code: string; y: number }> = [];
  const freeTextGradeAnnots: Array<{
    raw: string;
    normalized: string;
    y: number;
  }> = [];

  for (const annot of page.annotations) {
    if (!isValidRect(annot.rect)) continue;

    if (annot.subtype === 'Stamp' || annot.subtype === 'Ink') {
      hasValidHandwrittenAnnot = true;
      handwrittenAnnotRects.push(normalizeRectTuple(annot.rect));
      continue;
    }

    if (annot.subtype !== 'FreeText') continue;
    const text = annot.contentsStr.trim();
    if (!text) continue;

    const cx = (annot.rect[0] + annot.rect[2]) / 2;
    const ay =
      typeof annot.textPosY === 'number'
        ? annot.rect[1] + annot.textPosY
        : (annot.rect[1] + annot.rect[3]) / 2;

    if (cx >= gradeMinX && cx <= Math.max(gradeMaxX, 480)) {
      freeTextGradeAnnots.push({
        raw: text,
        normalized: normalizeStudentGrade(text),
        y: ay,
      });
    } else if (cx < 120) {
      const repaired = repairCourseCode(text);
      if (courseCodeStrictRegex.test(repaired)) {
        freeTextCodeAnnots.push({ code: repaired, y: ay });
      }
    }
  }

  const matchedRowGrades = new Map<
    ParsedPageCourseRow,
    { raw: string; source: 'text' | 'annot' }
  >();
  for (const row of courseRows) {
    if (row.textLayerGrade) {
      const normalized = normalizeStudentGrade(row.textLayerGrade);
      if (normalized) {
        matchedRowGrades.set(row, { raw: row.textLayerGrade, source: 'text' });
      }
    }
  }

  const freeTextExternalRecords: StudentCourseRecord[] = [];
  let unmappedAnnotationCount = 0;

  for (const gAnnot of freeTextGradeAnnots) {
    const matchedRow = matchAnnotationToCourseRow(gAnnot.y, courseRows);
    if (matchedRow) {
      matchedRowGrades.set(matchedRow, { raw: gAnnot.raw, source: 'annot' });
      continue;
    }

    const matchedExtCode = freeTextCodeAnnots.find(
      (c) => Math.abs(c.y - gAnnot.y) <= 18,
    );
    if (matchedExtCode) {
      freeTextExternalRecords.push(
        matchStudentRecordToCurriculum(
          {
            id: crypto.randomUUID(),
            courseCode: matchedExtCode.code,
            courseTitle: 'รายวิชานอกตารางหลักสูตร (จาก PDF)',
            credits: 3,
            rawGrade: gAnnot.raw,
            grade: gAnnot.normalized,
            matchStatus: 'outside_curriculum',
            sourceType: 'pdf',
            pdfPageNumber: page.pageNumber,
          },
          publishedCourses,
        ),
      );
    } else {
      unmappedAnnotationCount += 1;
    }
  }

  const fallbackTextRecords: StudentCourseRecord[] = [];
  if (!hasCurriculumTableHeader && courseRows.length === 0) {
    for (const row of clusters) {
      const leftItems = row.items.filter((it) => it.x < 220);
      const leftText = repairCourseCode(leftItems.map((it) => it.str).join(' '));
      const codeMatch = leftText.match(/\b([A-Z]{2,5}\s?\d{3,4})\b/);
      if (!codeMatch) continue;

      const code = repairCourseCode(codeMatch[1]);
      const rightItems = row.items.filter((it) => it.x >= 320);
      const gradeToken = [...rightItems]
        .reverse()
        .map((it) => normalizeStudentGrade(it.str))
        .find((g) => isKnownStudentGrade(g));

      if (!gradeToken) continue;

      fallbackTextRecords.push(
        matchStudentRecordToCurriculum(
          {
            id: crypto.randomUUID(),
            courseCode: code,
            courseTitle: row.joinedText,
            credits: 3,
            rawGrade: gradeToken,
            grade: gradeToken,
            matchStatus: 'outside_curriculum',
            sourceType: 'pdf',
            pdfPageNumber: page.pageNumber,
          },
          publishedCourses,
        ),
      );
    }
  }

  return {
    pageNumber: page.pageNumber,
    hasCurriculumTableHeader,
    hasValidHandwrittenAnnot,
    handwrittenAnnotRects,
    gradeCellLeftX,
    gradeCellRightX,
    courseRows,
    matchedRowGrades,
    freeTextExternalRecords,
    fallbackTextRecords,
    unmappedAnnotationCount,
  };
}

export function analyzeStudentPdfPages(
  pages: StudentPdfPageInput[],
  publishedCourses: CurriculumCourse[],
): PdfHandwrittenPageMeta[] {
  return pages.map((page) => {
    const ext = extractSinglePage(page, publishedCourses);
    const unmatchedRows: PdfCourseCellCandidate[] = [];

    ext.courseRows.forEach((row, idx) => {
      if (ext.matchedRowGrades.has(row)) return;
      unmatchedRows.push({
        courseCode: row.courseCode,
        courseTitle: row.courseTitle,
        credits: row.credits,
        topY: row.topY,
        bottomY: row.bottomY,
        cellRect: computeRowGradeCellRect(
          idx,
          ext.courseRows,
          ext.gradeCellLeftX,
          ext.gradeCellRightX,
        ),
      });
    });

    return {
      pageNumber: ext.pageNumber,
      hasCurriculumTableHeader: ext.hasCurriculumTableHeader,
      hasValidHandwrittenAnnot: ext.hasValidHandwrittenAnnot,
      handwrittenAnnotRects: ext.handwrittenAnnotRects,
      matchedCount:
        ext.matchedRowGrades.size +
        ext.freeTextExternalRecords.length +
        ext.fallbackTextRecords.length,
      unmatchedRows,
    };
  });
}

export function parseStudentResultsFromPdfPages(
  pages: StudentPdfPageInput[],
  fileName: string,
  totalPages: number,
  publishedCourses: CurriculumCourse[],
  handwrittenDetectionsByPage?: Map<number, HandwrittenCellDetection[]>,
): StudentImportDraft {
  const records: StudentCourseRecord[] = [];
  const handwrittenStampPages: number[] = [];
  let textLayerMatchedCount = 0;
  let annotationMatchedCount = 0;
  let handwrittenDetectedCount = 0;
  let unmappedAnnotationCount = 0;

  for (const page of pages) {
    const ext = extractSinglePage(page, publishedCourses);

    if (ext.hasValidHandwrittenAnnot) {
      handwrittenStampPages.push(page.pageNumber);
    }

    unmappedAnnotationCount += ext.unmappedAnnotationCount;
    for (const extRec of ext.freeTextExternalRecords) {
      annotationMatchedCount += 1;
      records.push(extRec);
    }

    const pageDetections = handwrittenDetectionsByPage?.get(page.pageNumber) ?? [];
    const detectionByCode = new Map(
      pageDetections.map((d) => [d.courseCode, d]),
    );

    if (pageDetections.length > 0 && !handwrittenStampPages.includes(page.pageNumber)) {
      handwrittenStampPages.push(page.pageNumber);
    }

    for (const row of ext.courseRows) {
      const found = ext.matchedRowGrades.get(row);
      if (found) {
        if (found.source === 'text') textLayerMatchedCount += 1;
        else annotationMatchedCount += 1;

        const normalizedGrade = normalizeStudentGrade(found.raw);
        records.push(
          matchStudentRecordToCurriculum(
            {
              id: crypto.randomUUID(),
              courseCode: row.courseCode,
              courseTitle: row.courseTitle,
              credits: row.credits,
              uploadedCredits: row.credits,
              rawGrade: found.raw,
              grade: normalizedGrade,
              matchStatus: 'outside_curriculum',
              sourceType: 'pdf',
              pdfPageNumber: page.pageNumber,
            },
            publishedCourses,
          ),
        );
        continue;
      }

      const hw = detectionByCode.get(row.courseCode);
      if (hw) {
        handwrittenDetectedCount += 1;
        records.push(
          matchStudentRecordToCurriculum(
            {
              id: crypto.randomUUID(),
              courseCode: row.courseCode,
              courseTitle: row.courseTitle,
              credits: row.credits,
              uploadedCredits: row.credits,
              rawGrade: '',
              grade: '',
              matchStatus: 'outside_curriculum',
              sourceType: 'pdf',
              needsHandwrittenInput: true,
              handwrittenPreviewUrl: hw.previewUrl,
              pdfPageNumber: page.pageNumber,
            },
            publishedCourses,
          ),
        );
      }
    }

    for (const fbRec of ext.fallbackTextRecords) {
      textLayerMatchedCount += 1;
      records.push(fbRec);
    }
  }

  const pageNumbers = pages.map((p) => p.pageNumber);
  const minPage = pageNumbers.length > 0 ? Math.min(...pageNumbers) : 1;
  const maxPage = pageNumbers.length > 0 ? Math.max(...pageNumbers) : totalPages;
  const autoReadableCount = textLayerMatchedCount + annotationMatchedCount;

  const parserNotices: string[] = [
    `สกัดข้อมูลจากไฟล์ PDF หน้า ${minPage}–${maxPage} (เอกสารทั้งหมด ${totalPages} หน้า) เฉพาะในหน่วยความจำของเบราว์เซอร์ โดยไม่อ่านชื่อหรือรหัสนักศึกษา`,
    `พบผลการเรียนที่อ่านตัวอักษรได้อัตโนมัติ ${autoReadableCount} รายวิชา (จากกล่องข้อความ/Annotation ${annotationMatchedCount} รายการ, จากข้อความในหน้า ${textLayerMatchedCount} รายการ)`,
  ];

  if (handwrittenDetectedCount > 0) {
    parserNotices.push(
      `ตรวจพบช่องเกรดที่เขียนด้วยลายมือ/ปากกาแท็บเล็ต ${handwrittenDetectedCount} รายวิชา (หน้า ${handwrittenStampPages.join(', ')}) ระบบได้เพิ่มรายวิชาเหล่านี้และตัดภาพเฉพาะช่องเกรดมาแสดงในตารางด้านล่างแล้ว กรุณากดเลือกเกรดให้ตรงกับภาพก่อนยืนยัน`,
    );
  } else if (handwrittenStampPages.length > 0) {
    parserNotices.push(
      `ตรวจพบลายมือเขียนหรือภาพทับ (Stamp/Ink) ในหน้า ${handwrittenStampPages.join(', ')} ซึ่งเบราว์เซอร์ไม่สามารถอ่านตัวอักษรจากลายมือได้อัตโนมัติ กรุณาตรวจสอบเพิ่มเติมหรือกดปุ่ม "นำไปกรอกเพิ่มในรายการหลักสูตร 2566"`,
    );
  }

  if (unmappedAnnotationCount > 0) {
    parserNotices.push(
      `มีกล่องข้อความในคอลัมน์เกรด ${unmappedAnnotationCount} รายการที่ไม่ตรงกับแถวรายวิชา กรุณาตรวจสอบความครบถ้วนในตาราง`,
    );
  }

  if (records.length === 0 && handwrittenStampPages.length === 0) {
    parserNotices.push(
      'ไม่พบเกรดในกล่องข้อความหรือตารางข้อความของไฟล์ PDF นี้ หากเป็นไฟล์สแกนหรือเขียนด้วยลายมือทั้งหมด แนะนำให้ใช้แท็บ "กรอกเกรดตามหลักสูตร 2566" หรือไฟล์ Excel/CSV',
    );
  }

  return {
    sourceFileName: fileName,
    sourceFormat: 'pdf',
    importedAt: new Date().toISOString(),
    rows: records,
    skippedBlankCount: 0,
    parserNotices,
    pdfHandwrittenPages: handwrittenStampPages,
    pdfHandwrittenDetectedCount: handwrittenDetectedCount,
  };
}
