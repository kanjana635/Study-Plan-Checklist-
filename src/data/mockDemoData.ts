import type {
  CurriculumScope,
  DemoSummaryMetric,
  FutureImportSection,
  NavItem,
} from '../types/app';

export const APP_TITLE = 'ตรวจสอบการเรียนครบหลักสูตร';

export const DEMO_LABEL = 'ข้อมูลตัวอย่าง';

export const V1_CURRICULUM_SCOPE: CurriculumScope = {
  academicYear: 'ปีการศึกษา 2566',
  cohort: 'รุ่น 1/2',
  studyPlan: 'แผนปกติ',
  headerSubtitle: 'หลักสูตรปีการศึกษา 2566 | รุ่น 1/2 | แผนปกติ',
  scopeSummary: 'ปีการศึกษา 2566 / รุ่น 1/2 / แผนปกติ',
};

export const NAVIGATION_ITEMS: NavItem[] = [
  {
    id: 'overview',
    label: 'ภาพรวม',
    shortDescription: 'สรุปสถานะต้นแบบและขอบเขตของระบบ',
  },
  {
    id: 'curriculum',
    label: 'ข้อมูลหลักสูตร',
    shortDescription: 'โครงสร้างสำหรับนำเข้าหลักสูตรและ Degree Plan',
  },
  {
    id: 'student-check',
    label: 'ตรวจสอบผลการเรียน',
    shortDescription: 'กรอกหรือนำเข้าและตรวจสอบผลการเรียนนักศึกษา',
  },
];

/**
 * ข้อมูลสมมติสำหรับแสดงผลเฉพาะโมดูล 1 (UI Shell) เท่านั้น
 * ไม่ใช่ข้อมูลหลักสูตรจริงหรือผลการเรียนจริงของนักศึกษา
 */
export const MOCK_OVERVIEW_METRICS: DemoSummaryMetric[] = [
  {
    id: 'total-curriculum-courses',
    label: 'จำนวนรายวิชาในหลักสูตร',
    value: '40',
    unit: 'รายวิชา',
    helperText: 'ค่าสมมติเพื่อแสดงรูปแบบตัวเลขในหน้าสรุป',
    demoTag: DEMO_LABEL,
  },
  {
    id: 'remaining-courses',
    label: 'รายวิชาที่ยังไม่ผ่าน',
    value: '4',
    unit: 'รายวิชา',
    helperText: 'ค่าสมมติ ยังไม่ได้คำนวณจากผลการเรียนจริง',
    demoTag: DEMO_LABEL,
  },
  {
    id: 'elective-credits',
    label: 'หน่วยกิตวิชาเลือกที่สะสม',
    value: '9 / 18',
    unit: 'หน่วยกิต',
    helperText: 'ค่าสมมติ (วิชาเลือกเฉพาะด้านและวิชาเลือกเสรีรวมกัน)',
    demoTag: DEMO_LABEL,
  },
];

export const FUTURE_CURRICULUM_SECTIONS: FutureImportSection[] = [
  {
    id: 'curriculum-courses',
    title: 'นำเข้าข้อมูลรายวิชาตามหลักสูตร',
    description:
      'ส่วนงานสำหรับนำเข้ารายชื่อรายวิชา รหัสวิชา หน่วยกิต และหมวดวิชาตามข้อกำหนดของหลักสูตรปีการศึกษา 2566',
    expectedContentNote: 'รองรับการตรวจสอบรายการและแก้ไขก่อนบันทึกในโมดูลถัดไป',
    disabledButtonLabel: 'นำเข้าข้อมูลรายวิชา (ยังไม่เปิดใช้งาน)',
  },
  {
    id: 'degree-plan',
    title: 'นำเข้าข้อมูล Degree Plan',
    description:
      'ส่วนงานสำหรับนำเข้าแผนการเรียนรายภาคการศึกษา เฉพาะรุ่น 1/2 แผนปกติ เพื่อใช้อ้างอิงภาคการศึกษาที่ควรลงทะเบียน',
    expectedContentNote: 'รองรับการจับคู่ภาคการศึกษาและตรวจสอบความครบถ้วนในโมดูลถัดไป',
    disabledButtonLabel: 'นำเข้า Degree Plan (ยังไม่เปิดใช้งาน)',
  },
];
