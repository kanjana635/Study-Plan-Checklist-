import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import type { ValidationIssue } from '../../types/curriculum';

interface ValidationSummaryPanelProps {
  issues: ValidationIssue[];
  rowCount: number;
  parserNotices?: string[];
}

export function ValidationSummaryPanel({
  issues,
  rowCount,
  parserNotices = [],
}: ValidationSummaryPanelProps) {
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  return (
    <div className="space-y-3" aria-live="polite">
      {parserNotices.length > 0 && (
        <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 space-y-1">
          <p className="text-xs font-semibold text-slate-700">บันทึกจากการอ่านไฟล์</p>
          <ul className="list-disc list-inside space-y-1 text-xs text-slate-600">
            {parserNotices.map((notice, idx) => (
              <li key={idx}>{notice}</li>
            ))}
          </ul>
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
              ตรวจสอบเบื้องต้นผ่านทั้งหมด ({rowCount} รายการ)
            </p>
            <p className="text-xs text-emerald-800 mt-0.5">
              กรุณาตรวจทานข้อมูลในตารางให้ตรงกับเอกสารหลักสูตร แล้วกดยืนยันการเผยแพร่
            </p>
          </div>
        </div>
      )}

      {errors.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-md p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-red-900">
            <XCircle className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
            <span>
              พบข้อผิดพลาดที่ต้องแก้ไขก่อนเผยแพร่ ({errors.length} รายการ)
            </span>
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
            <span>ข้อสังเกตเพื่อตรวจสอบ ({warnings.length} รายการ)</span>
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
