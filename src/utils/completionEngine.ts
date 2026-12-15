import {
  CATEGORY_LABEL_MAP,
  COURSE_CATEGORIES,
  type CourseCategory,
  type CurriculumCourse,
  type DegreePlanMapping,
} from '../types/curriculum';
import type {
  CompletionCheckResult,
  ElectiveCategorySummary,
  ElectiveCourseAuditItem,
  RequiredCategorySummary,
  RequiredCourseAuditStatus,
  RequiredCourseCheckItem,
} from '../types/completion';
import type { StudentCourseRecord } from '../types/student';
import { courseCodeComparisonKey } from './curriculumValidation';
import { buildDegreePlanAuditMapping } from './degreePlanMapper';
import {
  deduplicateStudentRecordsLatest,
  evaluateGradeKind,
  normalizeStudentGrade,
  validateStudentRecords,
} from './studentValidation';

const REQUIRED_CATEGORIES = [
  'general_education',
  'core',
  'major_required',
] as const;

const TOTAL_CURRICULUM_CREDITS = 132;

function toRequiredStatus(
  grade: string,
  credits: number,
): RequiredCourseAuditStatus {
  const kind = evaluateGradeKind(normalizeStudentGrade(grade), credits);
  switch (kind) {
    case 'passed':
      return 'passed';
    case 'in_progress':
      return 'in_progress';
    case 'failed':
      return 'failed';
    case 'withdrawn_incomplete':
      return 'withdrawn_incomplete';
    default:
      return 'not_taken';
  }
}

export function evaluateCourseCompletion(
  publishedCourses: CurriculumCourse[],
  rawStudentRecords: StudentCourseRecord[],
  publishedDegreePlan: DegreePlanMapping[] = [],
): CompletionCheckResult {
  const activeCurriculumCourses = publishedCourses.filter(
    (c) => c.active !== false,
  );
  const hasPublishedCurriculum = activeCurriculumCourses.length > 0;

  const missingCurriculumCategories: CourseCategory[] = COURSE_CATEGORIES.filter(
    (cat) => !activeCurriculumCourses.some((c) => c.category === cat.id),
  ).map((cat) => cat.id);

  const missingRequiredCategories = missingCurriculumCategories.filter(
    (catId) =>
      catId === 'general_education' ||
      catId === 'core' ||
      catId === 'major_required',
  );

  const validationIssues = validateStudentRecords(
    rawStudentRecords,
    activeCurriculumCourses,
  );
  const errorIssues = validationIssues.filter((i) => i.severity === 'error');
  let hasDataQualityIssues = errorIssues.length > 0;
  const dataQualityMessages = errorIssues.map((i) => i.message);

  if (!hasPublishedCurriculum) {
    const emptyRequired: RequiredCategorySummary[] = REQUIRED_CATEGORIES.map(
      (categoryId) => {
        const meta = COURSE_CATEGORIES.find((c) => c.id === categoryId)!;
        return {
          category: categoryId,
          labelTh: CATEGORY_LABEL_MAP[categoryId],
          requiredCredits: meta.requiredCredits,
          earnedCredits: 0,
          inProgressCredits: 0,
          totalRequiredCourses: 0,
          passedCoursesCount: 0,
          zeroCreditTotalCount: 0,
          zeroCreditPassedCount: 0,
          isComplete: false,
          passedItems: [],
          remainingItems: [],
        };
      },
    );
    const majorMeta = COURSE_CATEGORIES.find((c) => c.id === 'major_elective')!;
    const freeMeta = COURSE_CATEGORIES.find((c) => c.id === 'free_elective')!;

    const emptyMajorElective: ElectiveCategorySummary = {
      category: 'major_elective',
      labelTh: CATEGORY_LABEL_MAP.major_elective,
      requiredCredits: majorMeta.requiredCredits,
      earnedCredits: 0,
      inProgressCredits: 0,
      remainingCredits: majorMeta.requiredCredits,
      curriculumListEarnedCredits: 0,
      outsideCurriculumEarnedCredits: 0,
      isComplete: false,
      passedItems: [],
      inProgressItems: [],
      otherItems: [],
    };
    const emptyFreeElective: ElectiveCategorySummary = {
      category: 'free_elective',
      labelTh: CATEGORY_LABEL_MAP.free_elective,
      requiredCredits: freeMeta.requiredCredits,
      earnedCredits: 0,
      inProgressCredits: 0,
      remainingCredits: freeMeta.requiredCredits,
      curriculumListEarnedCredits: 0,
      outsideCurriculumEarnedCredits: 0,
      isComplete: false,
      passedItems: [],
      inProgressItems: [],
      otherItems: [],
    };

    return {
      checkedAt: new Date().toISOString(),
      hasPublishedCurriculum: false,
      missingCurriculumCategories,
      hasDataQualityIssues: true,
      dataQualityMessages: [
        'ยังไม่มีข้อมูลรายวิชาหลักสูตร 2566 ที่เผยแพร่ในเบราว์เซอร์นี้ กรุณานำเข้าและเผยแพร่รายวิชา (หน้า 5–10) ในเมนู "ข้อมูลหลักสูตร" ก่อนจึงจะแยกหมวดวิชาได้ถูกต้อง',
        ...dataQualityMessages,
      ],
      overallComplete: false,
      overallStatusLabel: 'ยังไม่สามารถตรวจสอบได้ (ยังไม่มีข้อมูลหลักสูตร)',
      overallStatusNote:
        'กรุณานำเข้าและเผยแพร่รายวิชาหลักสูตร 2566 ในหน้า "ข้อมูลหลักสูตร" ก่อน เพื่อไม่ให้รายวิชาในหลักสูตรถูกจัดเป็นวิชานอกหลักสูตรหรือเลือกเสรี',
      effectiveEarnedCredits: 0,
      rawPassedCredits: 0,
      totalRequiredCredits: TOTAL_CURRICULUM_CREDITS,
      inProgressCreditsTotal: 0,
      progressPercentage: 0,
      requiredCategories: emptyRequired,
      majorElective: emptyMajorElective,
      freeElective: emptyFreeElective,
      allRemainingRequiredCourses: [],
      allPassedRequiredCourses: [],
      outsideCurriculumPassedCourses: [],
      outsideCurriculumOtherCourses: [],
      degreePlanAudit: buildDegreePlanAuditMapping(
        [],
        publishedDegreePlan,
        emptyRequired,
        emptyMajorElective,
        emptyFreeElective,
      ),
    };
  }

  if (missingRequiredCategories.length > 0) {
    hasDataQualityIssues = true;
    const missingLabels = missingRequiredCategories
      .map((catId) => CATEGORY_LABEL_MAP[catId])
      .join(', ');
    dataQualityMessages.unshift(
      `ข้อมูลหลักสูตร 2566 ที่เผยแพร่ยังขาดรายวิชาใน: ${missingLabels} — รายวิชาในหมวดที่ขาดอาจถูกจัดไปอยู่ใน "วิชาเลือกเสรี" หรือ "ไม่พบในหลักสูตร" กรุณาตรวจสอบและเผยแพร่ข้อมูลหลักสูตรหน้า 5–10 ให้ครบถ้วนในหน้า "ข้อมูลหลักสูตร"`,
    );
  }

  // Deduplicate keeping latest entry per normalized course code (confirmed policy)
  const studentRecords = deduplicateStudentRecordsLatest(rawStudentRecords);

  const studentByKey = new Map<string, StudentCourseRecord>();
  for (const rec of studentRecords) {
    const key = courseCodeComparisonKey(rec.courseCode);
    if (key) {
      studentByKey.set(key, rec);
    }
  }

  const curriculumByKey = new Map<string, CurriculumCourse>();
  for (const course of activeCurriculumCourses) {
    const key = courseCodeComparisonKey(course.courseCode);
    if (key) {
      curriculumByKey.set(key, course);
    }
  }

  // 1. Evaluate Required Categories (GenEd 30, Core 54, Major Required 30)
  const requiredCategories: RequiredCategorySummary[] = REQUIRED_CATEGORIES.map(
    (categoryId) => {
      const meta = COURSE_CATEGORIES.find((c) => c.id === categoryId)!;
      const categoryCourses = activeCurriculumCourses.filter(
        (c) => c.category === categoryId,
      );

      const passedItems: RequiredCourseCheckItem[] = [];
      const remainingItems: RequiredCourseCheckItem[] = [];
      let earnedCredits = 0;
      let inProgressCredits = 0;
      let zeroCreditTotalCount = 0;
      let zeroCreditPassedCount = 0;

      for (const course of categoryCourses) {
        const key = courseCodeComparisonKey(course.courseCode);
        const rec = studentByKey.get(key);
        const status: RequiredCourseAuditStatus = rec
          ? toRequiredStatus(rec.grade, course.credits)
          : 'not_taken';

        if (course.credits === 0) {
          zeroCreditTotalCount += 1;
        }

        const checkItem: RequiredCourseCheckItem = {
          course,
          status,
          studentRecord: rec,
        };

        if (status === 'passed') {
          passedItems.push(checkItem);
          earnedCredits += course.credits;
          if (course.credits === 0) {
            zeroCreditPassedCount += 1;
          }
        } else {
          remainingItems.push(checkItem);
          if (status === 'in_progress') {
            inProgressCredits += course.credits;
          }
        }
      }

      const isComplete =
        categoryCourses.length > 0 &&
        remainingItems.length === 0 &&
        earnedCredits >= meta.requiredCredits;

      return {
        category: categoryId,
        labelTh: CATEGORY_LABEL_MAP[categoryId],
        requiredCredits: meta.requiredCredits,
        earnedCredits,
        inProgressCredits,
        totalRequiredCourses: categoryCourses.length,
        passedCoursesCount: passedItems.length,
        zeroCreditTotalCount,
        zeroCreditPassedCount,
        isComplete,
        passedItems,
        remainingItems,
      };
    },
  );

  // 2. Evaluate Major Electives (>= 12 credits, strictly from curriculum major_elective list)
  const majorElectiveMeta = COURSE_CATEGORIES.find(
    (c) => c.id === 'major_elective',
  )!;
  const majorPassed: ElectiveCourseAuditItem[] = [];
  const majorInProgress: ElectiveCourseAuditItem[] = [];
  const majorOther: ElectiveCourseAuditItem[] = [];
  const countedMajorKeys = new Set<string>();
  let majorEarnedCredits = 0;
  let majorInProgressCredits = 0;

  for (const rec of studentRecords) {
    const key = courseCodeComparisonKey(rec.courseCode);
    const matchedCourse = curriculumByKey.get(key);
    if (!matchedCourse || matchedCourse.category !== 'major_elective') continue;
    if (countedMajorKeys.has(key)) continue;
    countedMajorKeys.add(key);

    const trustedRecord: StudentCourseRecord = {
      ...rec,
      courseCode: matchedCourse.courseCode,
      courseTitle: matchedCourse.courseTitle,
      credits: matchedCourse.credits,
      matchStatus: 'in_curriculum',
      matchedCategory: 'major_elective',
    };

    const kind = evaluateGradeKind(
      normalizeStudentGrade(rec.grade),
      matchedCourse.credits,
    );

    if (kind === 'passed') {
      majorPassed.push({
        record: trustedRecord,
        sourceOrigin: 'curriculum_list',
        status: 'passed',
      });
      majorEarnedCredits += matchedCourse.credits;
    } else if (kind === 'in_progress') {
      majorInProgress.push({
        record: trustedRecord,
        sourceOrigin: 'curriculum_list',
        status: 'in_progress',
      });
      majorInProgressCredits += matchedCourse.credits;
    } else if (kind === 'failed' || kind === 'withdrawn_incomplete') {
      majorOther.push({
        record: trustedRecord,
        sourceOrigin: 'curriculum_list',
        status: kind === 'failed' ? 'failed' : 'withdrawn_incomplete',
      });
    }
  }

  const majorElective: ElectiveCategorySummary = {
    category: 'major_elective',
    labelTh: CATEGORY_LABEL_MAP.major_elective,
    requiredCredits: majorElectiveMeta.requiredCredits,
    earnedCredits: majorEarnedCredits,
    inProgressCredits: majorInProgressCredits,
    remainingCredits: Math.max(
      0,
      majorElectiveMeta.requiredCredits - majorEarnedCredits,
    ),
    curriculumListEarnedCredits: majorEarnedCredits,
    outsideCurriculumEarnedCredits: 0,
    isComplete: majorEarnedCredits >= majorElectiveMeta.requiredCredits,
    passedItems: majorPassed,
    inProgressItems: majorInProgress,
    otherItems: majorOther,
  };

  // 3. Evaluate Free Electives (>= 6 credits: curriculum free_elective list + passed outside-curriculum courses per confirmed policy)
  const freeElectiveMeta = COURSE_CATEGORIES.find(
    (c) => c.id === 'free_elective',
  )!;
  const freePassed: ElectiveCourseAuditItem[] = [];
  const freeInProgress: ElectiveCourseAuditItem[] = [];
  const freeOther: ElectiveCourseAuditItem[] = [];
  const outsideCurriculumPassedCourses: StudentCourseRecord[] = [];
  const outsideCurriculumOtherCourses: StudentCourseRecord[] = [];
  const countedFreeKeys = new Set<string>();
  let freeCurriculumCredits = 0;
  let freeOutsideCredits = 0;
  let freeInProgressCredits = 0;

  for (const rec of studentRecords) {
    const key = courseCodeComparisonKey(rec.courseCode);
    if (!key) continue;
    const matchedCourse = curriculumByKey.get(key);

    if (matchedCourse) {
      if (matchedCourse.category !== 'free_elective') continue;
      if (countedFreeKeys.has(key)) continue;
      countedFreeKeys.add(key);

      const trustedRecord: StudentCourseRecord = {
        ...rec,
        courseCode: matchedCourse.courseCode,
        courseTitle: matchedCourse.courseTitle,
        credits: matchedCourse.credits,
        matchStatus: 'in_curriculum',
        matchedCategory: 'free_elective',
      };

      const kind = evaluateGradeKind(
        normalizeStudentGrade(rec.grade),
        matchedCourse.credits,
      );

      if (kind === 'passed') {
        freePassed.push({
          record: trustedRecord,
          sourceOrigin: 'curriculum_list',
          status: 'passed',
        });
        freeCurriculumCredits += matchedCourse.credits;
      } else if (kind === 'in_progress') {
        freeInProgress.push({
          record: trustedRecord,
          sourceOrigin: 'curriculum_list',
          status: 'in_progress',
        });
        freeInProgressCredits += matchedCourse.credits;
      } else if (kind === 'failed' || kind === 'withdrawn_incomplete') {
        freeOther.push({
          record: trustedRecord,
          sourceOrigin: 'curriculum_list',
          status: kind === 'failed' ? 'failed' : 'withdrawn_incomplete',
        });
      }
      continue;
    }

    // Course not found in the selected 2566 curriculum
    if (countedFreeKeys.has(key)) continue;
    countedFreeKeys.add(key);

    const credits = Number.isFinite(rec.credits) ? rec.credits : 0;
    const kind = evaluateGradeKind(normalizeStudentGrade(rec.grade), credits);

    const outsideRecord: StudentCourseRecord = {
      ...rec,
      credits,
      matchStatus: 'outside_curriculum',
      matchedCategory: undefined,
    };

    if (kind === 'passed') {
      outsideCurriculumPassedCourses.push(outsideRecord);
      freePassed.push({
        record: outsideRecord,
        sourceOrigin: 'outside_curriculum',
        status: 'passed',
      });
      freeOutsideCredits += credits;
    } else {
      outsideCurriculumOtherCourses.push(outsideRecord);
      if (kind === 'in_progress') {
        freeInProgress.push({
          record: outsideRecord,
          sourceOrigin: 'outside_curriculum',
          status: 'in_progress',
        });
        freeInProgressCredits += credits;
      } else if (kind === 'failed' || kind === 'withdrawn_incomplete') {
        freeOther.push({
          record: outsideRecord,
          sourceOrigin: 'outside_curriculum',
          status: kind === 'failed' ? 'failed' : 'withdrawn_incomplete',
        });
      }
    }
  }

  const freeEarnedTotal = freeCurriculumCredits + freeOutsideCredits;

  const freeElective: ElectiveCategorySummary = {
    category: 'free_elective',
    labelTh: CATEGORY_LABEL_MAP.free_elective,
    requiredCredits: freeElectiveMeta.requiredCredits,
    earnedCredits: freeEarnedTotal,
    inProgressCredits: freeInProgressCredits,
    remainingCredits: Math.max(
      0,
      freeElectiveMeta.requiredCredits - freeEarnedTotal,
    ),
    curriculumListEarnedCredits: freeCurriculumCredits,
    outsideCurriculumEarnedCredits: freeOutsideCredits,
    isComplete: freeEarnedTotal >= freeElectiveMeta.requiredCredits,
    passedItems: freePassed,
    inProgressItems: freeInProgress,
    otherItems: freeOther,
  };

  // 4. Overall Totals & Status
  const allRemainingRequiredCourses = requiredCategories.flatMap(
    (cat) => cat.remainingItems,
  );
  const allPassedRequiredCourses = requiredCategories.flatMap(
    (cat) => cat.passedItems,
  );

  const requiredEarnedCredits = requiredCategories.reduce(
    (sum, cat) => sum + cat.earnedCredits,
    0,
  );
  const requiredInProgressCredits = requiredCategories.reduce(
    (sum, cat) => sum + cat.inProgressCredits,
    0,
  );

  const effectiveEarnedCredits =
    requiredEarnedCredits +
    Math.min(majorElective.earnedCredits, majorElective.requiredCredits) +
    Math.min(freeElective.earnedCredits, freeElective.requiredCredits);

  const rawPassedCredits =
    requiredEarnedCredits +
    majorElective.earnedCredits +
    freeElective.earnedCredits;

  const inProgressCreditsTotal =
    requiredInProgressCredits +
    majorElective.inProgressCredits +
    freeElective.inProgressCredits;

  const progressPercentage = Math.min(
    100,
    Math.round((effectiveEarnedCredits / TOTAL_CURRICULUM_CREDITS) * 100),
  );

  const allRequiredCategoriesComplete = requiredCategories.every(
    (c) => c.isComplete,
  );

  const overallComplete =
    hasPublishedCurriculum &&
    !hasDataQualityIssues &&
    allRequiredCategoriesComplete &&
    majorElective.isComplete &&
    freeElective.isComplete;

  let overallStatusLabel = 'ยังไม่ครบตามข้อกำหนดของหลักสูตร';
  let overallStatusNote =
    'ยังมีรายวิชาบังคับหรือหน่วยกิตหมวดวิชาเลือกที่ต้องสอบผ่านเพิ่มเติม ตามรายการที่แสดงด้านล่าง';

  if (missingRequiredCategories.length > 0) {
    overallStatusLabel = 'ข้อมูลหลักสูตรที่เผยแพร่อยู่ยังไม่ครบทุกหมวด';
    overallStatusNote =
      'พบว่าข้อมูลหลักสูตร 2566 ที่เผยแพร่ในเบราว์เซอร์ยังขาดบางหมวดวิชา กรุณาตรวจสอบและเผยแพร่รายวิชาหลักสูตรหน้า 5–10 ให้ครบในหน้า "ข้อมูลหลักสูตร" แล้วกลับมาตรวจสอบอีกครั้ง';
  } else if (hasDataQualityIssues) {
    overallStatusLabel = 'พบข้อมูลผลการเรียนที่ต้องตรวจสอบก่อนสรุปผล';
    overallStatusNote =
      'พบข้อผิดพลาดในข้อมูลที่นำเข้า กรุณาแก้ไขรายการที่มีข้อผิดพลาดให้ครบถ้วนก่อนยืนยันผล';
  } else if (overallComplete) {
    overallStatusLabel = 'เรียนครบตามข้อกำหนดของหลักสูตร';
    overallStatusNote =
      'ผลการตรวจสอบนี้อ้างอิงจากข้อมูลหลักสูตร 2566 และผลการเรียนที่นำเข้าในระบบ เพื่อช่วยวางแผนการเรียนเท่านั้น ไม่ใช่เอกสารรับรองการสำเร็จการศึกษาอย่างเป็นทางการจากสำนักทะเบียน';
  }

  const degreePlanAudit = buildDegreePlanAuditMapping(
    activeCurriculumCourses,
    publishedDegreePlan,
    requiredCategories,
    majorElective,
    freeElective,
  );

  return {
    checkedAt: new Date().toISOString(),
    hasPublishedCurriculum,
    missingCurriculumCategories,
    hasDataQualityIssues,
    dataQualityMessages,
    overallComplete,
    overallStatusLabel,
    overallStatusNote,
    effectiveEarnedCredits,
    rawPassedCredits,
    totalRequiredCredits: TOTAL_CURRICULUM_CREDITS,
    inProgressCreditsTotal,
    progressPercentage,
    requiredCategories,
    majorElective,
    freeElective,
    allRemainingRequiredCourses,
    allPassedRequiredCourses,
    outsideCurriculumPassedCourses,
    outsideCurriculumOtherCourses,
    degreePlanAudit,
  };
}
