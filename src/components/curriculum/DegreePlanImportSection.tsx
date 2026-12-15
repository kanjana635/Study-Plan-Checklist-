import { useMemo, useRef, useState } from 'react';
import {
  CalendarRange,
  Check,
  CheckCheck,
  Download,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CurriculumCourse,
  DegreePlanImportDraft,
  DegreePlanMapping,
} from '../../types/curriculum';
import {
  createEmptyDegreePlanRow,
  normalizeCourseCode,
  validateDegreePlanMappings,
} from '../../utils/curriculumValidation';
import { formatThaiBuddhistDateTime } from '../../utils/dateThai';
import { parseDegreePlanPdf } from '../../utils/pdfImport';
import {
  downloadDegreePlanTemplateCsv,
  parseDegreePlanSpreadsheet,
} from '../../utils/spreadsheetImport';
import { ConfirmPublishModal } from './ConfirmPublishModal';
import { ValidationSummaryPanel } from './ValidationSummaryPanel';

interface DegreePlanImportSectionProps {
  publishedDegreePlan: DegreePlanMapping[];
  publishedCourses: CurriculumCourse[];
  publishedAt?: string;
  publishedVersion: number;
  publishedSourceFileName?: string;
  onPublishDegreePlan: (
    rows: DegreePlanMapping[],
    sourceFileName: string,
  ) => void;
}

export function DegreePlanImportSection({
  publishedDegreePlan,
  publishedCourses,
  publishedAt,
  publishedVersion,
  publishedSourceFileName,
  onPublishDegreePlan,
}: DegreePlanImportSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [draft, setDraft] = useState<DegreePlanImportDraft | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [yearFilter, setYearFilter] = useState<number | 'all'>('all');
  const [pdfStartPage, setPdfStartPage] = useState(11);
  const [pdfEndPage, setPdfEndPage] = useState(17);
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);
  const [publishFeedback, setPublishFeedback] = useState<string | null>(null);

  const validationIssues = useMemo(() => {
    if (!draft) return [];
    return validateDegreePlanMappings(draft.rows, publishedCourses);
  }, [draft, publishedCourses]);

  const hasErrors = validationIssues.some((i) => i.severity === 'error');

  const errorRowIds = useMemo(() => {
    return new Set(
      validationIssues
        .filter((i) => i.severity === 'error' && i.rowId)
        .map((i) => i.rowId as string),
    );
  }, [validationIssues]);

  const filteredRows = useMemo(() => {
    if (!draft) return [];
    if (yearFilter === 'all') return draft.rows;
    return draft.rows.filter((r) => r.yearLevel === yearFilter);
  }, [draft, yearFilter]);

  const handleFileSelected = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setIsLoading(true);
    setParseError(null);
    setPublishFeedback(null);

    try {
      const lower = file.name.toLowerCase();
      let result: DegreePlanImportDraft;
      if (lower.endsWith('.pdf')) {
        result = await parseDegreePlanPdf(file, pdfStartPage, pdfEndPage);
      } else if (
        lower.endsWith('.xlsx') ||
        lower.endsWith('.xls') ||
        lower.endsWith('.csv')
      ) {
        result = await parseDegreePlanSpreadsheet(file);
      } else {
        throw new Error(
          'รองรับเฉพาะไฟล์ .xlsx, .xls, .csv หรือ .pdf เท่านั้น',
        );
      }
      setDraft(result);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'ไม่สามารถอ่านไฟล์ Degree Plan ได้ กรุณาตรวจสอบรูปแบบไฟล์';
      setParseError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleStartManualOrEditPublished = () => {
    setParseError(null);
    setPublishFeedback(null);
    if (publishedDegreePlan.length > 0) {
      setDraft({
        sourceFileName: publishedSourceFileName || 'ข้อมูลที่เผยแพร่ล่าสุด',
        sourceFormat: 'manual',
        importedAt: new Date().toISOString(),
        rows: publishedDegreePlan.map((r) => ({ ...r })),
        excludedCount: 0,
        parserNotices: [
          `โหลดรายการ Degree Plan เวอร์ชัน ${publishedVersion} มาแก้ไขเป็นฉบับร่าง`,
        ],
      });
    } else {
      setDraft({
        sourceFileName: 'เพิ่มรายการด้วยตนเอง',
        sourceFormat: 'manual',
        importedAt: new Date().toISOString(),
        rows: [createEmptyDegreePlanRow()],
        excludedCount: 0,
        parserNotices: [],
      });
    }
  };

  const updateRow = (
    rowId: string,
    patch: Partial<DegreePlanMapping>,
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rows: prev.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
      };
    });
  };

  const removeRow = (rowId: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rows: prev.rows.filter((r) => r.id !== rowId),
      };
    });
  };

  const addRow = () => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rows: [...prev.rows, createEmptyDegreePlanRow()],
      };
    });
  };

  const markAllVerified = () => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rows: prev.rows.map((r) => ({ ...r, mappingStatus: 'verified' })),
      };
    });
  };

  const executePublish = () => {
    if (!draft || hasErrors) return;
    const normalizedRows = draft.rows.map((row) => ({
      ...row,
      courseCode: normalizeCourseCode(row.courseCode),
      courseTitle: row.courseTitle?.trim() || undefined,
      cohort: '1/2' as const,
      studyPlan: 'regular' as const,
    }));
    onPublishDegreePlan(normalizedRows, draft.sourceFileName);
    setDraft(null);
    setConfirmOverwriteOpen(false);
    setPublishFeedback(
      `เผยแพร่ข้อมูล Degree Plan (รุ่น 1/2 · แผนปกติ) เรียบร้อยแล้ว (${normalizedRows.length} รายการ)`,
    );
  };

  const handleRequestPublish = () => {
    if (!draft || hasErrors) return;
    if (publishedDegreePlan.length > 0) {
      setConfirmOverwriteOpen(true);
    } else {
      executePublish();
    }
  };

  return (
    <section
      aria-labelledby="degree-plan-section-heading"
      className="bg-white border border-slate-200 rounded-lg p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className="w-9 h-9 rounded-md bg-slate-100 text-blue-950 flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <CalendarRange className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3
              id="degree-plan-section-heading"
              className="text-base font-semibold text-slate-900"
            >
              2. นำเข้าข้อมูล Degree Plan (เฉพาะรุ่น 1/2 · แผนปกติ)
            </h3>
            <p className="text-sm text-slate-600">
              นำเข้าแผนการเรียนรายภาคการศึกษาจากไฟล์ Excel, CSV หรือ PDF (หน้า 11–17)
              โดยคัดแยกเฉพาะแถวรุ่น 1/2 แผนปกติเท่านั้น
            </p>
          </div>
        </div>

        <div className="text-xs text-slate-600 shrink-0">
          {publishedDegreePlan.length > 0 ? (
            <span>
              เผยแพร่แล้ว v{publishedVersion} ·{' '}
              <span className="tabular-nums font-semibold text-slate-900">
                {publishedDegreePlan.length}
              </span>{' '}
              รายการ ({formatThaiBuddhistDateTime(publishedAt)})
            </span>
          ) : (
            <span>สถานะ: ยังไม่มี Degree Plan ที่เผยแพร่</span>
          )}
        </div>
      </div>

      {publishFeedback && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 rounded-md px-4 py-3 text-sm text-emerald-900 flex items-center gap-2"
        >
          <Check className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>{publishFeedback}</span>
        </div>
      )}

      {parseError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-md px-4 py-3 text-sm text-red-900"
        >
          {parseError}
        </div>
      )}

      <div className="bg-slate-50 border border-slate-200 rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.pdf"
            onChange={handleFileSelected}
            className="sr-only"
            aria-label="เลือกไฟล์ Degree Plan"
          />
          <button
            type="button"
            disabled={isLoading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-md text-sm font-medium bg-blue-950 text-white hover:bg-blue-900 disabled:opacity-50 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
          >
            <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {isLoading ? 'กำลังอ่านไฟล์...' : 'เลือกไฟล์นำเข้า (.xlsx / .csv / .pdf)'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleStartManualOrEditPublished}
            className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-md text-sm font-medium bg-white text-slate-800 border border-slate-300 hover:bg-slate-100 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
          >
            <Pencil className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {publishedDegreePlan.length > 0
                ? 'แก้ไขข้อมูลที่เผยแพร่'
                : 'กรอกแผนการเรียนด้วยตนเอง'}
            </span>
          </button>

          <button
            type="button"
            onClick={downloadDegreePlanTemplateCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-md text-sm font-medium bg-white text-slate-700 border border-slate-300 hover:bg-slate-100 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>ดาวน์โหลดแม่แบบ CSV</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 pt-1">
          <span>กรณีนำเข้าจาก PDF ให้อ่านตั้งแต่หน้า:</span>
          <label className="inline-flex items-center gap-1.5">
            <span>เริ่มต้น</span>
            <input
              type="number"
              min={1}
              max={100}
              value={pdfStartPage}
              onChange={(e) => setPdfStartPage(Math.max(1, Number(e.target.value) || 1))}
              className="w-16 px-2 py-1 border border-slate-300 rounded bg-white text-slate-900 tabular-nums"
            />
          </label>
          <label className="inline-flex items-center gap-1.5">
            <span>ถึงหน้า</span>
            <input
              type="number"
              min={1}
              max={100}
              value={pdfEndPage}
              onChange={(e) =>
                setPdfEndPage(Math.max(pdfStartPage, Number(e.target.value) || pdfStartPage))
              }
              className="w-16 px-2 py-1 border border-slate-300 rounded bg-white text-slate-900 tabular-nums"
            />
          </label>
          <span className="text-slate-500">
            (ค่าเริ่มต้นหน้า 11–17; ระบบจะบังคับใช้เฉพาะรุ่น 1/2 แผนปกติเท่านั้น)
          </span>
        </div>
      </div>

      {draft && (
        <div className="space-y-4 pt-2 border-t border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-slate-900">
                ตัวอย่าง Degree Plan สำหรับตรวจสอบก่อนเผยแพร่ ({draft.rows.length} รายการ)
              </h4>
              <p className="text-xs text-slate-500">
                แหล่งข้อมูล: {draft.sourceFileName} · ขอบเขตบังคับ: รุ่น 1/2 แผนปกติ
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={markAllVerified}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-md text-xs font-medium bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ตั้งเป็นตรวจสอบแล้วทั้งหมด</span>
              </button>
              <button
                type="button"
                onClick={addRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-md text-xs font-medium bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>เพิ่มแถว</span>
              </button>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="px-3 py-1.5 min-h-[36px] rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 whitespace-nowrap"
              >
                ยกเลิกร่าง
              </button>
              <button
                type="button"
                disabled={hasErrors}
                onClick={handleRequestPublish}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 min-h-[36px] rounded-md text-xs font-semibold bg-blue-950 text-white hover:bg-blue-900 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ยืนยันและเผยแพร่ Degree Plan</span>
              </button>
            </div>
          </div>

          <ValidationSummaryPanel
            issues={validationIssues}
            rowCount={draft.rows.length}
            parserNotices={draft.parserNotices}
          />

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-600">กรองชั้นปี:</span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              {(['all', 1, 2, 3, 4] as const).map((y) => (
                <button
                  key={String(y)}
                  type="button"
                  onClick={() => setYearFilter(y)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                    yearFilter === y
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {y === 'all' ? 'ทุกชั้นปี' : `ปี ${y}`}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-md max-h-[440px]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-2.5 font-semibold w-10 text-right">#</th>
                  <th className="py-2.5 px-2.5 font-semibold min-w-[150px]">
                    รหัสวิชา / ช่องวิชาเลือก
                  </th>
                  <th className="py-2.5 px-2.5 font-semibold min-w-[180px]">
                    รายละเอียดอ้างอิง
                  </th>
                  <th className="py-2.5 px-2.5 font-semibold w-24">ชั้นปี</th>
                  <th className="py-2.5 px-2.5 font-semibold w-28">ภาคการศึกษา</th>
                  <th className="py-2.5 px-2.5 font-semibold w-28 text-center">
                    ช่องวิชาเลือก
                  </th>
                  <th className="py-2.5 px-2.5 font-semibold w-32">สถานะตรวจทาน</th>
                  <th className="py-2.5 px-2.5 font-semibold w-14 text-center">ลบ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-slate-500">
                      ไม่พบรายการในชั้นปีที่เลือก
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => {
                    const rowIndex = draft.rows.findIndex((r) => r.id === row.id);
                    const hasRowError = errorRowIds.has(row.id);

                    return (
                      <tr
                        key={row.id}
                        className={hasRowError ? 'bg-red-50/60' : 'hover:bg-slate-50'}
                      >
                        <td className="py-1.5 px-2.5 text-right text-slate-500 tabular-nums">
                          {rowIndex + 1}
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={row.courseCode}
                            onChange={(e) =>
                              updateRow(row.id, { courseCode: e.target.value })
                            }
                            aria-label={`รหัสวิชาหรือช่องแผนแถวที่ ${rowIndex + 1}`}
                            placeholder="เช่น EN 111 หรือ Major Elective 1"
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-slate-900 font-medium"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={row.courseTitle ?? ''}
                            onChange={(e) =>
                              updateRow(row.id, { courseTitle: e.target.value })
                            }
                            aria-label={`รายละเอียดแถวที่ ${rowIndex + 1}`}
                            placeholder="ชื่อรายวิชาหรือหมายเหตุ"
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-slate-700"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <select
                            value={row.yearLevel}
                            onChange={(e) =>
                              updateRow(row.id, {
                                yearLevel: Number(e.target.value),
                              })
                            }
                            aria-label={`ชั้นปีแถวที่ ${rowIndex + 1}`}
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-slate-900 tabular-nums"
                          >
                            {[1, 2, 3, 4].map((y) => (
                              <option key={y} value={y}>
                                ปี {y}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-1.5 px-2">
                          <select
                            value={row.semester}
                            onChange={(e) =>
                              updateRow(row.id, {
                                semester: Number(e.target.value) === 2 ? 2 : 1,
                              })
                            }
                            aria-label={`ภาคการศึกษาแถวที่ ${rowIndex + 1}`}
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-slate-900 tabular-nums"
                          >
                            <option value={1}>ภาค 1</option>
                            <option value={2}>ภาค 2</option>
                          </select>
                        </td>
                        <td className="py-1.5 px-2 text-center">
                          <input
                            type="checkbox"
                            checked={row.isPlanningSlot}
                            onChange={(e) =>
                              updateRow(row.id, {
                                isPlanningSlot: e.target.checked,
                              })
                            }
                            aria-label={`เป็นช่องแผนวิชาเลือกแถวที่ ${rowIndex + 1}`}
                            className="w-4 h-4 accent-blue-950"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <select
                            value={row.mappingStatus}
                            onChange={(e) =>
                              updateRow(row.id, {
                                mappingStatus:
                                  e.target.value === 'verified'
                                    ? 'verified'
                                    : 'needs_review',
                              })
                            }
                            aria-label={`สถานะตรวจทานแถวที่ ${rowIndex + 1}`}
                            className={`w-full px-2 py-1 border rounded text-xs font-medium ${
                              row.mappingStatus === 'verified'
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                : 'border-amber-300 bg-amber-50 text-amber-900'
                            }`}
                          >
                            <option value="needs_review">รอตรวจสอบ</option>
                            <option value="verified">ตรวจสอบแล้ว</option>
                          </select>
                        </td>
                        <td className="py-1.5 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeRow(row.id)}
                            aria-label={`ลบแถวที่ ${rowIndex + 1}`}
                            className="p-1.5 text-slate-500 hover:text-red-700 rounded hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!draft && publishedDegreePlan.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span className="font-semibold text-slate-800">
              Degree Plan ที่เผยแพร่แล้ว ({publishedDegreePlan.length} รายการ · รุ่น 1/2 แผนปกติ)
            </span>
            <span>แหล่งข้อมูล: {publishedSourceFileName || '—'}</span>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-md max-h-64">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="py-2 px-3 font-medium">รหัสวิชา / ช่องแผน</th>
                  <th className="py-2 px-3 font-medium">รายละเอียด</th>
                  <th className="py-2 px-3 font-medium">ชั้นปี · ภาคการศึกษา</th>
                  <th className="py-2 px-3 font-medium">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {publishedDegreePlan.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                      {item.courseCode}
                      {item.isPlanningSlot ? ' (ช่องแผนวิชาเลือก)' : ''}
                    </td>
                    <td className="py-2 px-3 text-slate-700">
                      {item.courseTitle || '—'}
                    </td>
                    <td className="py-2 px-3 text-slate-900 tabular-nums whitespace-nowrap">
                      ชั้นปีที่ {item.yearLevel} — ภาคการศึกษาที่ {item.semester}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      {item.mappingStatus === 'verified' ? (
                        <span className="text-emerald-800 font-medium">ตรวจสอบแล้ว</span>
                      ) : (
                        <span className="text-amber-800 font-medium">รอตรวจสอบ</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmPublishModal
        isOpen={confirmOverwriteOpen}
        title="ยืนยันการเผยแพร่ Degree Plan ชุดใหม่"
        description={`ระบบมีข้อมูล Degree Plan ที่เผยแพร่แล้ว (${publishedDegreePlan.length} รายการ, v${publishedVersion}) การเผยแพร่ครั้งนี้จะบันทึกเป็นเวอร์ชันใหม่แทนที่ชุดเดิมเฉพาะรุ่น 1/2 แผนปกติ`}
        confirmLabel="ยืนยันเผยแพร่เวอร์ชันใหม่"
        onConfirm={executePublish}
        onCancel={() => setConfirmOverwriteOpen(false)}
      />
    </section>
  );
}
