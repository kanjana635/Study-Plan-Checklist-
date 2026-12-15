import {
  V1_CURRICULUM_ID,
  type CourseCategory,
  type CurriculumCourse,
  type CurriculumImportDraft,
  type DegreePlanImportDraft,
  type DegreePlanMapping,
} from '../types/curriculum';
import { detectPlanningSlot, normalizeCourseCode } from './curriculumValidation';

export interface PositionedTextItem {
  x: number;
  y: number;
  str: string;
}

export interface PdfClusterRow {
  pageNumber: number;
  y: number;
  items: PositionedTextItem[];
  joinedText: string;
}

export function cleanPdfStr(raw: string): string {
  return raw.replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '').trim();
}

export function clusterPageTextItems(
  pageNumber: number,
  items: PositionedTextItem[],
): PdfClusterRow[] {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const clusters: Array<{ anchorY: number; items: PositionedTextItem[] }> = [];

  for (const item of sorted) {
    const lastCluster = clusters[clusters.length - 1];
    if (lastCluster && Math.abs(lastCluster.anchorY - item.y) <= 4) {
      lastCluster.items.push(item);
    } else {
      clusters.push({ anchorY: item.y, items: [item] });
    }
  }

  const rows: PdfClusterRow[] = [];
  for (const cluster of clusters) {
    cluster.items.sort((a, b) => a.x - b.x);
    const joinedText = cluster.items
      .map((i) => i.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (joinedText) {
      rows.push({
        pageNumber,
        y: cluster.anchorY,
        items: cluster.items,
        joinedText,
      });
    }
  }
  return rows;
}

function detectCategoryFromHeading(line: string): CourseCategory | null {
  const text = line.toLowerCase();
  if (
    text.includes('หมวดวิชาศึกษาทั่วไป') ||
    text.includes('general education')
  ) {
    return 'general_education';
  }
  if (
    text.includes('หมวดวิชาแกน') ||
    text.includes('กลุ่มวิชาแกน') ||
    text.includes('core courses')
  ) {
    return 'core';
  }
  if (
    text.includes('หมวดวิชาเอกบังคับ') ||
    text.includes('กลุ่มวิชาเฉพาะด้าน-บังคับ') ||
    text.includes('กลุ่มวิชาเฉพาะด้าน - บังคับ') ||
    text.includes('major requirements')
  ) {
    return 'major_required';
  }
  if (
    text.includes('หมวดวิชาเอกเลือก') ||
    text.includes('กลุ่มวิชาเฉพาะด้าน-เลือก') ||
    text.includes('กลุ่มวิชาเฉพาะด้าน - เลือก') ||
    text.includes('major electives')
  ) {
    return 'major_elective';
  }
  if (
    text.includes('หมวดวิชาเลือกเสรี') ||
    text.includes('free electives')
  ) {
    return 'free_elective';
  }
  return null;
}

function repairSplitCourseCode(raw: string): string {
  const repairedDigits = raw.replace(/(\d)\s+(\d)/g, '$1$2');
  return normalizeCourseCode(repairedDigits);
}

function isPageFooterRow(row: PdfClusterRow): boolean {
  return (
    row.y < 55 &&
    (row.joinedText.includes('หลักสูตรปริญญาตรี') ||
      row.joinedText.includes('ปีการศึกษา'))
  );
}

function isSubgroupOrHeaderRow(text: string): boolean {
  const trimmed = text.trim();
  return (
    trimmed.startsWith('กลุ่มวิชา') ||
    trimmed.startsWith('รหัสวิชา') ||
    trimmed.startsWith('รายชื่อวิชา') ||
    trimmed.startsWith('จำนวน') ||
    trimmed.startsWith('หน่วยกิต') ||
    trimmed.startsWith('รวม ') ||
    trimmed === 'รวม'
  );
}

export function parseCurriculumRowsFromClusters(
  rows: PdfClusterRow[],
  fileName: string,
  startPage: number,
  endPage: number,
  totalPages: number,
): CurriculumImportDraft {
  const courses: CurriculumCourse[] = [];
  const unmatchedPdfLines: Array<{ pageNumber: number; text: string }> = [];
  const parserNotices: string[] = [
    `สกัดข้อความจากไฟล์ PDF หน้า ${startPage}–${Math.min(endPage, totalPages)} (เอกสารมีทั้งหมด ${totalPages} หน้า)`,
    'ระบบแยกคอลัมน์รหัสวิชา ชื่อรายวิชา หน่วยกิต และวิชาบังคับก่อนตามตำแหน่งในหน้าเอกสาร กรุณาตรวจทานความถูกต้องอีกครั้งก่อนเผยแพร่',
  ];

  let activeCategory: CourseCategory = 'general_education';

  let codeMaxX = 96;
  const creditsMinX = 365;
  let creditsMaxX = 430;
  let prereqMinX = 460;

  const courseCodeStrictRegex = /^[A-Za-z]{2,5}\s?\d{3,4}$/;
  const fallbackLineRegex =
    /^(?:[\d]{1,3}[.)]\s*|[*•\-–]\s*)?([A-Za-z]{2,5}\s?\d[\s\d]{2,4})[*†‡]?\s+(.+)$/;

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (isPageFooterRow(row)) continue;

    if (
      row.joinedText.includes('รหัสวิชา') &&
      row.joinedText.includes('รายชื่อวิชา')
    ) {
      const codeHeader = row.items.find((it) => it.str.includes('รหัสวิชา'));
      const titleHeader = row.items.find((it) => it.str.includes('รายชื่อวิชา'));
      const gradeHeader = row.items.find((it) => it.str.includes('เกรด'));
      const prereqHeader = row.items.find((it) =>
        it.str.includes('วิชาบังคับก่อน'),
      );
      if (codeHeader && titleHeader) {
        codeMaxX = Math.max(92, Math.min(110, titleHeader.x - 4));
      }
      if (gradeHeader) {
        creditsMaxX = gradeHeader.x - 5;
      }
      if (prereqHeader) {
        prereqMinX = prereqHeader.x - 20;
      }
      continue;
    }

    const maybeCategory = detectCategoryFromHeading(row.joinedText);
    if (maybeCategory) {
      activeCategory = maybeCategory;
      continue;
    }

    const codeItems = row.items.filter((it) => it.x < codeMaxX);
    const titleItems = row.items.filter(
      (it) => it.x >= codeMaxX && it.x < creditsMinX,
    );
    const creditItems = row.items.filter(
      (it) => it.x >= creditsMinX && it.x <= creditsMaxX,
    );
    const prereqItems = row.items.filter((it) => it.x >= prereqMinX);

    const rawCodeText = repairSplitCourseCode(
      codeItems.map((it) => it.str).join(' '),
    );
    const titleText = titleItems.map((it) => it.str).join(' ').trim();
    const creditText = creditItems.map((it) => it.str).join(' ').trim();
    const prereqText = prereqItems.map((it) => it.str).join(' ').trim();

    if (courseCodeStrictRegex.test(rawCodeText)) {
      const parsedCredit = Number(creditText);
      const credits =
        creditText !== '' &&
        !Number.isNaN(parsedCredit) &&
        parsedCredit >= 0 &&
        parsedCredit <= 12
          ? parsedCredit
          : 3;

      courses.push({
        id: crypto.randomUUID(),
        curriculumId: V1_CURRICULUM_ID,
        courseCode: rawCodeText,
        courseTitle: titleText || rawCodeText,
        credits,
        category: activeCategory,
        isZeroCreditRequirement: credits === 0,
        prerequisiteText:
          prereqText && prereqText !== '-' ? prereqText : undefined,
        sourcePage: row.pageNumber,
        active: true,
      });
      continue;
    }

    const lastCourse = courses[courses.length - 1];
    if (
      lastCourse &&
      lastCourse.sourcePage === row.pageNumber &&
      !rawCodeText &&
      !creditText &&
      !isSubgroupOrHeaderRow(row.joinedText)
    ) {
      if (titleText && !titleText.startsWith('รวม')) {
        lastCourse.courseTitle = `${lastCourse.courseTitle} ${titleText}`.trim();
      }
      if (prereqText && prereqText !== '-') {
        lastCourse.prerequisiteText = lastCourse.prerequisiteText
          ? `${lastCourse.prerequisiteText} ${prereqText}`.trim()
          : prereqText;
      }
      continue;
    }

    const fallbackMatch = row.joinedText.match(fallbackLineRegex);
    if (fallbackMatch && !isSubgroupOrHeaderRow(row.joinedText)) {
      const repairedCode = repairSplitCourseCode(fallbackMatch[1]);
      if (courseCodeStrictRegex.test(repairedCode)) {
        const tailMatch = fallbackMatch[2].match(/\s+(\d{1,2})(?:\s+.*)?$/);
        const parsed = tailMatch ? Number(tailMatch[1]) : 3;
        const credits =
          !Number.isNaN(parsed) && parsed >= 0 && parsed <= 12 ? parsed : 3;
        const title =
          tailMatch && tailMatch.index !== undefined
            ? fallbackMatch[2].slice(0, tailMatch.index).trim()
            : fallbackMatch[2].trim();

        courses.push({
          id: crypto.randomUUID(),
          curriculumId: V1_CURRICULUM_ID,
          courseCode: repairedCode,
          courseTitle: title || repairedCode,
          credits,
          category: activeCategory,
          isZeroCreditRequirement: credits === 0,
          sourcePage: row.pageNumber,
          active: true,
        });
        continue;
      }
    }

    if (
      /[A-Za-z0-9]/.test(row.joinedText) &&
      row.joinedText.length >= 4 &&
      !isSubgroupOrHeaderRow(row.joinedText)
    ) {
      unmatchedPdfLines.push({
        pageNumber: row.pageNumber,
        text: row.joinedText,
      });
    }
  }

  if (courses.length === 0) {
    parserNotices.push(
      'ไม่พบบรรทัดที่ตรงรูปแบบรหัสวิชาในช่วงหน้าที่ระบุ ลองปรับช่วงเลขหน้า PDF หรือเตรียมข้อมูลในรูปแบบไฟล์ Excel / CSV',
    );
  }

  return {
    sourceFileName: fileName,
    sourceFormat: 'pdf',
    importedAt: new Date().toISOString(),
    rows: courses,
    parserNotices,
    unmatchedPdfLines,
  };
}

export function parseDegreePlanRowsFromClusters(
  rows: PdfClusterRow[],
  fileName: string,
  startPage: number,
  endPage: number,
  totalPages: number,
): DegreePlanImportDraft {
  const mappings: DegreePlanMapping[] = [];
  let excludedCount = 0;
  const parserNotices: string[] = [
    `สกัดข้อความ Degree Plan จากไฟล์ PDF หน้า ${startPage}–${Math.min(endPage, totalPages)} (เอกสารมีทั้งหมด ${totalPages} หน้า)`,
    'ระบบตรวจสอบคอลัมน์ "รุ่น 1/2 · ปกติ" ตามตำแหน่งในตารางเพื่อคัดแยกเฉพาะแผนปกติของรุ่น 1/2 กรุณาตรวจทานอีกครั้งก่อนเผยแพร่',
  ];

  let activeYear = 1;
  let activeSemester: 1 | 2 = 1;
  let sawOtherCohortsOrCoop = false;

  let cohort12RegularMinX = 390;
  let cohort12RegularMaxX = 432;
  let hasCohort12ColumnHeader = false;
  let currentTableIsOtherCohortOnly = false;

  const codeRegex = /^[A-Za-z]{2,5}\s?\d{3,4}$/;

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (isPageFooterRow(row)) continue;

    const text = row.joinedText;
    const lower = text.toLowerCase();

    const yearMatch = text.match(/(?:ชั้นปีที่|ปีที่|year)\s*([1-4])/i);
    if (yearMatch) {
      activeYear = Number(yearMatch[1]);
    }

    if (/first\s+semester/i.test(text)) {
      activeSemester = 1;
      currentTableIsOtherCohortOnly = /\b1\/1\b/.test(text);
      if (currentTableIsOtherCohortOnly) {
        sawOtherCohortsOrCoop = true;
      }
      continue;
    }

    if (/second\s+semester/i.test(text)) {
      activeSemester = 2;
      currentTableIsOtherCohortOnly = /\b1\/1\b/.test(text);
      if (currentTableIsOtherCohortOnly) {
        sawOtherCohortsOrCoop = true;
      }
      continue;
    }

    if (
      lower.includes('1/1') ||
      lower.includes('รุ่น 2') ||
      lower.includes('สหกิจ') ||
      lower.includes('cooperative')
    ) {
      sawOtherCohortsOrCoop = true;
    }

    if (text.includes('ปกติ') && text.includes('สหกิจ')) {
      const regularItems = row.items.filter((it) => it.str.includes('ปกติ'));
      if (regularItems.length >= 2) {
        const secondRegular = regularItems[1];
        const nextCoop = row.items.find(
          (it) => it.x > secondRegular.x && it.str.includes('สหกิจ'),
        );
        cohort12RegularMinX = secondRegular.x - 14;
        cohort12RegularMaxX = nextCoop ? nextCoop.x - 6 : secondRegular.x + 28;
        hasCohort12ColumnHeader = true;
      }
      continue;
    }

    if (
      text.includes('Course') ||
      text.includes('Number') ||
      text.includes('จำนวนหน่วยกิต') ||
      text.includes('รุ่น')
    ) {
      continue;
    }

    const codeItems = row.items.filter((it) => it.x < 88);
    const titleItems = row.items.filter((it) => it.x >= 88 && it.x < 310);
    const rawCodeText = repairSplitCourseCode(
      codeItems.map((it) => it.str).join(' '),
    );
    const titleText = titleItems.map((it) => it.str).join(' ').trim();

    const slotMatch =
      titleText.match(/^(Major\s+Elective\s*\d*)$/i) ||
      titleText.match(/^(Free\s+Elective\s*\d*)$/i) ||
      titleText.match(/^(วิชาเอกเลือก\s*\d*)$/) ||
      titleText.match(/^(วิชาเลือกเสรี\s*\d*)$/);

    const isCourseRow = codeRegex.test(rawCodeText);
    const isSlotRow = Boolean(slotMatch && !rawCodeText);

    if (!isCourseRow && !isSlotRow) {
      const lastMapping = mappings[mappings.length - 1];
      if (
        lastMapping &&
        lastMapping.sourcePage === row.pageNumber &&
        !rawCodeText &&
        titleText &&
        !/^\d+$/.test(titleText)
      ) {
        lastMapping.courseTitle = lastMapping.courseTitle
          ? `${lastMapping.courseTitle} ${titleText}`.trim()
          : titleText;
      }
      continue;
    }

    const cohort12CreditItem = row.items.find(
      (it) =>
        it.x >= cohort12RegularMinX &&
        it.x <= cohort12RegularMaxX &&
        /^\d{1,2}$/.test(it.str),
    );

    if (
      currentTableIsOtherCohortOnly ||
      (hasCohort12ColumnHeader && !cohort12CreditItem)
    ) {
      excludedCount += 1;
      continue;
    }

    if (isSlotRow && slotMatch) {
      mappings.push({
        id: crypto.randomUUID(),
        curriculumId: V1_CURRICULUM_ID,
        courseCode: normalizeCourseCode(slotMatch[1]),
        courseTitle: 'ช่องแผนการเรียนวิชาเลือก (Planning Slot)',
        isPlanningSlot: true,
        yearLevel: activeYear,
        semester: activeSemester,
        cohort: '1/2',
        studyPlan: 'regular',
        sourcePage: row.pageNumber,
        mappingStatus: hasCohort12ColumnHeader ? 'verified' : 'needs_review',
      });
    } else if (isCourseRow) {
      mappings.push({
        id: crypto.randomUUID(),
        curriculumId: V1_CURRICULUM_ID,
        courseCode: rawCodeText,
        courseTitle: titleText || undefined,
        isPlanningSlot: detectPlanningSlot(titleText),
        yearLevel: activeYear,
        semester: activeSemester,
        cohort: '1/2',
        studyPlan: 'regular',
        sourcePage: row.pageNumber,
        mappingStatus: hasCohort12ColumnHeader ? 'verified' : 'needs_review',
      });
    }
  }

  if (excludedCount > 0) {
    parserNotices.push(
      `คัดกรองออกอัตโนมัติ ${excludedCount} แถว ที่ไม่ได้อยู่ในคอลัมน์ "รุ่น 1/2 แผนปกติ" (เช่น ตารางรุ่น 1/1)`,
    );
  } else if (sawOtherCohortsOrCoop) {
    parserNotices.push(
      'ตรวจพบคำระบุรุ่นอื่นหรือแผนสหกิจศึกษาในหน้าเอกสาร กรุณาตรวจทานแถวที่แสดงให้ตรงกับคอลัมน์รุ่น 1/2 แผนปกติ',
    );
  }

  if (mappings.length === 0) {
    parserNotices.push(
      'ไม่พบรหัสวิชาในช่วงหน้าที่ระบุ ลองปรับช่วงเลขหน้า PDF หรือใช้แม่แบบ Excel / CSV แทน',
    );
  }

  return {
    sourceFileName: fileName,
    sourceFormat: 'pdf',
    importedAt: new Date().toISOString(),
    rows: mappings,
    excludedCount,
    parserNotices,
  };
}
