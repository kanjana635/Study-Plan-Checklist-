import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { useFirebaseAuth } from '../../contexts/FirebaseContext';
import {
  DEMO_LABEL,
  MOCK_OVERVIEW_METRICS,
  V1_CURRICULUM_SCOPE,
} from '../../data/mockDemoData';
import type { PageId } from '../../types/app';
import type { PublishedCurriculumBundle } from '../../types/curriculum';
import type { StudentResultSession } from '../../types/student';
import { evaluateCourseCompletion } from '../../utils/completionEngine';
import { formatThaiBuddhistDateTime } from '../../utils/dateThai';
import { DemoNoticeBanner } from '../DemoNoticeBanner';

interface OverviewPageProps {
  onNavigate: (pageId: PageId) => void;
  bundle: PublishedCurriculumBundle;
  studentSession: StudentResultSession | null;
  isCloudSynced: boolean;
}

export function OverviewPage({
  onNavigate,
  bundle,
  studentSession,
  isCloudSynced,
}: OverviewPageProps) {
  const { user, isAdmin } = useFirebaseAuth();
  const totalPublishedCredits = bundle.courses.reduce(
    (sum, course) => sum + (Number.isFinite(course.credits) ? course.credits : 0),
    0,
  );

  const completionResult = useMemo(() => {
    if (!studentSession) return null;
    return evaluateCourseCompletion(
      bundle.courses,
      studentSession.records,
      bundle.degreePlan,
    );
  }, [bundle.courses, bundle.degreePlan, studentSession]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <p className="text-xs font-medium text-blue-900">
          {V1_CURRICULUM_SCOPE.scopeSummary}
        </p>
        <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 mt-1 text-balance">
          ภาพรวมระบบตรวจสอบการเรียนครบหลักสูตร
        </h2>
        <p className="text-sm sm:text-base text-slate-600 mt-2 leading-relaxed max-w-3xl">
          ระบบตรวจสอบการเรียนครบหลักสูตรสำหรับ {V1_CURRICULUM_SCOPE.academicYear} (
          {V1_CURRICULUM_SCOPE.cohort} · {V1_CURRICULUM_SCOPE.studyPlan})
          เชื่อมต่อระบบยืนยันตัวตน Google Sign-In ฐานข้อมูลกลาง Cloud Firestore และกฎความปลอดภัยตามบทบาท (โมดูล 6) เรียบร้อยแล้ว
        </p>
      </div>

      {!completionResult && (
        <DemoNoticeBanner
          title="ตัวเลขผลการเรียนด้านล่างเป็นข้อมูลตัวอย่าง (ยังไม่ได้ยืนยันผลการเรียนนักศึกษา)"
          description="กรุณาไปที่เมนู 'ตรวจสอบผลการเรียน' เพื่อกรอกเกรดหรือนำเข้าไฟล์ผลการเรียน จากนั้นหน้าภาพรวมจะคำนวณจากข้อมูลจริงของคุณทันที"
        />
      )}

      {/* Real status of published dataset (Firestore or local cache) */}
      <section
        aria-labelledby="published-dataset-status-heading"
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            id="published-dataset-status-heading"
            className="text-base font-semibold text-slate-900"
          >
            สถานะชุดข้อมูลหลักสูตร (
            {isCloudSynced
              ? 'ซิงค์จาก Cloud Firestore แล้ว'
              : user
                ? 'กำลังเชื่อมต่อ Cloud Firestore'
                : 'โหมดยังไม่เข้าสู่ระบบ / แคชในเบราว์เซอร์'}
            )
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('curriculum')}
            className="text-xs font-semibold text-blue-900 hover:underline whitespace-nowrap"
          >
            จัดการข้อมูลหลักสูตร →
          </button>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
          <div>
            <dt className="text-xs text-slate-500">รายวิชาที่เผยแพร่แล้ว</dt>
            <dd className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
              {bundle.courses.length} รายวิชา{' '}
              <span className="text-xs font-normal text-slate-500">
                ({totalPublishedCredits} หน่วยกิต)
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">รายการ Degree Plan</dt>
            <dd className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
              {bundle.degreePlan.length} รายการ
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">อัปเดตล่าสุด</dt>
            <dd className="text-sm font-medium text-slate-800 mt-1">
              {formatThaiBuddhistDateTime(
                bundle.degreePlanPublishedAt || bundle.coursesPublishedAt,
              )}
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="overview-summary-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3
            id="overview-summary-heading"
            className="text-base font-semibold text-slate-900"
          >
            ตัวชี้วัดสรุปผลเบื้องต้น (ส่วนผลการเรียน)
          </h3>
          {completionResult ? (
            <span className="text-xs font-medium text-emerald-800">
              ผลคำนวณจริง ({completionResult.overallStatusLabel})
            </span>
          ) : (
            <span className="text-xs font-medium text-amber-800">
              แสดงผลด้วย{DEMO_LABEL}
            </span>
          )}
        </div>

        {completionResult ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <span className="text-sm font-medium text-slate-700">
                  หน่วยกิตตามโครงสร้างหลักสูตร
                </span>
                <p className="text-2xl sm:text-3xl font-semibold text-blue-950 tabular-nums pt-1">
                  {completionResult.effectiveEarnedCredits} / 132{' '}
                  <span className="text-sm font-normal text-slate-600">
                    หน่วยกิต ({completionResult.progressPercentage}%)
                  </span>
                </p>
              </div>
              <p className="text-xs text-slate-500 border-t border-slate-100 pt-3">
                สอบผ่านรวมทั้งหมด {completionResult.rawPassedCredits} หน่วยกิต · กำลังเรียน (/){' '}
                {completionResult.inProgressCreditsTotal} หน่วยกิต
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <span className="text-sm font-medium text-slate-700">
                  รายวิชาบังคับที่ยังไม่ผ่าน
                </span>
                <p className="text-2xl sm:text-3xl font-semibold text-blue-950 tabular-nums pt-1">
                  {completionResult.allRemainingRequiredCourses.length}{' '}
                  <span className="text-sm font-normal text-slate-600">
                    รายวิชา
                  </span>
                </p>
              </div>
              <p className="text-xs text-slate-500 border-t border-slate-100 pt-3">
                ผ่านวิชาบังคับแล้ว {completionResult.allPassedRequiredCourses.length} รายวิชา
                {completionResult.degreePlanAudit.hasPublishedDegreePlan
                  ? ` · จับคู่ภาคการศึกษา Degree Plan แล้ว ${completionResult.degreePlanAudit.remainingRequiredMapped.length} วิชา`
                  : ' · ยังไม่พบ Degree Plan สำหรับจับคู่ภาคการศึกษา'}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <span className="text-sm font-medium text-slate-700">
                  หน่วยกิตวิชาเลือกที่สะสม
                </span>
                <p className="text-2xl sm:text-3xl font-semibold text-blue-950 tabular-nums pt-1">
                  {completionResult.majorElective.earnedCredits}/12{' '}
                  <span className="text-sm font-normal text-slate-600">
                    เอกเลือก ·{' '}
                  </span>
                  {completionResult.freeElective.earnedCredits}/6{' '}
                  <span className="text-sm font-normal text-slate-600">
                    เลือกเสรี
                  </span>
                </p>
              </div>
              <p className="text-xs text-slate-500 border-t border-slate-100 pt-3">
                วิชานอกหลักสูตรที่ผ่าน: {completionResult.outsideCurriculumPassedCourses.length}{' '}
                รายวิชา (นับเป็นเลือกเสรี)
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {MOCK_OVERVIEW_METRICS.map((metric) => (
              <div
                key={metric.id}
                className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-700">
                      {metric.label}
                    </span>
                    <span className="text-xs font-medium text-amber-800 shrink-0">
                      {metric.demoTag}
                    </span>
                  </div>
                  <p className="text-2xl sm:text-3xl font-semibold text-blue-950 tabular-nums pt-1">
                    {metric.value}{' '}
                    <span className="text-sm font-normal text-slate-600">
                      {metric.unit}
                    </span>
                  </p>
                </div>
                <p className="text-xs text-slate-500 border-t border-slate-100 pt-3">
                  {metric.helperText}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section
        aria-labelledby="overview-next-steps-heading"
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
      >
        <h3
          id="overview-next-steps-heading"
          className="text-base font-semibold text-slate-900"
        >
          ทางลัดไปยังส่วนงานหลัก
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col justify-between gap-3 pt-2 sm:pt-0 sm:pr-4 border-t sm:border-t-0 sm:border-r border-slate-100">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                ข้อมูลหลักสูตร ({user && isAdmin ? 'สิทธิ์ผู้ดูแล: แก้ไขและเผยแพร่ได้' : 'สิทธิ์อ่านอย่างเดียว'})
              </p>
              <p className="text-sm text-slate-600 leading-relaxed">
                นำเข้า ตรวจสอบ แก้ไข และเผยแพร่รายวิชาตามหลักสูตรและ Degree Plan รุ่น 1/2 แผนปกติขึ้น Cloud Firestore
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('curriculum')}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-sm font-medium text-blue-950 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
              >
                <span>ไปที่หน้าข้อมูลหลักสูตร</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3 pt-3 sm:pt-0 sm:pl-2 border-t sm:border-t-0 border-slate-100">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                ตรวจสอบผลการเรียนและแผน Degree Plan (โมดูล 3–6)
              </p>
              <p className="text-sm text-slate-600 leading-relaxed">
                {studentSession
                  ? `ยืนยันผลการเรียนในหน่วยความจำแล้ว ${studentSession.records.length} รายวิชา (พร้อมแสดงผลครบหลักสูตรและแผน Degree Plan)`
                  : 'กรอกเกรดตามหลักสูตร 2566 หรือนำเข้าไฟล์ PDF / Excel / CSV เพื่อตรวจสอบความถูกต้องของผลการเรียน'}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('student-check')}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-sm font-medium text-blue-950 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
              >
                <span>ไปที่หน้าตรวจสอบผลการเรียน</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
