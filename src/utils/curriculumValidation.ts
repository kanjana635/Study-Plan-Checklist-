import {
  COURSE_CATEGORIES,
  V1_CURRICULUM_ID,
  type CourseCategory,
  type CurriculumCourse,
  type DegreePlanMapping,
  type ValidationIssue,
} from '../types/curriculum';

export function normalizeCourseCode(raw: string): string {
  return raw
    .replace(/[\u200B-\u200D\uFEFF\u00AD\u00A0]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

export function courseCodeComparisonKey(raw: string): string {
  return raw
    .replace(/[\u200B-\u200D\uFEFF\u00AD\u00A0]/g, '')
    .trim()
    .replace(/[\s-]+/g, '')
    .toUpperCase();
}

export function isValidCourseCodeFormat(code: string): boolean {
  const normalized = normalizeCourseCode(code);
  if (normalized.length < 3) return false;
  return /^[A-Z0-9][A-Z0-9\s-]{1,18}[A-Z0-9]$/.test(normalized) && /\d/.test(normalized);
}

export function detectPlanningSlot(rawText: string): boolean {
  const text = rawText.trim().toLowerCase();
  return (
    text.includes('elective') ||
    text.includes('วิชาเอกเลือก') ||
    text.includes('วิชาเลือกเสรี') ||
    text.includes('เลือกเสรี') ||
    text.includes('slot')
  );
}

export function normalizeCategory(raw: string): CourseCategory | null {
  const value = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!value) return null;

  if (
    value === 'general_education' ||
    value.includes('general') ||
    value.includes('ศึกษาทั่วไป') ||
    value === 'ge' ||
    value === 'gened' ||
    value === 'gen ed' ||
    value.includes('กลุ่มวิชาภาษาอังกฤษ') ||
    value.includes('บูรณาการทักษะ')
  ) {
    return 'general_education';
  }
  if (
    value === 'core' ||
    value.includes('core') ||
    value.includes('วิชาแกน') ||
    value.includes('แกน')
  ) {
    return 'core';
  }
  if (
    value === 'major_required' ||
    value.includes('major required') ||
    value.includes('เอกบังคับ') ||
    value.includes('วิชาเอกบังคับ')
  ) {
    return 'major_required';
  }
  if (
    value === 'major_elective' ||
    value.includes('major elective') ||
    value.includes('เอกเลือก') ||
    value.includes('วิชาเอกเลือก')
  ) {
    return 'major_elective';
  }
  if (
    value === 'free_elective' ||
    value.includes('free elective') ||
    value.includes('เลือกเสรี') ||
    value.includes('วิชาเลือกเสรี')
  ) {
    return 'free_elective';
  }

  return null;
}

export function createEmptyCourseRow(): CurriculumCourse {
  return {
    id: crypto.randomUUID(),
    curriculumId: V1_CURRICULUM_ID,
    courseCode: '',
    courseTitle: '',
    credits: 3,
    category: 'core',
    subcategory: '',
    isZeroCreditRequirement: false,
    prerequisiteText: '',
    active: true,
  };
}

export function createEmptyDegreePlanRow(): DegreePlanMapping {
  return {
    id: crypto.randomUUID(),
    curriculumId: V1_CURRICULUM_ID,
    courseCode: '',
    courseTitle: '',
    isPlanningSlot: false,
    yearLevel: 1,
    semester: 1,
    cohort: '1/2',
    studyPlan: 'regular',
    mappingStatus: 'needs_review',
  };
}

export function validateCurriculumCourses(
  rows: CurriculumCourse[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (rows.length === 0) {
    issues.push({
      id: 'courses-empty',
      severity: 'error',
      message: 'ยังไม่มีรายการรายวิชาสำหรับนำเข้า กรุณาอัปโหลดไฟล์หรือเพิ่มรายการอย่างน้อย 1 รายวิชา',
    });
    return issues;
  }

  const seenCodes = new Map<string, number>();

  rows.forEach((row, index) => {
    const rowNum = index + 1;
    const normalizedCode = normalizeCourseCode(row.courseCode);
    const compareKey = courseCodeComparisonKey(row.courseCode);

    if (!normalizedCode) {
      issues.push({
        id: `course-code-missing-${row.id}`,
        rowId: row.id,
        rowNumber: rowNum,
        severity: 'error',
        field: 'courseCode',
        message: `แถวที่ ${rowNum}: ยังไม่ได้ระบุรหัสวิชา`,
      });
    } else {
      if (!isValidCourseCodeFormat(normalizedCode)) {
        issues.push({
          id: `course-code-format-${row.id}`,
          rowId: row.id,
          rowNumber: rowNum,
          severity: 'error',
          field: 'courseCode',
          message: `แถวที่ ${rowNum}: รูปแบบรหัสวิชา "${normalizedCode}" ไม่ถูกต้อง`,
        });
      }

      const firstSeenRow = seenCodes.get(compareKey);
      if (firstSeenRow !== undefined) {
        issues.push({
          id: `course-code-dup-${row.id}`,
          rowId: row.id,
          rowNumber: rowNum,
          severity: 'error',
          field: 'courseCode',
          message: `แถวที่ ${rowNum}: รหัสวิชา "${normalizedCode}" ซ้ำกับแถวที่ ${firstSeenRow}`,
        });
      } else {
        seenCodes.set(compareKey, rowNum);
      }
    }

    if (!row.courseTitle.trim()) {
      issues.push({
        id: `course-title-missing-${row.id}`,
        rowId: row.id,
        rowNumber: rowNum,
        severity: 'error',
        field: 'courseTitle',
        message: `แถวที่ ${rowNum}: ยังไม่ได้ระบุชื่อรายวิชา`,
      });
    }

    if (
      typeof row.credits !== 'number' ||
      Number.isNaN(row.credits) ||
      row.credits < 0 ||
      row.credits > 12
    ) {
      issues.push({
        id: `course-credits-invalid-${row.id}`,
        rowId: row.id,
        rowNumber: rowNum,
        severity: 'error',
        field: 'credits',
        message: `แถวที่ ${rowNum}: หน่วยกิตต้องเป็นตัวเลขตั้งแต่ 0 ถึง 12`,
      });
    } else if (row.credits === 0) {
      issues.push({
        id: `course-zero-credit-${row.id}`,
        rowId: row.id,
        rowNumber: rowNum,
        severity: 'warning',
        field: 'credits',
        message: `แถวที่ ${rowNum} (${normalizedCode || 'ไม่ระบุรหัส'}): เป็นรายวิชา 0 หน่วยกิต (ตรวจเกณฑ์ S/U)`,
      });
    }
  });

  // Category credit sum & completeness warnings (check against 2566 structure)
  const totalsByCategory = new Map<CourseCategory, { count: number; credits: number }>();
  for (const cat of COURSE_CATEGORIES) {
    totalsByCategory.set(cat.id, { count: 0, credits: 0 });
  }
  for (const row of rows) {
    const entry = totalsByCategory.get(row.category);
    if (entry) {
      entry.count += 1;
      if (!Number.isNaN(row.credits) && row.credits >= 0) {
        entry.credits += row.credits;
      }
    }
  }

  for (const cat of COURSE_CATEGORIES) {
    const stat = totalsByCategory.get(cat.id) ?? { count: 0, credits: 0 };
    if (stat.count === 0) {
      issues.push({
        id: `cat-missing-${cat.id}`,
        severity: 'warning',
        message: `${cat.labelTh}: ยังไม่พบรายวิชาในหมวดนี้ (เกณฑ์หลักสูตรระบุ ${cat.creditRuleText}) หากนำเข้าจาก PDF กรุณาตรวจสอบช่วงหน้าเริ่มต้น (ปกติหน้า 5–10)`,
      });
      continue;
    }

    if (
      cat.id === 'general_education' ||
      cat.id === 'core' ||
      cat.id === 'major_required'
    ) {
      if (stat.credits !== cat.requiredCredits) {
        issues.push({
          id: `cat-sum-mismatch-${cat.id}`,
          severity: 'warning',
          message: `${cat.labelTh}: ผลรวมหน่วยกิตที่นำเข้าคือ ${stat.credits} หน่วยกิต (เกณฑ์หลักสูตรระบุ ${cat.requiredCredits} หน่วยกิต)`,
        });
      }
    } else if (cat.id === 'major_elective' && stat.credits < cat.requiredCredits) {
      issues.push({
        id: `cat-elective-low-${cat.id}`,
        severity: 'warning',
        message: `${cat.labelTh}: ผลรวมหน่วยกิตรายวิชาเลือกที่นำเข้ามี ${stat.credits} หน่วยกิต ซึ่งน้อยกว่าเกณฑ์ขั้นต่ำ ${cat.requiredCredits} หน่วยกิต`,
      });
    }
  }

  return issues;
}

export function validateDegreePlanMappings(
  rows: DegreePlanMapping[],
  publishedCourses: CurriculumCourse[] = [],
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (rows.length === 0) {
    issues.push({
      id: 'degree-plan-empty',
      severity: 'error',
      message: 'ยังไม่มีรายการแผนการเรียน (Degree Plan) กรุณาอัปโหลดไฟล์หรือเพิ่มรายการอย่างน้อย 1 รายการ',
    });
    return issues;
  }

  const publishedCourseKeys = new Set(
    publishedCourses.map((c) => courseCodeComparisonKey(c.courseCode)),
  );
  const seenCourseRows = new Map<string, number>();
  let needsReviewCount = 0;

  rows.forEach((row, index) => {
    const rowNum = index + 1;
    const normalizedCode = normalizeCourseCode(row.courseCode);
    const compareKey = courseCodeComparisonKey(row.courseCode);

    if (!normalizedCode) {
      issues.push({
        id: `dp-code-missing-${row.id}`,
        rowId: row.id,
        rowNumber: rowNum,
        severity: 'error',
        field: 'courseCode',
        message: `แถวที่ ${rowNum}: ยังไม่ได้ระบุรหัสวิชาหรือชื่อช่องแผนการเรียน`,
      });
    } else if (!row.isPlanningSlot) {
      if (!isValidCourseCodeFormat(normalizedCode)) {
        issues.push({
          id: `dp-code-format-${row.id}`,
          rowId: row.id,
          rowNumber: rowNum,
          severity: 'error',
          field: 'courseCode',
          message: `แถวที่ ${rowNum}: รูปแบบรหัสวิชา "${normalizedCode}" ไม่ถูกต้อง (หากเป็นช่องวิชาเลือก ให้ทำเครื่องหมาย "ช่องวิชาเลือก")`,
        });
      }

      const firstSeen = seenCourseRows.get(compareKey);
      if (firstSeen !== undefined) {
        issues.push({
          id: `dp-code-dup-${row.id}`,
          rowId: row.id,
          rowNumber: rowNum,
          severity: 'error',
          field: 'courseCode',
          message: `แถวที่ ${rowNum}: รหัสวิชา "${normalizedCode}" ปรากฏซ้ำกับแถวที่ ${firstSeen} ใน Degree Plan`,
        });
      } else {
        seenCourseRows.set(compareKey, rowNum);
      }

      if (publishedCourseKeys.size > 0 && !publishedCourseKeys.has(compareKey)) {
        issues.push({
          id: `dp-code-unmatched-${row.id}`,
          rowId: row.id,
          rowNumber: rowNum,
          severity: 'warning',
          field: 'courseCode',
          message: `แถวที่ ${rowNum}: รหัสวิชา "${normalizedCode}" ยังไม่พบในรายวิชาตามหลักสูตรที่เผยแพร่`,
        });
      }
    }

    if (!Number.isInteger(row.yearLevel) || row.yearLevel < 1 || row.yearLevel > 4) {
      issues.push({
        id: `dp-year-invalid-${row.id}`,
        rowId: row.id,
        rowNumber: rowNum,
        severity: 'error',
        field: 'yearLevel',
        message: `แถวที่ ${rowNum}: ชั้นปีต้องเป็นตัวเลข 1 ถึง 4`,
      });
    }

    if (row.semester !== 1 && row.semester !== 2) {
      issues.push({
        id: `dp-semester-invalid-${row.id}`,
        rowId: row.id,
        rowNumber: rowNum,
        severity: 'error',
        field: 'semester',
        message: `แถวที่ ${rowNum}: ภาคการศึกษาต้องเป็น 1 หรือ 2`,
      });
    }

    if (row.mappingStatus === 'needs_review') {
      needsReviewCount += 1;
    }
  });

  if (needsReviewCount > 0) {
    issues.push({
      id: 'dp-needs-review-summary',
      severity: 'warning',
      message: `มีรายการสถานะ "รอตรวจสอบ" จำนวน ${needsReviewCount} รายการ กรุณาตรวจทานความตรงกับคอลัมน์รุ่น 1/2 แผนปกติก่อนเผยแพร่`,
    });
  }

  return issues;
}
