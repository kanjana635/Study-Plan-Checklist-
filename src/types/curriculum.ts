export type CourseCategory =
  | 'general_education'
  | 'core'
  | 'major_required'
  | 'major_elective'
  | 'free_elective';

export interface CategoryMeta {
  id: CourseCategory;
  labelTh: string;
  requiredCredits: number;
  creditRuleText: string;
}

export const COURSE_CATEGORIES: CategoryMeta[] = [
  {
    id: 'general_education',
    labelTh: 'หมวดวิชาศึกษาทั่วไป',
    requiredCredits: 30,
    creditRuleText: '30 หน่วยกิต',
  },
  {
    id: 'core',
    labelTh: 'หมวดวิชาแกน',
    requiredCredits: 54,
    creditRuleText: '54 หน่วยกิต',
  },
  {
    id: 'major_required',
    labelTh: 'หมวดวิชาเอกบังคับ',
    requiredCredits: 30,
    creditRuleText: '30 หน่วยกิต',
  },
  {
    id: 'major_elective',
    labelTh: 'หมวดวิชาเอกเลือก',
    requiredCredits: 12,
    creditRuleText: 'ไม่น้อยกว่า 12 หน่วยกิต',
  },
  {
    id: 'free_elective',
    labelTh: 'หมวดวิชาเลือกเสรี',
    requiredCredits: 6,
    creditRuleText: 'ไม่น้อยกว่า 6 หน่วยกิต',
  },
];

export const CATEGORY_LABEL_MAP: Record<CourseCategory, string> = {
  general_education: 'หมวดวิชาศึกษาทั่วไป',
  core: 'หมวดวิชาแกน',
  major_required: 'หมวดวิชาเอกบังคับ',
  major_elective: 'หมวดวิชาเอกเลือก',
  free_elective: 'หมวดวิชาเลือกเสรี',
};

export const V1_CURRICULUM_ID = 'bba-ent-2566-cohort-1-2-regular';

export interface CurriculumCourse {
  id: string;
  curriculumId: string;
  courseCode: string;
  courseTitle: string;
  credits: number;
  category: CourseCategory;
  subcategory?: string;
  isZeroCreditRequirement: boolean;
  prerequisiteText?: string;
  sourcePage?: number;
  active: boolean;
}

export interface DegreePlanMapping {
  id: string;
  curriculumId: string;
  courseCode: string;
  courseTitle?: string;
  isPlanningSlot: boolean;
  yearLevel: number;
  semester: 1 | 2;
  cohort: '1/2';
  studyPlan: 'regular';
  sourcePage?: number;
  mappingStatus: 'verified' | 'needs_review';
}

export type ValidationSeverity = 'error' | 'warning';

export interface ValidationIssue {
  id: string;
  rowId?: string;
  rowNumber?: number;
  severity: ValidationSeverity;
  field?: string;
  message: string;
}

export interface CurriculumImportDraft {
  sourceFileName: string;
  sourceFormat: 'excel' | 'csv' | 'pdf' | 'manual';
  importedAt: string;
  rows: CurriculumCourse[];
  parserNotices: string[];
  unmatchedPdfLines?: Array<{ pageNumber: number; text: string }>;
}

export interface DegreePlanImportDraft {
  sourceFileName: string;
  sourceFormat: 'excel' | 'csv' | 'pdf' | 'manual';
  importedAt: string;
  rows: DegreePlanMapping[];
  excludedCount: number;
  parserNotices: string[];
}

export interface PublishedCurriculumBundle {
  curriculumId: string;
  academicYear: '2566';
  programName: string;
  cohort: '1/2';
  studyPlan: 'regular';
  status: 'published';
  courses: CurriculumCourse[];
  coursesSourceFileName?: string;
  coursesPublishedAt?: string;
  coursesVersion: number;
  degreePlan: DegreePlanMapping[];
  degreePlanSourceFileName?: string;
  degreePlanPublishedAt?: string;
  degreePlanVersion: number;
}
