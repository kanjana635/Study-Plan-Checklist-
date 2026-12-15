import {
  AlertTriangle,
  CheckCircle2,
  CopyCheck,
  PenLine,
  XCircle,
} from 'lucide-react';
import type { ValidationIssue } from '../../types/curriculum';

interface StudentValidationSummaryPanelProps {
  issues: ValidationIssue[];
  rowCount: number;
  parserNotices?: string[];
  hasDuplicates?: boolean;
  onDeduplicateLatest?: () => void;
  handwrittenTotalCount?: number;
  handwrittenPendingCount?: number;
  handwrittenPages?: number[];
  onFilterHandwritten?: () => void;
}

export function StudentValidationSummaryPanel({
  issues,
  rowCount,
  parserNotices = [],
  hasDuplicates = false,
  onDeduplicateLatest,
  handwrittenTotalCount = 0,
  handwrittenPendingCount = 0,
  handwrittenPages = [],
  onFilterHandwritten,
}: StudentValidationSummaryPanelProps) {
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  return (
    <div className="space-y-3" aria-live="polite">
      {parserNotices.length > 0 && (
        <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 space-y-1">
          <p className="text-xs font-semibold text-slate-700">บันทึกการนำเข้าข้อมูล</p>
          <ul className="list-disc list-inside space-y-1 text-xs text-slate-600">
            {parserNotices.map((notice, idx) => (
              <li key={idx}>{notice}</li>
            ))}
          </ul>
        </div>
      )}

      {handwrittenTotalCount > 0 && (
        <div
          className={`border rounded-md p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
            handwrittenPendingCount > 0
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-emerald-50 border-emerald-200 text-emerald-950'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <PenLine
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                handwrittenPendingCount > 0
                  ? 'text-amber-800'
                  : 'text-emerald-700'
              }`}
              aria-hidden="true"
            />
            <div className="space-y-0.5 text-xs">
              <p className="font-semibold text-sm">
                {handwrittenPendingCount > 0
                  ? `พบรายการจากภาพ/ลายมือที่ต้องตรวจสอบหรือเลือกเกรด ${handwrittenTotalCount} รายวิชา (รอเลือกเกรดอีก ${handwrittenPendingCount} รายวิชา)`
                  : `ตรวจสอบและเลือกเกรดจากภาพ/ลายมือครบทั้ง ${handwrittenTotalCount} รายวิชาแล้ว`}
              </p>
              <p className="leading-relaxed">
                {handwrittenPages.length > 0
                  ? `จากหน้า ${handwrittenPages.join(', ')} — `
                  : ''}
                ระบบได้ตัดภาพเฉพาะแถว/ช่องเกรดจากไฟล์มาแสดงเทียบในตารางแล้ว
                กรุณากดปุ่มเลือกเกรด (เช่น B, D+, S หรือ /) ให้ตรงกับภาพก่อนกดยืนยัน
                เพื่อไม่ให้รายวิชาที่ผ่านแล้วถูกนับเป็นยังไม่ผ่าน
              </p>
            </div>
          </div>

          {onFilterHandwritten && (
            <button
              type="button"
              onClick={onFilterHandwritten}
              className="inline-flex items-center justify-center px-3 py-1.5 min-h-[34px] rounded-md text-xs font-semibold bg-white text-slate-900 border border-slate-300 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              แสดงเฉพาะรายการที่มีภาพเทียบ ({handwrittenTotalCount})
            </button>
          )}
        </div>
      )}

      {errors.length === 0 && warnings.length === 0 && rowCount > 0 && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-md p-3.5 flex items-start gap-2.5 text-sm text-emerald-900">
          <CheckCircle2
            className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <p className="font-medium">
              ตรวจสอบข้อมูลผลการเรียนผ่านทั้งหมด ({rowCount} รายวิชา)
            </p>
            <p className="text-xs text-emerald-800 mt-0.5">
              กรุณาตรวจสอบรายการในตารางให้ถูกต้อง แล้วกดยืนยันชุดข้อมูลผลการเรียน
            </p>
          </div>
        </div>
      )}

      {errors.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-md p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-red-900">
              <XCircle className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
              <span>
                พบข้อผิดพลาดที่ต้องแก้ไขก่อนยืนยัน ({errors.length} รายการ)
              </span>
            </div>

            {hasDuplicates && onDeduplicateLatest && (
              <button
                type="button"
                onClick={onDeduplicateLatest}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-white text-red-800 border border-red-300 hover:bg-red-100 whitespace-nowrap"
              >
                <CopyCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>เก็บเฉพาะเกรดล่าสุด (ลบรายการซ้ำ)</span>
              </button>
            )}
          </div>

          <ul className="list-disc list-inside space-y-1 text-xs text-red-800 max-h-40 overflow-y-auto">
            {errors.map((err) => (
              <li key={err.id}>{err.message}</li>
            ))}
          </ul>
        </div>
      )}

      {warnings.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-md p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-950">
            <AlertTriangle
              className="w-4 h-4 text-amber-700 shrink-0"
              aria-hidden="true"
            />
            <span>ข้อสังเกตและรายวิชานอกหลักสูตร ({warnings.length} รายการ)</span>
          </div>
          <ul className="list-disc list-inside space-y-1 text-xs text-amber-900 max-h-40 overflow-y-auto">
            {warnings.map((warn) => (
              <li key={warn.id}>{warn.message}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
