import type { CurriculumCourse, ValidationIssue } from '../types/curriculum';
import type {
  GradeEvaluationKind,
  StudentCourseRecord,
  StudentGrade,
  StudentValidationSummary,
} from '../types/student';
import {
  courseCodeComparisonKey,
  isValidCourseCodeFormat,
  normalizeCourseCode,
} from './curriculumValidation';

export const CREDIT_BEARING_PASS_GRADES: ReadonlySet<string> = new Set([
  'A',
  'B+',
  'B',
  'C+',
  'C',
  'D+',
  'D',
]);

export const ALL_VALID_GRADES: readonly StudentGrade[] = [
  'A',
  'B+',
  'B',
  'C+',
  'C',
  'D+',
  'D',
  'F',
  'S',
  'U',
  'W',
  'I',
  '/',
];

export const ZERO_CREDIT_VALID_GRADES: readonly StudentGrade[] = [
  'S',
  'U',
  'W',
  'I',
  '/',
];

export const CREDIT_BEARING_VALID_GRADES: readonly StudentGrade[] = [
  'A',
  'B+',
  'B',
  'C+',
  'C',
  'D+',
  'D',
  'F',
  'W',
  'I',
  '/',
];

const ALL_VALID_GRADE_SET: ReadonlySet<string> = new Set(ALL_VALID_GRADES);

export function normalizeStudentGrade(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const compact = trimmed.replace(/\s+/g, '');
  const lower = compact.toLowerCase();

  if (
    compact === '/' ||
    lower === 'ลงเทอมนี้' ||
    lower === 'กำลังเรียน' ||
    lower === 'กำลังเรียนอยู่' ||
    lower === 'กำลังศึกษา' ||
    lower === 'inprogress' ||
    lower === 'enrolled'
  ) {
    return '/';
  }

  return compact.toUpperCase();
}

export function isKnownStudentGrade(normalizedGrade: string): boolean {
  return ALL_VALID_GRADE_SET.has(normalizedGrade);
}

export function evaluateGradeKind(
  normalizedGrade: string,
  credits: number,
): GradeEvaluationKind {
  if (!normalizedGrade) return 'blank';
  if (normalizedGrade === '/') return 'in_progress';
  if (normalizedGrade === 'W' || normalizedGrade === 'I') {
    return 'withdrawn_incomplete';
  }
  if (!isKnownStudentGrade(normalizedGrade)) return 'invalid';

  if (credits === 0) {
    if (normalizedGrade === 'S') return 'passed';
    if (normalizedGrade === 'U') return 'failed';
    return 'invalid';
  }

  if (CREDIT_BEARING_PASS_GRADES.has(normalizedGrade)) return 'passed';
  if (normalizedGrade === 'F') return 'failed';
  return 'invalid';
}

export function getGradeStatusLabelTh(
  normalizedGrade: string,
  credits: number,
): string {
  const kind = evaluateGradeKind(normalizedGrade, credits);
  switch (kind) {
    case 'passed':
      return normalizedGrade === 'S' ? 'ผ่าน (S)' : `ผ่าน (${normalizedGrade})`;
    case 'failed':
      return `ไม่ผ่าน (${normalizedGrade})`;
    case 'in_progress':
      return 'กำลังเรียนอยู่ (/)';
    case 'withdrawn_incomplete':
      return normalizedGrade === 'W' ? 'ถอนรายวิชา (W)' : 'รอผล/ไม่สมบูรณ์ (I)';
    case 'blank':
      return 'ยังไม่ระบุเกรด';
    case 'invalid':
      return normalizedGrade
        ? `เกรดไม่ตรงเกณฑ์ (${normalizedGrade})`
        : 'ไม่ถูกต้อง';
  }
}

export function matchStudentRecordToCurriculum(
  record: StudentCourseRecord,
  publishedCourses: CurriculumCourse[],
): StudentCourseRecord {
  const normalizedCode = normalizeCourseCode(record.courseCode);
  const compareKey = courseCodeComparisonKey(normalizedCode);

  const matched = publishedCourses.find(
    (course) => courseCodeComparisonKey(course.courseCode) === compareKey,
  );

  if (matched) {
    const previousCredits = Number.isFinite(record.credits)
      ? record.credits
      : undefined;
    const uploadedCredits =
      record.uploadedCredits !== undefined
        ? record.uploadedCredits
        : previousCredits !== undefined && previousCredits !== matched.credits
          ? previousCredits
          : undefined;

    return {
      ...record,
      courseCode: matched.courseCode,
      courseTitle: matched.courseTitle,
      credits: matched.credits,
      uploadedCredits,
      matchStatus: 'in_curriculum',
      matchedCategory: matched.category,
      isZeroCreditRequirement: matched.isZeroCreditRequirement,
    };
  }

  const fallbackCredits = Number.isFinite(record.credits) ? record.credits : 3;

  return {
    ...record,
    courseCode: normalizedCode,
    credits: fallbackCredits,
    matchStatus: 'outside_curriculum',
    matchedCategory: undefined,
    isZeroCreditRequirement: fallbackCredits === 0,
  };
}

export function createEmptyStudentRecord(): StudentCourseRecord {
  return {
    id: crypto.randomUUID(),
    courseCode: '',
    courseTitle: '',
    credits: 3,
    rawGrade: '',
    grade: '',
    matchStatus: 'outside_curriculum',
    isZeroCreditRequirement: false,
    sourceType: 'manual',
  };
}

export function validateStudentRecords(
  rows: StudentCourseRecord[],
  publishedCourses: CurriculumCourse[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (rows.length === 0) {
    issues.push({
      id: 'student-records-empty',
      severity: 'error',
      message:
        'ยังไม่มีรายวิชาผลการเรียน กรุณาเลือกเกรดจากรายการหลักสูตร เพิ่มรายวิชา หรืออัปโหลดไฟล์ Excel/CSV อย่างน้อย 1 รายวิชา',
    });
    return issues;
  }

  const hasPublishedCurriculum = publishedCourses.length > 0;
  const seenCourseKeys = new Map<string, number>();

  rows.forEach((row, index) => {
    const rowNum = index + 1;
    const normalizedCode = normalizeCourseCode(row.courseCode);
    const compareKey = courseCodeComparisonKey(normalizedCode);
    const normalizedGrade = normalizeStudentGrade(row.grade);

    if (!normalizedCode) {
      issues.push({
        id: `student-code-missing-${row.id}`,
        rowId: row.id,
        rowNumber: rowNum,
        severity: 'error',
        field: 'courseCode',
        message: `แถวที่ ${rowNum}: ยังไม่ได้ระบุรหัสวิชา`,
      });
    } else {
      if (!isValidCourseCodeFormat(normalizedCode)) {
        issues.push({
          id: `student-code-format-${row.id}`,
          rowId: row.id,
          rowNumber: rowNum,
          severity: 'error',
          field: 'courseCode',
          message: `แถวที่ ${rowNum}: รูปแบบรหัสวิชา "${normalizedCode}" ไม่ถูกต้อง`,
        });
      }

      const firstSeen = seenCourseKeys.get(compareKey);
      if (firstSeen !== undefined) {
        issues.push({
          id: `student-code-dup-${row.id}`,
          rowId: row.id,
          rowNumber: rowNum,
          severity: 'error',
          field: 'courseCode',
          message: `แถวที่ ${rowNum}: รหัสวิชา "${normalizedCode}" ซ้ำกับแถวที่ ${firstSeen} (ตามกติกาให้นักศึกษากรอกเกรดล่าสุดเพียง 1 รายการต่อวิชา กรุณาลบรายการซ้ำหรือกดปุ่มเก็บเฉพาะเกรดล่าสุด)`,
        });
      } else {
        seenCourseKeys.set(compareKey, rowNum);
      }
    }

    if (
      typeof row.credits !== 'number' ||
      Number.isNaN(row.credits) ||
      row.credits < 0 ||
      row.credits > 12
    ) {
      issues.push({
        id: `student-credits-invalid-${row.id}`,
        rowId: row.id,
        rowNumber: rowNum,
        severity: 'error',
        field: 'credits',
        message: `แถวที่ ${rowNum} (${normalizedCode || 'ไม่ระบุรหัส'}): หน่วยกิตต้องเป็นตัวเลขตั้งแต่ 0 ถึง 12`,
      });
    }

    if (
      row.matchStatus === 'in_curriculum' &&
      row.uploadedCredits !== undefined &&
      row.uploadedCredits !== row.credits
    ) {
      issues.push({
        id: `student-credits-diff-${row.id}`,
        rowId: row.id,
        rowNumber: rowNum,
        severity: 'warning',
        field: 'credits',
        message: `แถวที่ ${rowNum} (${normalizedCode}): หน่วยกิตในไฟล์ (${row.uploadedCredits}) ต่างจากหลักสูตร (${row.credits}) ระบบใช้หน่วยกิตตามหลักสูตรเป็นหลัก`,
      });
    }

    if (!normalizedGrade) {
      issues.push({
        id: `student-grade-blank-${row.id}`,
        rowId: row.id,
        rowNumber: rowNum,
        severity: 'error',
        field: 'grade',
        message: `แถวที่ ${rowNum} (${normalizedCode || 'ไม่ระบุรหัส'}): ยังไม่ได้ระบุเกรดหรือสัญลักษณ์ /`,
      });
    } else if (!isKnownStudentGrade(normalizedGrade)) {
      issues.push({
        id: `student-grade-unknown-${row.id}`,
        rowId: row.id,
        rowNumber: rowNum,
        severity: 'error',
        field: 'grade',
        message: `แถวที่ ${rowNum} (${normalizedCode || 'ไม่ระบุรหัส'}): ไม่รู้จักเกรด "${row.rawGrade || row.grade}" (รองรับ A, B+, B, C+, C, D+, D, F, S, U, W, I หรือ /)`,
      });
    } else if (Number.isFinite(row.credits)) {
      const kind = evaluateGradeKind(normalizedGrade, row.credits);
      if (kind === 'invalid') {
        if (row.credits === 0) {
          issues.push({
            id: `student-grade-zero-mismatch-${row.id}`,
            rowId: row.id,
            rowNumber: rowNum,
            severity: 'error',
            field: 'grade',
            message: `แถวที่ ${rowNum} (${normalizedCode}): รายวิชา 0 หน่วยกิต ต้องใช้เกรด S, U, W, I หรือ / เท่านั้น (พบ "${normalizedGrade}")`,
          });
        } else {
          issues.push({
            id: `student-grade-credit-mismatch-${row.id}`,
            rowId: row.id,
            rowNumber: rowNum,
            severity: 'error',
            field: 'grade',
            message: `แถวที่ ${rowNum} (${normalizedCode}): รายวิชา ${row.credits} หน่วยกิต ต้องใช้เกรด A–F, W, I หรือ / (พบ "${normalizedGrade}")`,
          });
        }
      }
    }

    if (
      hasPublishedCurriculum &&
      normalizedCode &&
      row.matchStatus === 'outside_curriculum'
    ) {
      issues.push({
        id: `student-outside-curriculum-${row.id}`,
        rowId: row.id,
        rowNumber: rowNum,
        severity: 'warning',
        field: 'courseCode',
        message: `แถวที่ ${rowNum} (${normalizedCode}): ไม่พบในรายการหลักสูตร 2566 ที่เผยแพร่ไว้ ระบบเก็บเป็น "รายวิชานอกหลักสูตร" (ใช้ตรวจสอบเป็นวิชาเลือกเสรีภายนอกได้หากสอบผ่าน)`,
      });
    }
  });

  if (!hasPublishedCurriculum) {
    issues.push({
      id: 'student-no-published-curriculum',
      severity: 'warning',
      message:
        'ยังไม่มีข้อมูลหลักสูตร 2566 ที่เผยแพร่ในหน้า "ข้อมูลหลักสูตร" ระบบจึงยังจับคู่รหัสวิชากับหลักสูตรไม่ได้ในขณะนี้',
    });
  }

  return issues;
}

export function deduplicateStudentRecordsLatest(
  rows: StudentCourseRecord[],
): StudentCourseRecord[] {
  const lastIndexByKey = new Map<string, number>();
  rows.forEach((row, index) => {
    const key = courseCodeComparisonKey(row.courseCode);
    if (key) {
      lastIndexByKey.set(key, index);
    }
  });

  return rows.filter((row, index) => {
    const key = courseCodeComparisonKey(row.courseCode);
    if (!key) return true;
    return lastIndexByKey.get(key) === index;
  });
}

export function summarizeStudentRecords(
  rows: StudentCourseRecord[],
): StudentValidationSummary {
  let inCurriculumCount = 0;
  let outsideCurriculumCount = 0;
  let passedCount = 0;
  let failedCount = 0;
  let inProgressCount = 0;
  let withdrawnOrIncompleteCount = 0;
  let invalidOrBlankCount = 0;

  const keyCounts = new Map<string, number>();

  for (const row of rows) {
    const key = courseCodeComparisonKey(row.courseCode);
    if (key) {
      keyCounts.set(key, (keyCounts.get(key) ?? 0) + 1);
    }

    if (row.matchStatus === 'in_curriculum') {
      inCurriculumCount += 1;
    } else {
      outsideCurriculumCount += 1;
    }

    const kind = evaluateGradeKind(
      normalizeStudentGrade(row.grade),
      Number.isFinite(row.credits) ? row.credits : 3,
    );
    switch (kind) {
      case 'passed':
        passedCount += 1;
        break;
      case 'failed':
        failedCount += 1;
        break;
      case 'in_progress':
        inProgressCount += 1;
        break;
      case 'withdrawn_incomplete':
        withdrawnOrIncompleteCount += 1;
        break;
      case 'invalid':
      case 'blank':
        invalidOrBlankCount += 1;
        break;
    }
  }

  const duplicateCourseKeys: string[] = [];
  for (const [key, count] of keyCounts.entries()) {
    if (count > 1) duplicateCourseKeys.push(key);
  }

  return {
    totalRows: rows.length,
    inCurriculumCount,
    outsideCurriculumCount,
    passedCount,
    failedCount,
    inProgressCount,
    withdrawnOrIncompleteCount,
    invalidOrBlankCount,
    duplicateCourseKeys,
  };
}
