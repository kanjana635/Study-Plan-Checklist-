export type PageId = 'overview' | 'curriculum' | 'student-check';

export interface NavItem {
  id: PageId;
  label: string;
  shortDescription: string;
}

export interface CurriculumScope {
  academicYear: string;
  cohort: string;
  studyPlan: string;
  headerSubtitle: string;
  scopeSummary: string;
}

export interface DemoSummaryMetric {
  id: string;
  label: string;
  value: string;
  unit: string;
  helperText: string;
  demoTag: string;
}

export interface FutureImportSection {
  id: 'curriculum-courses' | 'degree-plan';
  title: string;
  description: string;
  expectedContentNote: string;
  disabledButtonLabel: string;
}
