import {
  CATEGORY_LABEL_MAP,
  type CurriculumCourse,
  type DegreePlanMapping,
} from '../types/curriculum';
import type {
  DegreePlanAuditMapping,
  DegreePlanElectiveSlotItem,
  DegreePlanMappedCourseItem,
  DegreePlanTermGroup,
  DegreePlanTermRow,
  ElectiveCategorySummary,
  RequiredCategorySummary,
  RequiredCourseCheckItem,
} from '../types/completion';
import { courseCodeComparisonKey } from './curriculumValidation';

export const UNMAPPED_DEGREE_PLAN_LABEL =
  'ไม่พบข้อมูลภาคการศึกษาใน Degree Plan';

export function formatTermLabelTh(yearLevel: number, semester: 1 | 2): string {
  return `ชั้นปีที่ ${yearLevel} — ภาคการศึกษาที่ ${semester}`;
}

function parsePlanningSlotMeta(
  row: DegreePlanMapping,
): { slotKind: 'major_elective' | 'free_elective'; slotIndex: number } | null {
  const code = row.courseCode.trim().toLowerCase();
  const title = (row.courseTitle ?? '').trim().toLowerCase();
  const combined = `${code} ${title}`;

  if (
    combined.includes('major elective') ||
    combined.includes('วิชาเอกเลือก')
  ) {
    const numMatch = row.courseCode.match(/(\d+)/);
    return {
      slotKind: 'major_elective',
      slotIndex: numMatch ? Number(numMatch[1]) : 1,
    };
  }

  if (
    combined.includes('free elective') ||
    combined.includes('วิชาเลือกเสรี')
  ) {
    const numMatch = row.courseCode.match(/(\d+)/);
    return {
      slotKind: 'free_elective',
      slotIndex: numMatch ? Number(numMatch[1]) : 1,
    };
  }

  return null;
}

export function buildDegreePlanAuditMapping(
  publishedCourses: CurriculumCourse[],
  publishedDegreePlan: DegreePlanMapping[],
  requiredCategories: RequiredCategorySummary[],
  majorElective: ElectiveCategorySummary,
  freeElective: ElectiveCategorySummary,
): DegreePlanAuditMapping {
  const v1PlanRows = publishedDegreePlan.filter(
    (dp) => dp.cohort === '1/2' && dp.studyPlan === 'regular',
  );
  const hasPublishedDegreePlan = v1PlanRows.length > 0;

  let verifiedCount = 0;
  let needsReviewCount = 0;
  for (const dp of v1PlanRows) {
    if (dp.mappingStatus === 'verified') verifiedCount += 1;
    else needsReviewCount += 1;
  }

  // Index non-slot Degree Plan entries by normalized comparison key
  const planByCourseKey = new Map<string, DegreePlanMapping>();
  for (const dp of v1PlanRows) {
    if (dp.isPlanningSlot) continue;
    const key = courseCodeComparisonKey(dp.courseCode);
    if (key && !planByCourseKey.has(key)) {
      planByCourseKey.set(key, dp);
    }
  }

  const allRemainingRequired = requiredCategories.flatMap(
    (cat) => cat.remainingItems,
  );
  const allRequiredByKey = new Map<string, RequiredCourseCheckItem>();
  for (const cat of requiredCategories) {
    for (const item of [...cat.passedItems, ...cat.remainingItems]) {
      const key = courseCodeComparisonKey(item.course.courseCode);
      if (key) allRequiredByKey.set(key, item);
    }
  }

  const curriculumByKey = new Map<string, CurriculumCourse>();
  for (const c of publishedCourses) {
    if (c.active === false) continue;
    const key = courseCodeComparisonKey(c.courseCode);
    if (key) curriculumByKey.set(key, c);
  }

  // 1. Map every remaining required course to its Degree Plan semester (or explicitly mark unmapped)
  const remainingRequiredMapped: DegreePlanMappedCourseItem[] = [];
  const remainingRequiredUnmapped: DegreePlanMappedCourseItem[] = [];

  for (const item of allRemainingRequired) {
    const key = courseCodeComparisonKey(item.course.courseCode);
    const dpMatch = planByCourseKey.get(key);

    if (dpMatch) {
      remainingRequiredMapped.push({
        course: item.course,
        status: item.status,
        studentRecord: item.studentRecord,
        isMapped: true,
        yearLevel: dpMatch.yearLevel,
        semester: dpMatch.semester,
        termLabelTh: formatTermLabelTh(dpMatch.yearLevel, dpMatch.semester),
        mappingStatus: dpMatch.mappingStatus,
        sourcePage: dpMatch.sourcePage,
      });
    } else {
      remainingRequiredUnmapped.push({
        course: item.course,
        status: item.status,
        studentRecord: item.studentRecord,
        isMapped: false,
        termLabelTh: UNMAPPED_DEGREE_PLAN_LABEL,
      });
    }
  }

  // Sort mapped courses chronologically (year -> semester -> course code)
  remainingRequiredMapped.sort((a, b) => {
    const ya = a.yearLevel ?? 99;
    const yb = b.yearLevel ?? 99;
    if (ya !== yb) return ya - yb;
    const sa = a.semester ?? 9;
    const sb = b.semester ?? 9;
    if (sa !== sb) return sa - sb;
    return a.course.courseCode.localeCompare(b.course.courseCode);
  });

  const allRemainingWithDegreePlan: DegreePlanMappedCourseItem[] = [
    ...remainingRequiredMapped,
    ...remainingRequiredUnmapped,
  ];

  // 2. Collect elective planning slots without inventing specific course codes (FR-08)
  const majorElectiveSlots: DegreePlanElectiveSlotItem[] = [];
  const freeElectiveSlots: DegreePlanElectiveSlotItem[] = [];

  for (const dp of v1PlanRows) {
    const slotMeta = parsePlanningSlotMeta(dp);
    if (!dp.isPlanningSlot && !slotMeta) continue;

    const inferredKind =
      slotMeta?.slotKind ??
      (dp.courseCode.toLowerCase().includes('free')
        ? 'free_elective'
        : 'major_elective');

    const targetList =
      inferredKind === 'major_elective'
        ? majorElectiveSlots
        : freeElectiveSlots;

    targetList.push({
      id: dp.id,
      slotCode: dp.courseCode,
      slotKind: inferredKind,
      slotIndex: slotMeta?.slotIndex ?? targetList.length + 1,
      yearLevel: dp.yearLevel,
      semester: dp.semester,
      termLabelTh: formatTermLabelTh(dp.yearLevel, dp.semester),
      creditsEstimate: 3,
      sourcePage: dp.sourcePage,
      mappingStatus: dp.mappingStatus,
    });
  }

  majorElectiveSlots.sort(
    (a, b) => a.yearLevel - b.yearLevel || a.semester - b.semester || a.slotIndex - b.slotIndex,
  );
  freeElectiveSlots.sort(
    (a, b) => a.yearLevel - b.yearLevel || a.semester - b.semester || a.slotIndex - b.slotIndex,
  );

  // Determine slot fulfillment status purely from total earned / in-progress credits (3 cr per slot)
  const majorSlotCountSatisfied = Math.floor(majorElective.earnedCredits / 3);
  const majorSlotCountWithInProgress = Math.floor(
    (majorElective.earnedCredits + majorElective.inProgressCredits) / 3,
  );
  const freeSlotCountSatisfied = Math.floor(freeElective.earnedCredits / 3);
  const freeSlotCountWithInProgress = Math.floor(
    (freeElective.earnedCredits + freeElective.inProgressCredits) / 3,
  );

  // 3. Build chronological Year 1-4 / Semester 1-2 Term Groups
  const termGroupsMap = new Map<string, DegreePlanTermGroup>();

  const ensureTermGroup = (yearLevel: number, semester: 1 | 2) => {
    const termKey = `y${yearLevel}-s${semester}`;
    let group = termGroupsMap.get(termKey);
    if (!group) {
      group = {
        termKey,
        yearLevel,
        semester,
        termLabelTh: formatTermLabelTh(yearLevel, semester),
        rows: [],
        totalPlannedCourses: 0,
        passedRequiredCount: 0,
        remainingRequiredCount: 0,
        remainingRequiredCredits: 0,
        electiveSlotCount: 0,
      };
      termGroupsMap.set(termKey, group);
    }
    return group;
  };

  // Pre-index planning slot positions to assign slot status consistently
  const majorSlotOrder = new Map(majorElectiveSlots.map((s, idx) => [s.id, idx]));
  const freeSlotOrder = new Map(freeElectiveSlots.map((s, idx) => [s.id, idx]));

  for (const dp of v1PlanRows) {
    const group = ensureTermGroup(dp.yearLevel, dp.semester);
    const slotMeta = parsePlanningSlotMeta(dp);

    if (dp.isPlanningSlot || slotMeta) {
      const kind =
        slotMeta?.slotKind ??
        (dp.courseCode.toLowerCase().includes('free')
          ? 'free_elective'
          : 'major_elective');
      const idx =
        kind === 'major_elective'
          ? (majorSlotOrder.get(dp.id) ?? 0)
          : (freeSlotOrder.get(dp.id) ?? 0);
      const satisfiedCount =
        kind === 'major_elective'
          ? majorSlotCountSatisfied
          : freeSlotCountSatisfied;
      const inProgressMaxCount =
        kind === 'major_elective'
          ? majorSlotCountWithInProgress
          : freeSlotCountWithInProgress;

      let slotStatus: DegreePlanTermRow['status'] = 'slot_remaining';
      if (idx < satisfiedCount) {
        slotStatus = 'slot_satisfied';
      } else if (idx < inProgressMaxCount) {
        slotStatus = 'slot_in_progress';
      }

      group.rows.push({
        id: dp.id,
        kind: 'elective_slot',
        courseCode: dp.courseCode,
        courseTitle:
          kind === 'major_elective'
            ? 'ช่องแผนวิชาเอกเลือก (เลือกจากกลุ่มวิชาเอกเลือกในหลักสูตร)'
            : 'ช่องแผนวิชาเลือกเสรี (เลือกจากวิชาเลือกเสรีในหลักสูตรหรือนอกหลักสูตร)',
        credits: 3,
        categoryLabelTh: CATEGORY_LABEL_MAP[kind],
        status: slotStatus,
        mappingStatus: dp.mappingStatus,
      });
      group.electiveSlotCount += 1;
      continue;
    }

    const key = courseCodeComparisonKey(dp.courseCode);
    const reqCheck = allRequiredByKey.get(key);
    const currCourse = curriculumByKey.get(key);
    const status = reqCheck?.status ?? 'not_taken';
    const credits = reqCheck?.course.credits ?? currCourse?.credits ?? 3;

    group.rows.push({
      id: dp.id,
      kind: 'required_course',
      courseCode: reqCheck?.course.courseCode ?? currCourse?.courseCode ?? dp.courseCode,
      courseTitle:
        reqCheck?.course.courseTitle ??
        currCourse?.courseTitle ??
        dp.courseTitle ??
        dp.courseCode,
      credits,
      categoryLabelTh: currCourse
        ? CATEGORY_LABEL_MAP[currCourse.category]
        : 'รายวิชาตามแผนการศึกษา',
      status,
      grade: reqCheck?.studentRecord?.grade,
      prerequisiteText: currCourse?.prerequisiteText,
      mappingStatus: dp.mappingStatus,
    });

    group.totalPlannedCourses += 1;
    if (status === 'passed') {
      group.passedRequiredCount += 1;
    } else {
      group.remainingRequiredCount += 1;
      group.remainingRequiredCredits += credits;
    }
  }

  const termGroups = [...termGroupsMap.values()].sort(
    (a, b) => a.yearLevel - b.yearLevel || a.semester - b.semester,
  );

  return {
    hasPublishedDegreePlan,
    totalMappingsCount: v1PlanRows.length,
    verifiedCount,
    needsReviewCount,
    remainingRequiredMapped,
    remainingRequiredUnmapped,
    allRemainingWithDegreePlan,
    termGroups,
    majorElectiveSlots,
    freeElectiveSlots,
  };
}
