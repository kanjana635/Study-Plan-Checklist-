import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarRange,
  CheckCircle2,
  Clock,
  Info,
  XCircle,
} from 'lucide-react';
import type {
  CompletionCheckResult,
  DegreePlanTermRow,
} from '../../types/completion';
import { getGradeStatusLabelTh } from '../../utils/studentValidation';

interface DegreePlanRoadmapPanelProps {
  result: CompletionCheckResult;
  onNavigateToCurriculum?: () => void;
}

type TermScopeView = 'remaining_only' | 'all_terms';

function renderTermRowStatus(row: DegreePlanTermRow) {
  if (row.kind === 'elective_slot') {
    switch (row.status) {
      case 'slot_satisfied':
        return (
          <span className="inline-flex items-center gap-1.5 text-emerald-800 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>สะสมหน่วยกิตครอบคลุมช่องนี้แล้ว</span>
          </span>
        );
      case 'slot_in_progress':
        return (
          <span className="inline-flex items-center gap-1.5 text-blue-900 font-medium">
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>กำลังเรียนอยู่ในโควต้าวิชาเลือก</span>
          </span>
        );
      default:
        return (
          <span className="text-amber-800 font-medium">
            ช่องวางแผนวิชาเลือก (ยังต้องเก็บเพิ่มเติม)
          </span>
        );
    }
  }

  switch (row.status) {
    case 'passed':
      return (
        <span className="inline-flex items-center gap-1.5 text-emerald-800 font-medium">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {row.grade
              ? getGradeStatusLabelTh(row.grade, row.credits)
              : 'ผ่านแล้ว'}
          </span>
        </span>
      );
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
            {row.grade
              ? getGradeStatusLabelTh(row.grade, row.credits)
              : 'ไม่ผ่าน'}
          </span>
        </span>
      );
    case 'withdrawn_incomplete':
      return (
        <span className="inline-flex items-center gap-1.5 text-amber-800 font-medium">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {row.grade
              ? getGradeStatusLabelTh(row.grade, row.credits)
              : 'ถอน/รอผล'}
          </span>
        </span>
      );
    default:
      return <span className="text-slate-600">ยังไม่พบผลการเรียน</span>;
  }
}

export function DegreePlanRoadmapPanel({
  result,
  onNavigateToCurriculum,
}: DegreePlanRoadmapPanelProps) {
  const [termScope, setTermScope] = useState<TermScopeView>('remaining_only');
  const dp = result.degreePlanAudit;

  const visibleTermGroups = useMemo(() => {
    if (termScope === 'all_terms') return dp.termGroups;
    return dp.termGroups.filter(
      (group) =>
        group.remainingRequiredCount > 0 ||
        group.rows.some(
          (r) =>
            r.kind === 'elective_slot' &&
            (r.status === 'slot_remaining' || r.status === 'slot_in_progress'),
        ),
    );
  }, [dp.termGroups, termScope]);

  if (!dp.hasPublishedDegreePlan) {
    return (
      <section
        aria-labelledby="degree-plan-empty-heading"
        className="bg-amber-50 border border-amber-200 rounded-lg p-6 space-y-3"
      >
        <div className="flex items-start gap-3">
          <AlertCircle
            className="w-5 h-5 text-amber-800 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="space-y-1.5">
            <h3
              id="degree-plan-empty-heading"
              className="text-base font-semibold text-amber-950"
            >
              ยังไม่มีข้อมูลแผนการศึกษา (Degree Plan) รุ่น 1/2 แผนปกติในเบราว์เซอร์
            </h3>
            <p className="text-xs sm:text-sm text-amber-900 leading-relaxed max-w-3xl">
              ระบบจึงแสดงภาคการศึกษาของรายวิชาที่เหลือเป็น &ldquo;ไม่พบข้อมูลภาคการศึกษาใน Degree Plan&rdquo;
              โดยไม่เดาภาคการศึกษาเอง กรุณานำเข้าและเผยแพร่ Degree Plan (หน้า 11–17) ในเมนู
              &ldquo;ข้อมูลหลักสูตร&rdquo; เพื่อแสดงแผนการเรียนรายภาคการศึกษา
            </p>
            {onNavigateToCurriculum && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onNavigateToCurriculum}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] rounded-md text-xs font-semibold bg-blue-950 text-white hover:bg-blue-900 whitespace-nowrap"
                >
                  ไปนำเข้า Degree Plan (หน้า 11–17)
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="degree-plan-roadmap-heading"
      className="bg-white border border-slate-200 rounded-lg p-6 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className="w-9 h-9 rounded-md bg-slate-100 text-blue-950 flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <CalendarRange className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3
              id="degree-plan-roadmap-heading"
              className="text-base font-semibold text-slate-900"
            >
              แผนผังภาคการศึกษาตาม Degree Plan (รุ่น 1/2 · แผนปกติ)
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
              จับคู่รายวิชาบังคับที่เหลือ ({dp.remainingRequiredMapped.length} วิชาพบในแผน ·{' '}
              {dp.remainingRequiredUnmapped.length} วิชาไม่พบในแผน) และช่องแผนวิชาเลือก (
              {dp.majorElectiveSlots.length} ช่องเอกเลือก · {dp.freeElectiveSlots.length} ช่องเลือกเสรี)
            </p>
          </div>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start shrink-0"
          role="group"
          aria-label="เลือกรูปแบบการแสดงภาคการศึกษา"
        >
          <button
            type="button"
            onClick={() => setTermScope('remaining_only')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              termScope === 'remaining_only'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            เฉพาะเทอมที่ยังมีวิชาคงเหลือ
          </button>
          <button
            type="button"
            onClick={() => setTermScope('all_terms')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              termScope === 'all_terms'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ครบทั้ง 4 ปี ({dp.termGroups.length} เทอม)
          </button>
        </div>
      </div>

      {/* Academic disclaimer per FR-08 & Section 6.3 */}
      <div className="bg-slate-50 border border-slate-200 rounded-md px-4 py-3 flex items-start gap-2.5 text-xs text-slate-700">
        <Info className="w-4 h-4 text-blue-900 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed">
          ข้อมูลภาคการศึกษาที่แสดงเป็นการอ้างอิงตามแผนการศึกษาหลักสูตร 2566 (รุ่น 1/2 แผนปกติ)
          เพื่อใช้วางแผนการลงทะเบียนเบื้องต้นเท่านั้น{' '}
          <strong className="text-slate-900 font-semibold">
            ไม่ใช่การยืนยันรายวิชาที่เปิดสอนจริงหรือที่นั่งว่างในภาคการศึกษาถัดไป
          </strong>{' '}
          และควรตรวจสอบเงื่อนไขรายวิชาบังคับก่อน (Prerequisite) ก่อนลงทะเบียนจริง
        </p>
      </div>

      {/* Unmapped remaining required courses warning (FR-08) */}
      {dp.remainingRequiredUnmapped.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-md p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-amber-950">
            <AlertCircle className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
            <span>
              รายวิชาบังคับที่ยังไม่ผ่าน แต่ไม่พบข้อมูลภาคการศึกษาใน Degree Plan (
              {dp.remainingRequiredUnmapped.length} รายวิชา)
            </span>
          </div>
          <div className="overflow-x-auto border border-amber-200 rounded bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-amber-50/70 text-amber-950 border-b border-amber-200">
                <tr>
                  <th className="py-2 px-3 font-semibold whitespace-nowrap">รหัสวิชา</th>
                  <th className="py-2 px-3 font-semibold">ชื่อรายวิชา</th>
                  <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                    หน่วยกิต
                  </th>
                  <th className="py-2 px-3 font-semibold whitespace-nowrap">
                    ภาคการศึกษาตามแผน
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-100">
                {dp.remainingRequiredUnmapped.map((item) => (
                  <tr key={item.course.id}>
                    <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                      {item.course.courseCode}
                    </td>
                    <td className="py-2 px-3 text-slate-700">
                      {item.course.courseTitle}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-slate-900">
                      {item.course.credits}
                    </td>
                    <td className="py-2 px-3 text-amber-900 font-medium whitespace-nowrap">
                      {item.termLabelTh}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Semester-by-semester roadmap */}
      {visibleTermGroups.length === 0 ? (
        <div className="bg-emerald-50 border border-emerald-200 rounded-md px-4 py-4 text-xs sm:text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>
            ไม่มีรายวิชาบังคับหรือช่องวิชาเลือกที่คงเหลือในแผนการศึกษาทุกภาคการศึกษาแล้ว
            (สามารถกดปุ่ม &ldquo;ครบทั้ง 4 ปี&rdquo; ด้านบนเพื่อดูประวัติรายวิชาตามแผนทั้งหมด)
          </span>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleTermGroups.map((group) => (
            <div
              key={group.termKey}
              className="border border-slate-200 rounded-md overflow-hidden"
            >
              <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs sm:text-sm font-semibold text-slate-900">
                  {group.termLabelTh}
                </h4>
                <div className="text-xs text-slate-600 tabular-nums">
                  <span>
                    วิชาบังคับในแผนผ่านแล้ว {group.passedRequiredCount}/
                    {group.totalPlannedCourses} วิชา
                  </span>
                  {group.remainingRequiredCount > 0 && (
                    <span className="text-slate-900 font-medium">
                      {' '}
                      · คงเหลือ {group.remainingRequiredCount} วิชา (
                      {group.remainingRequiredCredits} หน่วยกิต)
                    </span>
                  )}
                  {group.electiveSlotCount > 0 && (
                    <span> · ช่องวิชาเลือก {group.electiveSlotCount} ช่อง</span>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-white text-slate-600 border-b border-slate-100">
                    <tr>
                      <th className="py-2 px-3 font-medium whitespace-nowrap">
                        รหัสวิชา / ช่องแผน
                      </th>
                      <th className="py-2 px-3 font-medium min-w-[200px]">
                        ชื่อรายวิชา
                      </th>
                      <th className="py-2 px-3 font-medium text-right whitespace-nowrap">
                        หน่วยกิต
                      </th>
                      <th className="py-2 px-3 font-medium whitespace-nowrap">
                        หมวดวิชา
                      </th>
                      <th className="py-2 px-3 font-medium min-w-[140px]">
                        วิชาบังคับก่อน (อ้างอิง)
                      </th>
                      <th className="py-2 px-3 font-medium whitespace-nowrap">
                        สถานะปัจจุบัน
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {group.rows.map((row) => (
                      <tr
                        key={row.id}
                        className={
                          row.status === 'passed' || row.status === 'slot_satisfied'
                            ? 'bg-slate-50/40 text-slate-500'
                            : 'hover:bg-slate-50'
                        }
                      >
                        <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                          {row.courseCode}
                        </td>
                        <td className="py-2 px-3 text-slate-700">
                          {row.courseTitle}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums text-slate-900">
                          {row.credits}
                        </td>
                        <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                          {row.categoryLabelTh}
                        </td>
                        <td className="py-2 px-3 text-slate-500">
                          {row.prerequisiteText || '—'}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {renderTermRowStatus(row)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Elective Planning Slots Reference (never fabricates specific elective codes) */}
      {(dp.majorElectiveSlots.length > 0 || dp.freeElectiveSlots.length > 0) && (
        <div className="pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="border border-slate-200 rounded-md p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-slate-900">
                ช่องวางแผนวิชาเอกเลือกใน Degree Plan
              </p>
              <span className="tabular-nums text-slate-600">
                ผ่าน {result.majorElective.earnedCredits} /{' '}
                {result.majorElective.requiredCredits} นก.
              </span>
            </div>
            <p className="text-slate-600 leading-relaxed">
              ช่องวางแผนเป็นเพียงช่วงภาคการศึกษาที่แนะนำให้ลงวิชาเอกเลือก (ไม่ระบุรหัสวิชาเฉพาะ)
            </p>
            <ul className="divide-y divide-slate-100 border-t border-slate-100 pt-1">
              {dp.majorElectiveSlots.map((slot) => (
                <li
                  key={slot.id}
                  className="py-1.5 flex items-center justify-between gap-2"
                >
                  <span className="font-medium text-slate-800">{slot.slotCode}</span>
                  <span className="text-slate-600 tabular-nums">{slot.termLabelTh}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="border border-slate-200 rounded-md p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-slate-900">
                ช่องวางแผนวิชาเลือกเสรีใน Degree Plan
              </p>
              <span className="tabular-nums text-slate-600">
                ผ่าน {result.freeElective.earnedCredits} /{' '}
                {result.freeElective.requiredCredits} นก.
              </span>
            </div>
            <p className="text-slate-600 leading-relaxed">
              สามารถเลือกเรียนจากวิชาเลือกเสรีในหลักสูตรหรือรายวิชานอกหลักสูตรที่เปิดสอนในมหาวิทยาลัย
            </p>
            <ul className="divide-y divide-slate-100 border-t border-slate-100 pt-1">
              {dp.freeElectiveSlots.map((slot) => (
                <li
                  key={slot.id}
                  className="py-1.5 flex items-center justify-between gap-2"
                >
                  <span className="font-medium text-slate-800">{slot.slotCode}</span>
                  <span className="text-slate-600 tabular-nums">{slot.termLabelTh}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
