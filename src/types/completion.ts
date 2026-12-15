import type {
  CourseCategory,
  CurriculumCourse,
  DegreePlanMapping,
} from './curriculum';
import type { StudentCourseRecord } from './student';

export type RequiredCourseAuditStatus =
  | 'passed'
  | 'in_progress'
  | 'failed'
  | 'withdrawn_incomplete'
  | 'not_taken';

export interface RequiredCourseCheckItem {
  course: CurriculumCourse;
  status: RequiredCourseAuditStatus;
  studentRecord?: StudentCourseRecord;
}

export interface RequiredCategorySummary {
  category: 'general_education' | 'core' | 'major_required';
  labelTh: string;
  requiredCredits: number;
  earnedCredits: number;
  inProgressCredits: number;
  totalRequiredCourses: number;
  passedCoursesCount: number;
  zeroCreditTotalCount: number;
  zeroCreditPassedCount: number;
  isComplete: boolean;
  passedItems: RequiredCourseCheckItem[];
  remainingItems: RequiredCourseCheckItem[];
}

export interface ElectiveCourseAuditItem {
  record: StudentCourseRecord;
  sourceOrigin: 'curriculum_list' | 'outside_curriculum';
  status: 'passed' | 'in_progress' | 'failed' | 'withdrawn_incomplete';
}

export interface ElectiveCategorySummary {
  category: 'major_elective' | 'free_elective';
  labelTh: string;
  requiredCredits: number;
  earnedCredits: number;
  inProgressCredits: number;
  remainingCredits: number;
  curriculumListEarnedCredits: number;
  outsideCurriculumEarnedCredits: number;
  isComplete: boolean;
  passedItems: ElectiveCourseAuditItem[];
  inProgressItems: ElectiveCourseAuditItem[];
  otherItems: ElectiveCourseAuditItem[];
}

export interface DegreePlanMappedCourseItem {
  course: CurriculumCourse;
  status: RequiredCourseAuditStatus;
  studentRecord?: StudentCourseRecord;
  isMapped: boolean;
  yearLevel?: number;
  semester?: 1 | 2;
  termLabelTh: string;
  mappingStatus?: DegreePlanMapping['mappingStatus'];
  sourcePage?: number;
}

export interface DegreePlanElectiveSlotItem {
  id: string;
  slotCode: string;
  slotKind: 'major_elective' | 'free_elective';
  slotIndex: number;
  yearLevel: number;
  semester: 1 | 2;
  termLabelTh: string;
  creditsEstimate: number;
  sourcePage?: number;
  mappingStatus: DegreePlanMapping['mappingStatus'];
}

export interface DegreePlanTermRow {
  id: string;
  kind: 'required_course' | 'elective_slot';
  courseCode: string;
  courseTitle: string;
  credits: number;
  categoryLabelTh: string;
  status:
    | RequiredCourseAuditStatus
    | 'slot_satisfied'
    | 'slot_in_progress'
    | 'slot_remaining';
  grade?: string;
  prerequisiteText?: string;
  mappingStatus: DegreePlanMapping['mappingStatus'];
}

export interface DegreePlanTermGroup {
  termKey: string;
  yearLevel: number;
  semester: 1 | 2;
  termLabelTh: string;
  rows: DegreePlanTermRow[];
  totalPlannedCourses: number;
  passedRequiredCount: number;
  remainingRequiredCount: number;
  remainingRequiredCredits: number;
  electiveSlotCount: number;
}

export interface DegreePlanAuditMapping {
  hasPublishedDegreePlan: boolean;
  totalMappingsCount: number;
  verifiedCount: number;
  needsReviewCount: number;
  remainingRequiredMapped: DegreePlanMappedCourseItem[];
  remainingRequiredUnmapped: DegreePlanMappedCourseItem[];
  allRemainingWithDegreePlan: DegreePlanMappedCourseItem[];
  termGroups: DegreePlanTermGroup[];
  majorElectiveSlots: DegreePlanElectiveSlotItem[];
  freeElectiveSlots: DegreePlanElectiveSlotItem[];
}

export interface CompletionCheckResult {
  checkedAt: string;
  hasPublishedCurriculum: boolean;
  missingCurriculumCategories: CourseCategory[];
  hasDataQualityIssues: boolean;
  dataQualityMessages: string[];
  overallComplete: boolean;
  overallStatusLabel: string;
  overallStatusNote: string;

  /** Effective credits applied toward the 132-credit structure (caps electives at 12 and 6) */
  effectiveEarnedCredits: number;
  /** Raw sum of all passed credits (including excess electives or outside-curriculum courses) */
  rawPassedCredits: number;
  totalRequiredCredits: number;
  inProgressCreditsTotal: number;
  progressPercentage: number;

  requiredCategories: RequiredCategorySummary[];
  majorElective: ElectiveCategorySummary;
  freeElective: ElectiveCategorySummary;

  /** All remaining required courses (GenEd + Core + Major Required) not yet passed */
  allRemainingRequiredCourses: RequiredCourseCheckItem[];
  /** All passed required courses across GenEd + Core + Major Required */
  allPassedRequiredCourses: RequiredCourseCheckItem[];

  /** Passed courses that do not appear in the published curriculum dataset (FR-09) */
  outsideCurriculumPassedCourses: StudentCourseRecord[];
  /** Non-passed courses outside curriculum (in-progress /, failed F/U, W/I) */
  outsideCurriculumOtherCourses: StudentCourseRecord[];

  /** Module 5: Degree Plan semester mapping (cohort 1/2 regular plan) */
  degreePlanAudit: DegreePlanAuditMapping;
}
