import type { CourseCategory } from './curriculum';

export type StudentGrade =
  | 'A'
  | 'B+'
  | 'B'
  | 'C+'
  | 'C'
  | 'D+'
  | 'D'
  | 'F'
  | 'S'
  | 'U'
  | 'W'
  | 'I'
  | '/';

export type GradeEvaluationKind =
  | 'passed'
  | 'failed'
  | 'in_progress'
  | 'withdrawn_incomplete'
  | 'invalid'
  | 'blank';

export type CurriculumMatchStatus = 'in_curriculum' | 'outside_curriculum';

export interface StudentCourseRecord {
  id: string;
  courseCode: string;
  courseTitle: string;
  credits: number;
  uploadedCredits?: number;
  rawGrade: string;
  grade: string;
  term?: string;
  matchStatus: CurriculumMatchStatus;
  matchedCategory?: CourseCategory;
  isZeroCreditRequirement?: boolean;
  sourceType: 'interactive' | 'excel' | 'csv' | 'pdf' | 'manual';
  /** Ephemeral in-memory flags for browser-only PDF handwritten cell review (never persisted) */
  needsHandwrittenInput?: boolean;
  handwrittenPreviewUrl?: string;
  pdfPageNumber?: number;
}

export interface StudentImportDraft {
  sourceFileName: string;
  sourceFormat: 'excel' | 'csv' | 'pdf' | 'interactive';
  importedAt: string;
  rows: StudentCourseRecord[];
  skippedBlankCount: number;
  parserNotices: string[];
  pdfHandwrittenPages?: number[];
  pdfHandwrittenDetectedCount?: number;
}

export interface StudentValidationSummary {
  totalRows: number;
  inCurriculumCount: number;
  outsideCurriculumCount: number;
  passedCount: number;
  failedCount: number;
  inProgressCount: number;
  withdrawnOrIncompleteCount: number;
  invalidOrBlankCount: number;
  duplicateCourseKeys: string[];
}

export interface StudentResultSession {
  sourceName: string;
  confirmedAt: string;
  records: StudentCourseRecord[];
}
