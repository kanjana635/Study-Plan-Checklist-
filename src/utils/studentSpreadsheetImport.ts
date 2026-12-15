import * as XLSX from 'xlsx';
import { CATEGORY_LABEL_MAP, type CurriculumCourse } from '../types/curriculum';
import type { StudentCourseRecord, StudentImportDraft } from '../types/student';
import { normalizeCourseCode } from './curriculumValidation';
import {
  matchStudentRecordToCurriculum,
  normalizeStudentGrade,
} from './studentValidation';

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

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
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

export async function parseStudentResultsSpreadsheet(
  file: File,
  publishedCourses: CurriculumCourse[],
): Promise<StudentImportDraft> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('ไม่พบแผ่นงาน (Sheet) ภายในไฟล์ที่อัปโหลด');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<RawRow>(sheet, { defval: '' });
  const ext = file.name.toLowerCase().endsWith('.csv') ? 'csv' : 'excel';
  const parserNotices: string[] = [
    'ไฟล์ถูกอ่านและประมวลผลเฉพาะในหน่วยความจำของเบราว์เซอร์ ระบบไม่อัปโหลดไฟล์ดิบและไม่เก็บข้อมูลชื่อหรือรหัสนักศึกษา',
  ];

  if (rawRows.length === 0) {
    parserNotices.push('ไม่พบแถวข้อมูลในแผ่นงานแรกของไฟล์ที่อัปโหลด');
  }

  const records: StudentCourseRecord[] = [];
  let skippedBlankCount = 0;

  rawRows.forEach((raw) => {
    const rawCode = findColumnValue(raw, [
      'รหัสวิชา',
      'coursecode',
      'course_code',
      'subjectcode',
      'code',
    ]);
    const rawTitle = findColumnValue(raw, [
      'ชื่อรายวิชา',
      'ชื่อวิชา',
      'coursetitle',
      'course_title',
      'subjectname',
      'title',
    ]);
    const rawCredits = findColumnValue(raw, ['หน่วยกิต', 'credits', 'credit']);
    const rawGrade = findColumnValue(raw, [
      'เกรด',
      'ผลการเรียน',
      'เกรดล่าสุด',
      'grade',
      'result',
    ]);
    const rawTerm = findColumnValue(raw, [
      'ภาคการศึกษา',
      'เทอม',
      'term',
      'semester',
    ]);

    if (!rawCode && !rawTitle && !rawCredits && !rawGrade && !rawTerm) {
      return;
    }

    const normalizedGrade = normalizeStudentGrade(rawGrade);
    const normalizedCode = normalizeCourseCode(rawCode);

    // When students use the full 2566 curriculum template, courses left blank are not taken yet
    if (normalizedCode && !normalizedGrade) {
      skippedBlankCount += 1;
      return;
    }

    const parsedCredits = rawCredits === '' ? NaN : Number(rawCredits);

    const draftRecord: StudentCourseRecord = {
      id: crypto.randomUUID(),
      courseCode: normalizedCode,
      courseTitle: rawTitle,
      credits: Number.isNaN(parsedCredits) ? 3 : parsedCredits,
      uploadedCredits: Number.isNaN(parsedCredits) ? undefined : parsedCredits,
      rawGrade,
      grade: normalizedGrade,
      term: rawTerm || undefined,
      matchStatus: 'outside_curriculum',
      sourceType: ext,
    };

    records.push(matchStudentRecordToCurriculum(draftRecord, publishedCourses));
  });

  if (skippedBlankCount > 0) {
    parserNotices.push(
      `ข้าม ${skippedBlankCount} รายวิชาที่ช่องเกรดว่างไว้ (ถือว่ายังไม่ได้ลงทะเบียนหรือยังไม่มีผลการเรียน)`,
    );
  }

  return {
    sourceFileName: file.name,
    sourceFormat: ext,
    importedAt: new Date().toISOString(),
    rows: records,
    skippedBlankCount,
    parserNotices,
  };
}

export function downloadStudentBlankTemplateCsv(): void {
  const headers = ['รหัสวิชา', 'ชื่อรายวิชา', 'หน่วยกิต', 'เกรด', 'ภาคการศึกษา'];
  const sampleRows = [
    ['EN 101', 'Everyday English', 3, 'B', '1/2566'],
    ['EPT 101', 'Creative Thinking and Developing Entrepreneurial Opportunities', 3, 'A', '1/2566'],
    ['EN 100', 'Supplemental English for Entrepreneurial Student I', 0, 'S', '1/2566'],
    ['EPT 401', 'Business Strategy and Sustainable Growth', 3, '/', 'กำลังเรียน'],
  ];

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...sampleRows.map((row) => row.map(escapeCsvCell).join(',')),
  ];

  triggerCsvDownload('template-student-results.csv', `${lines.join('\n')}\n`);
}

export function downloadStudentCurriculumChecklistCsv(
  publishedCourses: CurriculumCourse[],
): void {
  const headers = [
    'รหัสวิชา',
    'ชื่อรายวิชา',
    'หน่วยกิต',
    'หมวดวิชา',
    'เกรด',
    'ภาคการศึกษา',
  ];

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...publishedCourses.map((course) =>
      [
        course.courseCode,
        course.courseTitle,
        course.credits,
        CATEGORY_LABEL_MAP[course.category],
        '',
        '',
      ]
        .map(escapeCsvCell)
        .join(','),
    ),
  ];

  triggerCsvDownload(
    'checklist-student-results-2566.csv',
    `${lines.join('\n')}\n`,
  );
}
