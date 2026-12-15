import type {
  CurriculumCourse,
  DegreePlanMapping,
  PublishedCurriculumBundle,
} from '../types/curriculum';
import { V1_CURRICULUM_ID } from '../types/curriculum';

const STORAGE_KEY = 'ccc_v1_published_curriculum_2566_1_2_regular';

export function createEmptyBundle(): PublishedCurriculumBundle {
  return {
    curriculumId: V1_CURRICULUM_ID,
    academicYear: '2566',
    programName: 'หลักสูตรบริหารธุรกิจบัณฑิต สาขาวิชาการเป็นเจ้าของธุรกิจ',
    cohort: '1/2',
    studyPlan: 'regular',
    status: 'published',
    courses: [],
    coursesVersion: 0,
    degreePlan: [],
    degreePlanVersion: 0,
  };
}

export function loadPublishedBundle(): PublishedCurriculumBundle {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyBundle();
    const parsed = JSON.parse(raw) as Partial<PublishedCurriculumBundle>;
    if (!parsed || typeof parsed !== 'object') return createEmptyBundle();

    return {
      ...createEmptyBundle(),
      ...parsed,
      courses: Array.isArray(parsed.courses) ? parsed.courses : [],
      degreePlan: Array.isArray(parsed.degreePlan) ? parsed.degreePlan : [],
      coursesVersion:
        typeof parsed.coursesVersion === 'number' ? parsed.coursesVersion : 0,
      degreePlanVersion:
        typeof parsed.degreePlanVersion === 'number'
          ? parsed.degreePlanVersion
          : 0,
    };
  } catch {
    return createEmptyBundle();
  }
}

export function savePublishedCourses(
  courses: CurriculumCourse[],
  sourceFileName: string,
): PublishedCurriculumBundle {
  const current = loadPublishedBundle();
  const next: PublishedCurriculumBundle = {
    ...current,
    courses,
    coursesSourceFileName: sourceFileName,
    coursesPublishedAt: new Date().toISOString(),
    coursesVersion: current.coursesVersion + 1,
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function savePublishedDegreePlan(
  degreePlan: DegreePlanMapping[],
  sourceFileName: string,
): PublishedCurriculumBundle {
  const current = loadPublishedBundle();
  const next: PublishedCurriculumBundle = {
    ...current,
    degreePlan,
    degreePlanSourceFileName: sourceFileName,
    degreePlanPublishedAt: new Date().toISOString(),
    degreePlanVersion: current.degreePlanVersion + 1,
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function clearPublishedBundle(): PublishedCurriculumBundle {
  window.localStorage.removeItem(STORAGE_KEY);
  return createEmptyBundle();
}

export function cachePublishedBundle(bundle: PublishedCurriculumBundle): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore localStorage quota failure
  }
}

export function downloadBundleJson(bundle: PublishedCurriculumBundle): void {
  const blob = new Blob([JSON.stringify(bundle, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `curriculum-2566-cohort-1-2-regular-v${bundle.coursesVersion}-${bundle.degreePlanVersion}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
