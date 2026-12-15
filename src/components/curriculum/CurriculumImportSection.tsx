import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CATEGORY_LABEL_MAP,
  COURSE_CATEGORIES,
  type CourseCategory,
  type CurriculumCourse,
  type CurriculumImportDraft,
} from '../../types/curriculum';
import {
  createEmptyCourseRow,
  normalizeCourseCode,
  validateCurriculumCourses,
} from '../../utils/curriculumValidation';
import { formatThaiBuddhistDateTime } from '../../utils/dateThai';
import { parseCurriculumPdf } from '../../utils/pdfImport';
import {
  downloadCurriculumTemplateCsv,
  parseCurriculumSpreadsheet,
} from '../../utils/spreadsheetImport';
import { ConfirmPublishModal } from './ConfirmPublishModal';
import { ValidationSummaryPanel } from './ValidationSummaryPanel';

interface CurriculumImportSectionProps {
  publishedCourses: CurriculumCourse[];
  publishedAt?: string;
  publishedVersion: number;
  publishedSourceFileName?: string;
  onPublishCourses: (courses: CurriculumCourse[], sourceFileName: string) => void;
}

export function CurriculumImportSection({
  publishedCourses,
  publishedAt,
  publishedVersion,
  publishedSourceFileName,
  onPublishCourses,
}: CurriculumImportSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [draft, setDraft] = useState<CurriculumImportDraft | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CourseCategory | 'all'>(
    'all',
  );
  const [pdfStartPage, setPdfStartPage] = useState(5);
  const [pdfEndPage, setPdfEndPage] = useState(10);
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);
  const [publishFeedback, setPublishFeedback] = useState<string | null>(null);

  const validationIssues = useMemo(() => {
    if (!draft) return [];
    return validateCurriculumCourses(draft.rows);
  }, [draft]);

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
    const q = searchQuery.trim().toLowerCase();
    return draft.rows.filter((row) => {
      if (categoryFilter !== 'all' && row.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.courseCode.toLowerCase().includes(q) ||
        row.courseTitle.toLowerCase().includes(q)
      );
    });
  }, [draft, searchQuery, categoryFilter]);

  const categoryTotals = useMemo(() => {
    const sourceRows = draft ? draft.rows : publishedCourses;
    const map = new Map<CourseCategory, { count: number; credits: number }>();
    for (const cat of COURSE_CATEGORIES) {
      map.set(cat.id, { count: 0, credits: 0 });
    }
    for (const row of sourceRows) {
      const entry = map.get(row.category);
      if (entry) {
        entry.count += 1;
        entry.credits += Number.isFinite(row.credits) ? row.credits : 0;
      }
    }
    return map;
  }, [draft, publishedCourses]);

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
      let result: CurriculumImportDraft;
      if (lower.endsWith('.pdf')) {
        result = await parseCurriculumPdf(file, pdfStartPage, pdfEndPage);
      } else if (
        lower.endsWith('.xlsx') ||
        lower.endsWith('.xls') ||
        lower.endsWith('.csv')
      ) {
        result = await parseCurriculumSpreadsheet(file);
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
          : 'ไม่สามารถอ่านไฟล์ได้ กรุณาตรวจสอบรูปแบบไฟล์';
      setParseError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleStartManualOrEditPublished = () => {
    setParseError(null);
    setPublishFeedback(null);
    if (publishedCourses.length > 0) {
      setDraft({
        sourceFileName: publishedSourceFileName || 'ข้อมูลที่เผยแพร่ล่าสุด',
        sourceFormat: 'manual',
        importedAt: new Date().toISOString(),
        rows: publishedCourses.map((c) => ({ ...c })),
        parserNotices: [
          `โหลดรายการที่เผยแพร่เวอร์ชัน ${publishedVersion} มาแก้ไขเป็นฉบับร่าง`,
        ],
      });
    } else {
      setDraft({
        sourceFileName: 'เพิ่มรายการด้วยตนเอง',
        sourceFormat: 'manual',
        importedAt: new Date().toISOString(),
        rows: [createEmptyCourseRow()],
        parserNotices: [],
      });
    }
  };

  const updateRow = (
    rowId: string,
    patch: Partial<CurriculumCourse>,
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rows: prev.rows.map((r) => {
          if (r.id !== rowId) return r;
          const next = { ...r, ...patch };
          next.isZeroCreditRequirement = next.credits === 0;
          return next;
        }),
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
        rows: [...prev.rows, createEmptyCourseRow()],
      };
    });
  };

  const executePublish = () => {
    if (!draft || hasErrors) return;
    const normalizedRows = draft.rows.map((row) => ({
      ...row,
      courseCode: normalizeCourseCode(row.courseCode),
      courseTitle: row.courseTitle.trim(),
      isZeroCreditRequirement: row.credits === 0,
    }));
    onPublishCourses(normalizedRows, draft.sourceFileName);
    setDraft(null);
    setConfirmOverwriteOpen(false);
    setPublishFeedback(
      `เผยแพร่รายวิชาตามหลักสูตรเรียบร้อยแล้ว (${normalizedRows.length} รายวิชา)`,
    );
  };

  const handleRequestPublish = () => {
    if (!draft || hasErrors) return;
    if (publishedCourses.length > 0) {
      setConfirmOverwriteOpen(true);
    } else {
      executePublish();
    }
  };

  return (
    <section
      aria-labelledby="curriculum-courses-section-heading"
      className="bg-white border border-slate-200 rounded-lg p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className="w-9 h-9 rounded-md bg-slate-100 text-blue-950 flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3
              id="curriculum-courses-section-heading"
              className="text-base font-semibold text-slate-900"
            >
              1. นำเข้าข้อมูลรายวิชาตามหลักสูตร
            </h3>
            <p className="text-sm text-slate-600">
              นำเข้าจากไฟล์ Excel (.xlsx/.xls), CSV หรือไฟล์ PDF (หน้า 5–10 ของเอกสารหลักสูตร 2566)
              เพื่อตรวจสอบและเผยแพร่
            </p>
          </div>
        </div>

        <div className="text-xs text-slate-600 shrink-0">
          {publishedCourses.length > 0 ? (
            <span>
              เผยแพร่แล้ว v{publishedVersion} ·{' '}
              <span className="tabular-nums font-semibold text-slate-900">
                {publishedCourses.length}
              </span>{' '}
              รายวิชา ({formatThaiBuddhistDateTime(publishedAt)})
            </span>
          ) : (
            <span>สถานะ: ยังไม่มีรายวิชาที่เผยแพร่</span>
          )}
        </div>
      </div>

      {/* Category credit summary bar */}
      <div className="overflow-x-auto border border-slate-200 rounded-md">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
            <tr>
              <th className="py-2 px-3 font-medium">หมวดวิชา</th>
              <th className="py-2 px-3 font-medium text-right">เกณฑ์หลักสูตร</th>
              <th className="py-2 px-3 font-medium text-right">
                {draft ? 'ในฉบับร่าง (วิชา)' : 'ที่เผยแพร่ (วิชา)'}
              </th>
              <th className="py-2 px-3 font-medium text-right">
                {draft ? 'หน่วยกิตในฉบับร่าง' : 'หน่วยกิตที่เผยแพร่'}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {COURSE_CATEGORIES.map((cat) => {
              const stat = categoryTotals.get(cat.id) ?? {
                count: 0,
                credits: 0,
              };
              return (
                <tr key={cat.id} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3 font-medium text-slate-800">
                    {cat.labelTh}
                  </td>
                  <td className="py-2 px-3 text-right text-slate-600 tabular-nums">
                    {cat.creditRuleText}
                  </td>
                  <td className="py-2 px-3 text-right text-slate-700 tabular-nums">
                    {stat.count}
                  </td>
                  <td className="py-2 px-3 text-right font-semibold text-slate-900 tabular-nums">
                    {stat.credits}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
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

      {/* Upload & action controls */}
      <div className="bg-slate-50 border border-slate-200 rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.pdf"
            onChange={handleFileSelected}
            className="sr-only"
            aria-label="เลือกไฟล์รายวิชาตามหลักสูตร"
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
              {publishedCourses.length > 0
                ? 'แก้ไขข้อมูลที่เผยแพร่'
                : 'กรอกรายวิชาด้วยตนเอง'}
            </span>
          </button>

          <button
            type="button"
            onClick={downloadCurriculumTemplateCsv}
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
            (ค่าเริ่มต้นหน้า 5–10 ตามเอกสารหลักสูตร; ปรับได้หากเลขหน้าไฟล์ PDF ต่างจากเลขหน้าพิมพ์)
          </span>
        </div>
      </div>

      {/* Reviewable Draft Editor */}
      {draft && (
        <div className="space-y-4 pt-2 border-t border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-slate-900">
                ตัวอย่างข้อมูลสำหรับตรวจสอบก่อนเผยแพร่ ({draft.rows.length} รายวิชา)
              </h4>
              <p className="text-xs text-slate-500">
                แหล่งข้อมูล: {draft.sourceFileName}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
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
                <span>ยืนยันและเผยแพร่รายวิชาตามหลักสูตร</span>
              </button>
            </div>
          </div>

          <ValidationSummaryPanel
            issues={validationIssues}
            rowCount={draft.rows.length}
            parserNotices={draft.parserNotices}
          />

          {/* Filter controls */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหารหัสวิชาหรือชื่อรายวิชา..."
                aria-label="ค้นหารายวิชาในฉบับร่าง"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as CourseCategory | 'all')
              }
              aria-label="กรองตามหมวดวิชา"
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
            >
              <option value="all">ทุกหมวดวิชา</option>
              {COURSE_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.labelTh}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-md max-h-[440px]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-2.5 font-semibold w-10 text-right">#</th>
                  <th className="py-2.5 px-2.5 font-semibold min-w-[120px]">รหัสวิชา</th>
                  <th className="py-2.5 px-2.5 font-semibold min-w-[220px]">ชื่อรายวิชา</th>
                  <th className="py-2.5 px-2.5 font-semibold w-24 text-right">หน่วยกิต</th>
                  <th className="py-2.5 px-2.5 font-semibold min-w-[170px]">หมวดวิชา</th>
                  <th className="py-2.5 px-2.5 font-semibold min-w-[140px]">วิชาบังคับก่อน</th>
                  <th className="py-2.5 px-2.5 font-semibold w-14 text-right">หน้า</th>
                  <th className="py-2.5 px-2.5 font-semibold w-14 text-center">ลบ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-slate-500">
                      ไม่พบรายการที่ตรงกับตัวกรอง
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
                            aria-label={`รหัสวิชาแถวที่ ${rowIndex + 1}`}
                            placeholder="เช่น EN 111"
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-slate-900 font-medium"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={row.courseTitle}
                            onChange={(e) =>
                              updateRow(row.id, { courseTitle: e.target.value })
                            }
                            aria-label={`ชื่อรายวิชาแถวที่ ${rowIndex + 1}`}
                            placeholder="ชื่อรายวิชา"
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-slate-900"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="number"
                            min={0}
                            max={12}
                            value={Number.isNaN(row.credits) ? '' : row.credits}
                            onChange={(e) =>
                              updateRow(row.id, {
                                credits:
                                  e.target.value === '' ? NaN : Number(e.target.value),
                              })
                            }
                            aria-label={`หน่วยกิตแถวที่ ${rowIndex + 1}`}
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-right text-slate-900 tabular-nums"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <select
                            value={row.category}
                            onChange={(e) =>
                              updateRow(row.id, {
                                category: e.target.value as CourseCategory,
                              })
                            }
                            aria-label={`หมวดวิชาแถวที่ ${rowIndex + 1}`}
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-slate-900"
                          >
                            {COURSE_CATEGORIES.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.labelTh}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={row.prerequisiteText ?? ''}
                            onChange={(e) =>
                              updateRow(row.id, {
                                prerequisiteText: e.target.value,
                              })
                            }
                            aria-label={`วิชาบังคับก่อนแถวที่ ${rowIndex + 1}`}
                            placeholder="ถ้ามี"
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-slate-700"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-right text-slate-500 tabular-nums">
                          {row.sourcePage ?? '—'}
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

          {draft.unmatchedPdfLines && draft.unmatchedPdfLines.length > 0 && (
            <details className="border border-slate-200 rounded-md bg-slate-50">
              <summary className="px-4 py-2.5 text-xs font-medium text-slate-700 cursor-pointer select-none hover:text-slate-900">
                ข้อความใน PDF ที่ยังไม่ได้จับคู่เป็นรายวิชา ({draft.unmatchedPdfLines.length} บรรทัด) — คลิกเพื่อตรวจสอบรายการที่อาจตกหล่น
              </summary>
              <div className="border-t border-slate-200 max-h-56 overflow-y-auto divide-y divide-slate-200 bg-white">
                {draft.unmatchedPdfLines.map((item, idx) => (
                  <div
                    key={`${item.pageNumber}-${idx}`}
                    className="px-4 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="text-slate-400 tabular-nums mr-2">
                        หน้า {item.pageNumber}
                      </span>
                      <span className="text-slate-700 break-words">
                        {item.text}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const codeMatch = item.text.match(
                          /([A-Za-z]{2,5}(?:[\s-]?)\d{3,4})/,
                        );
                        const newRow = createEmptyCourseRow();
                        newRow.courseCode = codeMatch
                          ? normalizeCourseCode(codeMatch[1].replace('-', ' '))
                          : '';
                        newRow.courseTitle = item.text;
                        newRow.sourcePage = item.pageNumber;
                        setDraft((prev) =>
                          prev
                            ? { ...prev, rows: [...prev.rows, newRow] }
                            : prev,
                        );
                      }}
                      className="px-2.5 py-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      + เพิ่มเป็นรายวิชา
                    </button>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      {/* Read-only preview of published courses when no draft is active */}
      {!draft && publishedCourses.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span className="font-semibold text-slate-800">
              รายวิชาที่เผยแพร่แล้ว ({publishedCourses.length} รายวิชา)
            </span>
            <span>แหล่งข้อมูล: {publishedSourceFileName || '—'}</span>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-md max-h-64">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="py-2 px-3 font-medium">รหัสวิชา</th>
                  <th className="py-2 px-3 font-medium">ชื่อรายวิชา</th>
                  <th className="py-2 px-3 font-medium text-right">หน่วยกิต</th>
                  <th className="py-2 px-3 font-medium">หมวดวิชา</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {publishedCourses.map((course) => (
                  <tr key={course.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                      {course.courseCode}
                    </td>
                    <td className="py-2 px-3 text-slate-700">
                      {course.courseTitle}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-900 tabular-nums">
                      {course.credits}
                    </td>
                    <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                      {CATEGORY_LABEL_MAP[course.category]}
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
        title="ยืนยันการเผยแพร่รายวิชาชุดใหม่"
        description={`ระบบมีข้อมูลรายวิชาตามหลักสูตรที่เผยแพร่แล้ว (${publishedCourses.length} รายวิชา, v${publishedVersion}) การเผยแพร่ครั้งนี้จะบันทึกเป็นเวอร์ชันใหม่แทนที่ชุดเดิม กรุณาตรวจสอบให้แน่ใจว่าข้อมูลถูกต้องครบถ้วน`}
        confirmLabel="ยืนยันเผยแพร่เวอร์ชันใหม่"
        onConfirm={executePublish}
        onCancel={() => setConfirmOverwriteOpen(false)}
      />
    </section>
  );
}
