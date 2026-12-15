import * as XLSX from 'xlsx';
import type { CompletionCheckResult } from '../types/completion';
import { CATEGORY_LABEL_MAP } from '../types/curriculum';
import type { StudentCourseRecord } from '../types/student';
import { formatThaiBuddhistDateTime } from './dateThai';
import { getGradeStatusLabelTh } from './studentValidation';

function getRemainingStatusLabelTh(status: string, grade?: string, credits?: number): string {
  switch (status) {
    case 'in_progress':
      return 'กำลังเรียนอยู่ (/)';
    case 'failed':
      return grade !== undefined && credits !== undefined
        ? getGradeStatusLabelTh(grade, credits)
        : 'ไม่ผ่าน';
    case 'withdrawn_incomplete':
      return grade !== undefined && credits !== undefined
        ? getGradeStatusLabelTh(grade, credits)
        : 'ถอน/รอผล';
    default:
      return 'ยังไม่พบผลการเรียน';
  }
}

export function exportCompletionAuditWorkbook(
  result: CompletionCheckResult,
  studentRecords: StudentCourseRecord[],
  sourceName: string,
): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Executive Summary & 132-credit Breakdown
  const summaryRows: Array<Array<string | number>> = [
    ['รายงานตรวจสอบการเรียนครบหลักสูตร (Course Completion Checker)'],
    ['หลักสูตรอ้างอิง', 'ปีการศึกษา 2566 · รุ่น 1/2 · แผนปกติ (132 หน่วยกิต)'],
    ['แหล่งข้อมูลผลการเรียน', sourceName],
    ['วันที่ตรวจสอบ', formatThaiBuddhistDateTime(result.checkedAt)],
    ['สรุปผลการตรวจสอบ', result.overallStatusLabel],
    ['หมายเหตุ', result.overallStatusNote],
    ['หน่วยกิตสะสมตามโครงสร้าง 132', `${result.effectiveEarnedCredits} / ${result.totalRequiredCredits} (${result.progressPercentage}%)`],
    ['หน่วยกิตที่สอบผ่านรวมทั้งหมด', result.rawPassedCredits],
    ['หน่วยกิตที่กำลังเรียนอยู่ (/)', result.inProgressCreditsTotal],
    [],
    ['หมวดวิชา', 'เกณฑ์หลักสูตร (นก.)', 'สอบผ่านแล้ว (นก.)', 'กำลังเรียน (นก.)', 'สถานะ'],
    ...result.requiredCategories.map((cat) => [
      cat.labelTh,
      cat.requiredCredits,
      cat.earnedCredits,
      cat.inProgressCredits,
      cat.isComplete ? 'ครบตามเกณฑ์' : `เหลืออีก ${cat.remainingItems.length} วิชา`,
    ]),
    [
      result.majorElective.labelTh,
      `>= ${result.majorElective.requiredCredits}`,
      result.majorElective.earnedCredits,
      result.majorElective.inProgressCredits,
      result.majorElective.isComplete
        ? 'ครบตามเกณฑ์'
        : `ขาดอีก ${result.majorElective.remainingCredits} หน่วยกิต`,
    ],
    [
      result.freeElective.labelTh,
      `>= ${result.freeElective.requiredCredits}`,
      result.freeElective.earnedCredits,
      result.freeElective.inProgressCredits,
      result.freeElective.isComplete
        ? 'ครบตามเกณฑ์'
        : `ขาดอีก ${result.freeElective.remainingCredits} หน่วยกิต`,
    ],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 36 },
    { wch: 24 },
    { wch: 18 },
    { wch: 18 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'สรุปครบหลักสูตร');

  // Sheet 2: Remaining Required Courses + Degree Plan Semester Mapping
  const remainingHeader = [
    'รหัสวิชา',
    'ชื่อรายวิชา',
    'หน่วยกิต',
    'หมวดวิชา',
    'สถานะปัจจุบัน',
    'ภาคการศึกษาใน Degree Plan (รุ่น 1/2 แผนปกติ)',
    'วิชาบังคับก่อน (อ้างอิง)',
  ];
  const remainingData = result.degreePlanAudit.allRemainingWithDegreePlan.map((item) => [
    item.course.courseCode,
    item.course.courseTitle,
    item.course.credits,
    CATEGORY_LABEL_MAP[item.course.category],
    getRemainingStatusLabelTh(
      item.status,
      item.studentRecord?.grade,
      item.course.credits,
    ),
    item.termLabelTh,
    item.course.prerequisiteText || '-',
  ]);
  const wsRemaining = XLSX.utils.aoa_to_sheet([
    remainingHeader,
    ...(remainingData.length > 0
      ? remainingData
      : [['ไม่มีรายวิชาบังคับค้าง', '', '', '', '', '', '']]),
  ]);
  wsRemaining['!cols'] = [
    { wch: 14 },
    { wch: 44 },
    { wch: 10 },
    { wch: 24 },
    { wch: 22 },
    { wch: 34 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRemaining, 'วิชาที่ยังไม่ผ่าน_DegreePlan');

  // Sheet 3: Full Student Records + Outside-Curriculum Flag
  const recordsHeader = [
    'รหัสวิชา',
    'ชื่อรายวิชา',
    'หน่วยกิต',
    'เกรด',
    'สถานะผลการเรียน',
    'หมวดวิชาในหลักสูตร 2566',
  ];
  const recordsData = studentRecords.map((rec) => [
    rec.courseCode,
    rec.courseTitle,
    rec.credits,
    rec.grade,
    getGradeStatusLabelTh(rec.grade, rec.credits),
    rec.matchStatus === 'in_curriculum' && rec.matchedCategory
      ? CATEGORY_LABEL_MAP[rec.matchedCategory]
      : 'รายวิชาที่สอบผ่าน แต่ไม่พบในหลักสูตรที่เลือก (เลือกเสรีนอกหลักสูตร)',
  ]);
  const wsRecords = XLSX.utils.aoa_to_sheet([recordsHeader, ...recordsData]);
  wsRecords['!cols'] = [
    { wch: 14 },
    { wch: 44 },
    { wch: 10 },
    { wch: 10 },
    { wch: 22 },
    { wch: 42 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRecords, 'รายการผลการเรียนทั้งหมด');

  const dateSlug = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `completion-audit-2566-${dateSlug}.xlsx`);
}
