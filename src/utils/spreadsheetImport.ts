import * as XLSX from 'xlsx';
import {
  V1_CURRICULUM_ID,
  type CurriculumCourse,
  type CurriculumImportDraft,
  type DegreePlanImportDraft,
  type DegreePlanMapping,
} from '../types/curriculum';
import {
  detectPlanningSlot,
  normalizeCategory,
  normalizeCourseCode,
} from './curriculumValidation';

type RawRow = Record<string, unknown>;

function findColumnValue(row: RawRow, candidates: string[]): string {
  const normalizedEntries = Object.entries(row).map(([key, val]) => ({
    key: key.trim().toLowerCase().replace(/\s+/g, ''),
    val,
  }));

  for (const candidate of candidates) {
    const target = candidate.trim().toLowerCase().replace(/\s+/g, '');
    const found = normalizedEntries.find(
      (entry) => entry.key === target || entry.key.includes(target),
    );
    if (found && found.val !== undefined && found.val !== null) {
      return String(found.val).trim();
    }
  }
  return '';
}

function isExcludedCohort(rawCohort: string): boolean {
  const value = rawCohort.trim().toLowerCase().replace(/\s+/g, '');
  if (!value) return false;
  if (value === '1/2' || value === 'รุ่น1/2' || value.includes('1/2')) {
    return false;
  }
  return true;
}

function isExcludedStudyPlan(rawPlan: string): boolean {
  const value = rawPlan.trim().toLowerCase().replace(/\s+/g, '');
  if (!value) return false;
  if (
    value.includes('สหกิจ') ||
    value.includes('coop') ||
    value.includes('co-op')
  ) {
    return true;
  }
  if (
    value === 'regular' ||
    value.includes('ปกติ') ||
    value.includes('แผนปกติ')
  ) {
    return false;
  }
  return true;
}

export async function parseCurriculumSpreadsheet(
  file: File,
): Promise<CurriculumImportDraft> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('ไม่พบแผ่นงาน (Sheet) ภายในไฟล์ที่อัปโหลด');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<RawRow>(sheet, { defval: '' });
  const parserNotices: string[] = [];

  if (rawRows.length === 0) {
    parserNotices.push('ไม่พบแถวข้อมูลในแผ่นงานแรกของไฟล์');
  }

  const courses: CurriculumCourse[] = [];

  rawRows.forEach((raw) => {
    const rawCode = findColumnValue(raw, [
      'รหัสวิชา',
      'coursecode',
      'course_code',
      'code',
    ]);
    const rawTitle = findColumnValue(raw, [
      'ชื่อรายวิชา',
      'ชื่อวิชา',
      'coursetitle',
      'course_title',
      'title',
      'name',
    ]);
    const rawCredits = findColumnValue(raw, ['หน่วยกิต', 'credits', 'credit']);
    const rawCategory = findColumnValue(raw, ['หมวดวิชา', 'หมวด', 'category']);
    const rawSubcategory = findColumnValue(raw, [
      'กลุ่มวิชาย่อย',
      'กลุ่มวิชา',
      'subcategory',
    ]);
    const rawPrereq = findColumnValue(raw, [
      'วิชาบังคับก่อน',
      'เงื่อนไขรายวิชา',
      'prerequisite',
      'prerequisitetext',
    ]);
    const rawPage = findColumnValue(raw, ['หน้า', 'sourcepage', 'page']);

    if (!rawCode && !rawTitle && !rawCredits && !rawCategory) {
      return;
    }

    const parsedCredits = rawCredits === '' ? NaN : Number(rawCredits);
    const parsedCategory = normalizeCategory(rawCategory) ?? 'core';
    if (rawCategory && !normalizeCategory(rawCategory)) {
      parserNotices.push(
        `รหัสวิชา "${rawCode || '-'}": ไม่รู้จักหมวด "${rawCategory}" ระบบตั้งค่าชั่วคราวเป็น "หมวดวิชาแกน" กรุณาตรวจสอบและแก้ไข`,
      );
    }

    const pageNum = Number(rawPage);

    courses.push({
      id: crypto.randomUUID(),
      curriculumId: V1_CURRICULUM_ID,
      courseCode: normalizeCourseCode(rawCode),
      courseTitle: rawTitle,
      credits: Number.isNaN(parsedCredits) ? 0 : parsedCredits,
      category: parsedCategory,
      subcategory: rawSubcategory || undefined,
      isZeroCreditRequirement: parsedCredits === 0,
      prerequisiteText: rawPrereq || undefined,
      sourcePage: !Number.isNaN(pageNum) && pageNum > 0 ? pageNum : undefined,
      active: true,
    });
  });

  const ext = file.name.toLowerCase().endsWith('.csv') ? 'csv' : 'excel';

  return {
    sourceFileName: file.name,
    sourceFormat: ext,
    importedAt: new Date().toISOString(),
    rows: courses,
    parserNotices,
  };
}

export async function parseDegreePlanSpreadsheet(
  file: File,
): Promise<DegreePlanImportDraft> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('ไม่พบแผ่นงาน (Sheet) ภายในไฟล์ที่อัปโหลด');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<RawRow>(sheet, { defval: '' });
  const parserNotices: string[] = [];

  const mappings: DegreePlanMapping[] = [];
  let excludedCount = 0;

  rawRows.forEach((raw) => {
    const rawCode = findColumnValue(raw, [
      'รหัสวิชา',
      'รหัสวิชา/ช่องแผนการเรียน',
      'coursecode',
      'course_code',
      'slot',
    ]);
    const rawTitle = findColumnValue(raw, [
      'ชื่อรายวิชา',
      'รายละเอียด',
      'coursetitle',
      'title',
    ]);
    const rawYear = findColumnValue(raw, ['ชั้นปี', 'ปีที่', 'yearlevel', 'year']);
    const rawSemester = findColumnValue(raw, [
      'ภาคการศึกษา',
      'เทอม',
      'semester',
      'term',
    ]);
    const rawCohort = findColumnValue(raw, ['รุ่น', 'cohort']);
    const rawPlan = findColumnValue(raw, ['แผนการศึกษา', 'แผน', 'studyplan', 'plan']);
    const rawSlotFlag = findColumnValue(raw, [
      'ช่องวิชาเลือก',
      'isplanningslot',
      'planningslot',
    ]);
    const rawPage = findColumnValue(raw, ['หน้า', 'sourcepage', 'page']);

    if (!rawCode && !rawTitle && !rawYear && !rawSemester) {
      return;
    }

    if (isExcludedCohort(rawCohort) || isExcludedStudyPlan(rawPlan)) {
      excludedCount += 1;
      return;
    }

    const parsedYear = Number(rawYear);
    const parsedSemester = Number(rawSemester);
    const pageNum = Number(rawPage);
    const isSlot =
      rawSlotFlag === '1' ||
      rawSlotFlag.toLowerCase() === 'true' ||
      rawSlotFlag === 'ใช่' ||
      detectPlanningSlot(`${rawCode} ${rawTitle}`);

    mappings.push({
      id: crypto.randomUUID(),
      curriculumId: V1_CURRICULUM_ID,
      courseCode: normalizeCourseCode(rawCode),
      courseTitle: rawTitle || undefined,
      isPlanningSlot: isSlot,
      yearLevel:
        Number.isInteger(parsedYear) && parsedYear >= 1 && parsedYear <= 4
          ? parsedYear
          : 1,
      semester: parsedSemester === 2 ? 2 : 1,
      cohort: '1/2',
      studyPlan: 'regular',
      sourcePage: !Number.isNaN(pageNum) && pageNum > 0 ? pageNum : undefined,
      mappingStatus:
        parsedYear >= 1 &&
        parsedYear <= 4 &&
        (parsedSemester === 1 || parsedSemester === 2)
          ? 'verified'
          : 'needs_review',
    });
  });

  if (excludedCount > 0) {
    parserNotices.push(
      `คัดกรองออกอัตโนมัติ ${excludedCount} แถว เนื่องจากเป็นข้อมูลรุ่นอื่น (เช่น รุ่น 1/1 หรือรุ่น 2) หรือแผนสหกิจศึกษา ซึ่งไม่อยู่ในขอบเขตเวอร์ชัน 1`,
    );
  }

  const ext = file.name.toLowerCase().endsWith('.csv') ? 'csv' : 'excel';

  return {
    sourceFileName: file.name,
    sourceFormat: ext,
    importedAt: new Date().toISOString(),
    rows: mappings,
    excludedCount,
    parserNotices,
  };
}

function triggerCsvDownload(filename: string, csvContent: string): void {
  const bom = '\uFEFF';
  const blob = new Blob([bom + csvContent], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function downloadCurriculumTemplateCsv(): void {
  const headers = [
    'รหัสวิชา',
    'ชื่อรายวิชา',
    'หน่วยกิต',
    'หมวดวิชา',
    'กลุ่มวิชาย่อย',
    'วิชาบังคับก่อน',
    'หน้า',
  ].join(',');
  triggerCsvDownload('template-curriculum-2566.csv', `${headers}\n`);
}

export function downloadDegreePlanTemplateCsv(): void {
  const headers = [
    'รหัสวิชา',
    'ชื่อรายวิชา',
    'ชั้นปี',
    'ภาคการศึกษา',
    'รุ่น',
    'แผนการศึกษา',
    'ช่องวิชาเลือก',
    'หน้า',
  ].join(',');
  triggerCsvDownload('template-degree-plan-2566-1-2-regular.csv', `${headers}\n`);
}
