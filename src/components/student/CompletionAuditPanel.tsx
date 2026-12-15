import { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  XCircle,
} from 'lucide-react';
import { CATEGORY_LABEL_MAP } from '../../types/curriculum';
import type {
  CompletionCheckResult,
  DegreePlanMappedCourseItem,
  RequiredCourseAuditStatus,
} from '../../types/completion';
import { getGradeStatusLabelTh } from '../../utils/studentValidation';
import { DegreePlanRoadmapPanel } from './DegreePlanRoadmapPanel';

interface CompletionAuditPanelProps {
  result: CompletionCheckResult;
  onNavigateToCurriculum?: () => void;
}

type RemainingFilter = 'all' | 'not_taken' | 'in_progress' | 'failed_withdrawn';

function renderRequiredStatus(
  status: RequiredCourseAuditStatus,
  grade?: string,
  credits?: number,
) {
  switch (status) {
    case 'in_progress':
      return (
        <span className="inline-flex items-center gap-1.5 text-blue-900 font-medium">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>กำลังเรียนอยู่ (/)</span>
        </span>
      );
    case 'failed':
      return (
        <span className="inline-flex items-center gap-1.5 text-red-700 font-medium">
          <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {grade !== undefined && credits !== undefined
              ? getGradeStatusLabelTh(grade, credits)
              : 'ไม่ผ่าน'}
          </span>
        </span>
      );
    case 'withdrawn_incomplete':
      return (
        <span className="inline-flex items-center gap-1.5 text-amber-800 font-medium">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {grade !== undefined && credits !== undefined
              ? getGradeStatusLabelTh(grade, credits)
              : 'ถอน/รอผล'}
          </span>
        </span>
      );
    case 'not_taken':
      return <span className="text-slate-600">ยังไม่พบผลการเรียน</span>;
    case 'passed':
      return (
        <span className="inline-flex items-center gap-1.5 text-emerald-800 font-medium">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>ผ่านแล้ว</span>
        </span>
      );
  }
}

export function CompletionAuditPanel({
  result,
  onNavigateToCurriculum,
}: CompletionAuditPanelProps) {
  const [remainingFilter, setRemainingFilter] = useState<RemainingFilter>('all');

  const totalRequiredCourseCount = useMemo(
    () =>
      result.requiredCategories.reduce(
        (sum, c) => sum + c.totalRequiredCourses,
        0,
      ),
    [result.requiredCategories],
  );

  const filteredRemainingCourses = useMemo<DegreePlanMappedCourseItem[]>(() => {
    return result.degreePlanAudit.allRemainingWithDegreePlan.filter((item) => {
      if (remainingFilter === 'not_taken') return item.status === 'not_taken';
      if (remainingFilter === 'in_progress') {
        return item.status === 'in_progress';
      }
      if (remainingFilter === 'failed_withdrawn') {
        return (
          item.status === 'failed' || item.status === 'withdrawn_incomplete'
        );
      }
      return true;
    });
  }, [result.degreePlanAudit.allRemainingWithDegreePlan, remainingFilter]);

  const missingElectiveCredits =
    result.majorElective.remainingCredits + result.freeElective.remainingCredits;

  const allRequiredCategoriesLoaded = useMemo(
    () =>
      result.requiredCategories.every((c) => c.totalRequiredCourses > 0),
    [result.requiredCategories],
  );

  if (!result.hasPublishedCurriculum) {
    return (
      <section
        aria-labelledby="completion-no-curriculum-heading"
        className="bg-amber-50 border border-amber-200 rounded-lg p-6 space-y-3"
      >
        <div className="flex items-start gap-3">
          <AlertCircle
            className="w-6 h-6 text-amber-800 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="space-y-1.5">
            <h3
              id="completion-no-curriculum-heading"
              className="text-base sm:text-lg font-semibold text-amber-950"
            >
              {result.overallStatusLabel}
            </h3>
            <p className="text-xs sm:text-sm text-amber-900 leading-relaxed max-w-3xl">
              {result.overallStatusNote}
            </p>
            {onNavigateToCurriculum && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onNavigateToCurriculum}
                  className="inline-flex items-center gap-2 px-4 py-2 min-h-[38px] rounded-md text-xs font-semibold bg-blue-950 text-white hover:bg-blue-900 whitespace-nowrap"
                >
                  ไปนำเข้าและเผยแพร่ข้อมูลหลักสูตร 2566
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {result.hasDataQualityIssues && result.dataQualityMessages.length > 0 && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-lg p-5 space-y-2.5 text-red-950"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle
                className="w-5 h-5 text-red-700 shrink-0"
                aria-hidden="true"
              />
              <p className="text-sm font-semibold">
                พบข้อควรตรวจสอบของข้อมูลหลักสูตรหรือผลการเรียน (
                {result.dataQualityMessages.length} รายการ)
              </p>
            </div>
            {result.missingCurriculumCategories.length > 0 &&
              onNavigateToCurriculum && (
                <button
                  type="button"
                  onClick={onNavigateToCurriculum}
                  className="inline-flex items-center justify-center px-3 py-1.5 min-h-[34px] rounded-md text-xs font-semibold bg-blue-950 text-white hover:bg-blue-900 whitespace-nowrap self-start sm:self-auto"
                >
                  ไปแก้ไข/เผยแพร่ข้อมูลหลักสูตร 2566
                </button>
              )}
          </div>
          <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-red-900">
            {result.dataQualityMessages.map((msg, idx) => (
              <li key={idx}>{msg}</li>
            ))}
          </ul>
        </div>
      )}
      {/* Overall Completion Verdict */}
      <section
        aria-labelledby="completion-verdict-heading"
        className={`border rounded-lg p-6 space-y-4 ${
          result.overallComplete
            ? 'bg-emerald-50/70 border-emerald-200'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            {result.overallComplete ? (
              <CheckCircle2
                className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            ) : (
              <BookOpenCheck
                className="w-6 h-6 text-blue-950 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            )}
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-600">
                ผลการตรวจสอบครบหลักสูตรและแผนการศึกษา (โมดูล 4–5 · หลักสูตร 2566 จำนวน 132 หน่วยกิต)
              </p>
              <h3
                id="completion-verdict-heading"
                className={`text-lg sm:text-xl font-semibold text-balance ${
                  result.overallComplete ? 'text-emerald-950' : 'text-slate-900'
                }`}
              >
                {result.overallStatusLabel}
              </h3>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed max-w-3xl">
                {result.overallStatusNote}
              </p>
            </div>
          </div>

          {!result.overallComplete && result.hasPublishedCurriculum && (
            <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5 shrink-0 space-y-0.5">
              <p className="font-semibold text-slate-900">สิ่งที่ยังต้องผ่านเพิ่มเติม</p>
              <p className="tabular-nums">
                วิชาบังคับคงเหลือ: {result.allRemainingRequiredCourses.length} วิชา
              </p>
              <p className="tabular-nums">
                หน่วยกิตวิชาเลือกที่ขาด: {missingElectiveCredits} หน่วยกิต
              </p>
            </div>
          )}
        </div>

        {/* 4-column Credit & Progress Summary */}
        <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-200/80">
          <div>
            <dt className="text-xs text-slate-600">หน่วยกิตตามโครงสร้าง 132</dt>
            <dd className="text-xl sm:text-2xl font-semibold text-slate-900 tabular-nums mt-0.5">
              {result.effectiveEarnedCredits}{' '}
              <span className="text-xs font-normal text-slate-500">
                / {result.totalRequiredCredits} ({result.progressPercentage}%)
              </span>
            </dd>
            <dd className="text-xs text-slate-500 mt-0.5 tabular-nums">
              สอบผ่านรวมทั้งหมด {result.rawPassedCredits} หน่วยกิต
            </dd>
          </div>

          <div>
            <dt className="text-xs text-slate-600">รายวิชาบังคับที่ผ่านแล้ว</dt>
            <dd className="text-xl sm:text-2xl font-semibold text-emerald-800 tabular-nums mt-0.5">
              {result.allPassedRequiredCourses.length}{' '}
              <span className="text-xs font-normal text-slate-500">
                / {totalRequiredCourseCount} วิชา
              </span>
            </dd>
          </div>

          <div>
            <dt className="text-xs text-slate-600">รายวิชาบังคับที่ยังไม่ผ่าน</dt>
            <dd className="text-xl sm:text-2xl font-semibold text-slate-900 tabular-nums mt-0.5">
              {result.allRemainingRequiredCourses.length}{' '}
              <span className="text-xs font-normal text-slate-500">วิชา</span>
            </dd>
          </div>

          <div>
            <dt className="text-xs text-slate-600">กำลังเรียนอยู่เทอมนี้ (/)</dt>
            <dd className="text-xl sm:text-2xl font-semibold text-blue-900 tabular-nums mt-0.5">
              {result.inProgressCreditsTotal}{' '}
              <span className="text-xs font-normal text-slate-500">หน่วยกิต</span>
            </dd>
            <dd className="text-xs text-slate-500 mt-0.5">
              ยังไม่นับรวมในหน่วยกิตที่สอบผ่าน
            </dd>
          </div>
        </dl>
      </section>

      {/* 5-Category Audit Table */}
      <section
        aria-labelledby="category-audit-heading"
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
      >
        <div className="space-y-1">
          <h3
            id="category-audit-heading"
            className="text-base font-semibold text-slate-900"
          >
            สรุปผลการตรวจสอบแยกตามหมวดวิชา (เกณฑ์ 132 หน่วยกิต)
          </h3>
          <p className="text-xs text-slate-600">
            หมวดวิชาบังคับตรวจครบทั้งรายวิชาที่มีหน่วยกิต (D ขึ้นไป) และรายวิชา 0 หน่วยกิต (เกรด S)
          </p>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-md">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 font-semibold">หมวดวิชา</th>
                <th className="py-2.5 px-3 font-semibold text-right">เกณฑ์หลักสูตร</th>
                <th className="py-2.5 px-3 font-semibold text-right">สอบผ่านแล้ว</th>
                <th className="py-2.5 px-3 font-semibold text-right">กำลังเรียน (/)</th>
                <th className="py-2.5 px-3 font-semibold">รายละเอียดรายวิชา / เงื่อนไข</th>
                <th className="py-2.5 px-3 font-semibold">สถานะ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {result.requiredCategories.map((cat) => (
                <tr key={cat.category} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                    {cat.labelTh}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-slate-700 whitespace-nowrap">
                    {cat.requiredCredits} หน่วยกิต
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                    {cat.earnedCredits} หน่วยกิต
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-blue-900 whitespace-nowrap">
                    {cat.inProgressCredits > 0 ? `${cat.inProgressCredits} หน่วยกิต` : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">
                    <span>
                      ผ่าน {cat.passedCoursesCount}/{cat.totalRequiredCourses} รายวิชา
                    </span>
                    {cat.zeroCreditTotalCount > 0 && (
                      <span className="text-slate-500">
                        {' '}
                        · วิชา 0 หน่วยกิต (S) ผ่าน {cat.zeroCreditPassedCount}/
                        {cat.zeroCreditTotalCount}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {cat.totalRequiredCourses === 0 ? (
                      <span className="inline-flex items-center gap-1.5 text-red-700 font-medium">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>ไม่พบรายวิชาหมวดนี้ในหลักสูตร</span>
                      </span>
                    ) : cat.isComplete ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-800 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>ครบตามเกณฑ์</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-amber-800 font-medium">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>เหลืออีก {cat.remainingItems.length} วิชา</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}

              {/* Major Electives */}
              <tr className="hover:bg-slate-50">
                <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                  {result.majorElective.labelTh}
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums text-slate-700 whitespace-nowrap">
                  &ge; {result.majorElective.requiredCredits} หน่วยกิต
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                  {result.majorElective.earnedCredits} หน่วยกิต
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums text-blue-900 whitespace-nowrap">
                  {result.majorElective.inProgressCredits > 0
                    ? `${result.majorElective.inProgressCredits} หน่วยกิต`
                    : '—'}
                </td>
                <td className="py-2.5 px-3 text-slate-600">
                  เลือกจากกลุ่มเอกเลือก (ผ่าน {result.majorElective.passedItems.length} วิชา
                  {result.majorElective.remainingCredits > 0
                    ? ` · ขาดอีก ${result.majorElective.remainingCredits} หน่วยกิต`
                    : ''}
                  )
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  {result.majorElective.isComplete ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-800 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>ครบตามเกณฑ์</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-amber-800 font-medium">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>ขาด {result.majorElective.remainingCredits} หน่วยกิต</span>
                    </span>
                  )}
                </td>
              </tr>

              {/* Free Electives */}
              <tr className="hover:bg-slate-50">
                <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                  {result.freeElective.labelTh}
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums text-slate-700 whitespace-nowrap">
                  &ge; {result.freeElective.requiredCredits} หน่วยกิต
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                  {result.freeElective.earnedCredits} หน่วยกิต
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums text-blue-900 whitespace-nowrap">
                  {result.freeElective.inProgressCredits > 0
                    ? `${result.freeElective.inProgressCredits} หน่วยกิต`
                    : '—'}
                </td>
                <td className="py-2.5 px-3 text-slate-600">
                  ในหลักสูตร {result.freeElective.curriculumListEarnedCredits} นก. +
                  นอกหลักสูตรที่ผ่าน {result.freeElective.outsideCurriculumEarnedCredits} นก.
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  {result.freeElective.isComplete ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-800 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>ครบตามเกณฑ์</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-amber-800 font-medium">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>ขาด {result.freeElective.remainingCredits} หน่วยกิต</span>
                    </span>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Remaining Required Courses List */}
      <section
        aria-labelledby="remaining-required-heading"
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <h3
              id="remaining-required-heading"
              className="text-base font-semibold text-slate-900"
            >
              รายวิชาบังคับที่ยังไม่ผ่าน ({result.allRemainingRequiredCourses.length} รายวิชา)
            </h3>
            <p className="text-xs text-slate-600">
              ครอบคลุมหมวดวิชาศึกษาทั่วไป วิชาแกน และวิชาเอกบังคับ พร้อมแสดงภาคการศึกษาตามแผน Degree Plan (รุ่น 1/2 แผนปกติ)
            </p>
          </div>

          {result.allRemainingRequiredCourses.length > 0 && (
            <div
              className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md self-start"
              role="group"
              aria-label="กรองสถานะรายวิชาที่เหลือ"
            >
              {(
                [
                  { id: 'all', label: 'ทั้งหมด' },
                  { id: 'not_taken', label: 'ยังไม่ลงเรียน' },
                  { id: 'in_progress', label: 'กำลังเรียน (/)' },
                  { id: 'failed_withdrawn', label: 'ไม่ผ่าน/ถอน' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRemainingFilter(tab.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    remainingFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {result.allRemainingRequiredCourses.length === 0 ? (
          allRequiredCategoriesLoaded && totalRequiredCourseCount > 0 ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-md px-4 py-3 text-xs sm:text-sm text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>
                สอบผ่านรายวิชาบังคับในหมวดศึกษาทั่วไป วิชาแกน และวิชาเอกบังคับครบทุกรายวิชาแล้ว
              </span>
            </div>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-md px-4 py-3 text-xs sm:text-sm text-amber-900 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
              <span>
                ยังไม่สามารถยืนยันความครบถ้วนของรายวิชาบังคับได้ เนื่องจากข้อมูลหลักสูตรที่เผยแพร่ยังขาดบางหมวดวิชา
              </span>
            </div>
          )
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-md max-h-96">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">รหัสวิชา</th>
                  <th className="py-2.5 px-3 font-semibold min-w-[200px]">ชื่อรายวิชา</th>
                  <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                    หน่วยกิต
                  </th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">หมวดวิชา</th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    สถานะปัจจุบัน
                  </th>
                  <th className="py-2.5 px-3 font-semibold min-w-[190px] whitespace-nowrap">
                    ภาคการศึกษาใน Degree Plan
                  </th>
                  <th className="py-2.5 px-3 font-semibold min-w-[130px]">
                    วิชาบังคับก่อน (อ้างอิง)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRemainingCourses.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-500">
                      ไม่พบรายวิชาที่ตรงกับตัวกรองนี้
                    </td>
                  </tr>
                ) : (
                  filteredRemainingCourses.map((item) => (
                    <tr key={item.course.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                        {item.course.courseCode}
                      </td>
                      <td className="py-2 px-3 text-slate-700">
                        {item.course.courseTitle}
                        {item.course.credits === 0 && (
                          <span className="text-slate-500"> (ตรวจเกณฑ์ S/U)</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-slate-900">
                        {item.course.credits}
                      </td>
                      <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                        {CATEGORY_LABEL_MAP[item.course.category]}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {renderRequiredStatus(
                          item.status,
                          item.studentRecord?.grade,
                          item.course.credits,
                        )}
                      </td>
                      <td
                        className={`py-2 px-3 tabular-nums whitespace-nowrap ${
                          item.isMapped
                            ? 'text-slate-900 font-medium'
                            : 'text-amber-800 font-medium'
                        }`}
                      >
                        {item.termLabelTh}
                      </td>
                      <td className="py-2 px-3 text-slate-500">
                        {item.course.prerequisiteText || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Module 5: Degree Plan Semester Roadmap & Elective Slots */}
      <DegreePlanRoadmapPanel
        result={result}
        onNavigateToCurriculum={onNavigateToCurriculum}
      />

      {/* Elective Breakdown + Outside-Curriculum Passed Courses (FR-07 & FR-09) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section
          aria-labelledby="electives-detail-heading"
          className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
        >
          <div className="space-y-1">
            <h3
              id="electives-detail-heading"
              className="text-base font-semibold text-slate-900"
            >
              รายละเอียดหมวดวิชาเลือกที่สอบผ่านแล้ว
            </h3>
            <p className="text-xs text-slate-600">
              แสดงรายวิชาที่นับหน่วยกิตเข้าเกณฑ์วิชาเอกเลือก (&ge;12 นก.) และวิชาเลือกเสรี (&ge;6 นก.)
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <p className="text-xs font-semibold text-slate-800 mb-1.5">
                วิชาเอกเลือกที่ผ่านแล้ว ({result.majorElective.earnedCredits} /{' '}
                {result.majorElective.requiredCredits} หน่วยกิต)
              </p>
              {result.majorElective.passedItems.length === 0 ? (
                <p className="text-xs text-slate-500">
                  ยังไม่มีวิชาเอกเลือกที่สอบผ่าน
                  {result.majorElective.inProgressItems.length > 0 &&
                    ` (กำลังเรียนอยู่ ${result.majorElective.inProgressItems.length} วิชา)`}
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-md text-xs">
                  {result.majorElective.passedItems.map((item) => (
                    <li
                      key={item.record.id}
                      className="px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span className="text-slate-800">
                        <strong className="text-slate-900">
                          {item.record.courseCode}
                        </strong>{' '}
                        {item.record.courseTitle}
                      </span>
                      <span className="tabular-nums text-emerald-800 font-medium whitespace-nowrap">
                        {item.record.credits} นก. ({item.record.grade})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-800 mb-1.5">
                วิชาเลือกเสรีที่ผ่านแล้ว ({result.freeElective.earnedCredits} /{' '}
                {result.freeElective.requiredCredits} หน่วยกิต)
              </p>
              {result.freeElective.passedItems.length === 0 ? (
                <p className="text-xs text-slate-500">
                  ยังไม่มีวิชาเลือกเสรีที่สอบผ่าน
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-md text-xs">
                  {result.freeElective.passedItems.map((item) => (
                    <li
                      key={item.record.id}
                      className="px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span className="text-slate-800">
                        <strong className="text-slate-900">
                          {item.record.courseCode}
                        </strong>{' '}
                        {item.record.courseTitle}
                        <span className="text-slate-500">
                          {item.sourceOrigin === 'outside_curriculum'
                            ? ' · นอกหลักสูตร'
                            : ' · ในตารางหลักสูตร'}
                        </span>
                      </span>
                      <span className="tabular-nums text-emerald-800 font-medium whitespace-nowrap">
                        {item.record.credits} นก. ({item.record.grade})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        {/* Outside-curriculum passed courses (FR-09) */}
        <section
          aria-labelledby="outside-curriculum-heading"
          className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
        >
          <div className="space-y-1">
            <h3
              id="outside-curriculum-heading"
              className="text-base font-semibold text-slate-900"
            >
              รายวิชาที่สอบผ่าน แต่ไม่พบในหลักสูตรที่เลือก (
              {result.outsideCurriculumPassedCourses.length} รายวิชา)
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              รายวิชาที่ไม่พบในตารางหลักสูตร 2566 โดยระบบนำรายวิชาที่สอบผ่านเหล่านี้มานับรวมเป็น
              &ldquo;วิชาเลือกเสรีนอกหลักสูตร&rdquo; และควรตรวจทานความสอดคล้องกับหลักเกณฑ์มหาวิทยาลัยอีกครั้ง
            </p>
          </div>

          {result.outsideCurriculumPassedCourses.length === 0 ? (
            <div className="bg-slate-50 border border-slate-200 rounded-md px-4 py-5 text-center text-xs text-slate-500">
              ไม่มีรายวิชาที่สอบผ่านนอกรายการหลักสูตร 2566
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 font-semibold">รหัสวิชา</th>
                    <th className="py-2 px-3 font-semibold">ชื่อรายวิชา</th>
                    <th className="py-2 px-3 font-semibold text-right">หน่วยกิต</th>
                    <th className="py-2 px-3 font-semibold">เกรด</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.outsideCurriculumPassedCourses.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                        {rec.courseCode}
                      </td>
                      <td className="py-2 px-3 text-slate-700">
                        {rec.courseTitle}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-slate-900">
                        {rec.credits}
                      </td>
                      <td className="py-2 px-3 font-medium text-emerald-800 whitespace-nowrap">
                        {rec.grade}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Passed Required Courses Summary (FR-10 full result list) */}
      <details className="bg-white border border-slate-200 rounded-lg">
        <summary className="px-6 py-4 text-sm font-semibold text-slate-900 cursor-pointer select-none hover:bg-slate-50 rounded-lg">
          ดูรายวิชาบังคับที่สอบผ่านแล้ว ({result.allPassedRequiredCourses.length} รายวิชา)
        </summary>
        <div className="border-t border-slate-200 p-4">
          {result.allPassedRequiredCourses.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-4">
              ยังไม่มีรายวิชาบังคับที่สอบผ่าน
            </p>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-md max-h-80">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="py-2 px-3 font-semibold whitespace-nowrap">รหัสวิชา</th>
                    <th className="py-2 px-3 font-semibold min-w-[200px]">ชื่อรายวิชา</th>
                    <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                      หน่วยกิต
                    </th>
                    <th className="py-2 px-3 font-semibold whitespace-nowrap">หมวดวิชา</th>
                    <th className="py-2 px-3 font-semibold whitespace-nowrap">
                      เกรดที่ผ่าน
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.allPassedRequiredCourses.map((item) => (
                    <tr key={item.course.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                        {item.course.courseCode}
                      </td>
                      <td className="py-2 px-3 text-slate-700">
                        {item.course.courseTitle}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-slate-900">
                        {item.course.credits}
                      </td>
                      <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                        {CATEGORY_LABEL_MAP[item.course.category]}
                      </td>
                      <td className="py-2 px-3 font-medium text-emerald-800 whitespace-nowrap">
                        {item.studentRecord
                          ? getGradeStatusLabelTh(
                              item.studentRecord.grade,
                              item.course.credits,
                            )
                          : 'ผ่านแล้ว'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
