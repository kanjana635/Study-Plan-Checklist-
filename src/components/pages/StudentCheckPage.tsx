import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Download,
  FileSpreadsheet,
  Info,
  Pencil,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useFirebaseAuth } from '../../contexts/FirebaseContext';
import { V1_CURRICULUM_SCOPE } from '../../data/mockDemoData';
import type { PageId } from '../../types/app';
import {
  CATEGORY_LABEL_MAP,
  COURSE_CATEGORIES,
  type CourseCategory,
  type PublishedCurriculumBundle,
} from '../../types/curriculum';
import type {
  StudentCourseRecord,
  StudentImportDraft,
  StudentResultSession,
} from '../../types/student';
import {
  courseCodeComparisonKey,
  normalizeCourseCode,
} from '../../utils/curriculumValidation';
import { formatThaiBuddhistDateTime } from '../../utils/dateThai';
import { parseStudentResultsImageFile } from '../../utils/studentOcrImport';
import { parseStudentResultsPdf } from '../../utils/studentPdfImport';
import {
  downloadStudentBlankTemplateCsv,
  downloadStudentCurriculumChecklistCsv,
  parseStudentResultsSpreadsheet,
} from '../../utils/studentSpreadsheetImport';
import { evaluateCourseCompletion } from '../../utils/completionEngine';
import { exportCompletionAuditWorkbook } from '../../utils/studentResultExport';
import {
  ALL_VALID_GRADES,
  createEmptyStudentRecord,
  deduplicateStudentRecordsLatest,
  evaluateGradeKind,
  getGradeStatusLabelTh,
  matchStudentRecordToCurriculum,
  normalizeStudentGrade,
  summarizeStudentRecords,
  validateStudentRecords,
} from '../../utils/studentValidation';
import { CompletionAuditPanel } from '../student/CompletionAuditPanel';
import { CurriculumGradeChecklist } from '../student/CurriculumGradeChecklist';
import { StudentValidationSummaryPanel } from '../student/StudentValidationSummaryPanel';

interface StudentCheckPageProps {
  bundle: PublishedCurriculumBundle;
  studentSession: StudentResultSession | null;
  hasSavedCloudStudentData: boolean;
  onConfirmStudentSession: (
    records: StudentCourseRecord[],
    sourceName: string,
  ) => void;
  onClearStudentSession: () => void;
  onSaveStudentToCloud: () => Promise<void>;
  onDeleteStudentFromCloud: () => Promise<void>;
  onNavigate: (pageId: PageId) => void;
}

type InputTab = 'interactive' | 'spreadsheet';
type DraftFilter = 'all' | 'handwritten' | 'errors' | 'in_progress' | 'outside';

const QUICK_CREDIT_GRADES = ['A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'F', '/'] as const;
const QUICK_ZERO_GRADES = ['S', 'U', '/'] as const;

export function StudentCheckPage({
  bundle,
  studentSession,
  hasSavedCloudStudentData,
  onConfirmStudentSession,
  onClearStudentSession,
  onSaveStudentToCloud,
  onDeleteStudentFromCloud,
  onNavigate,
}: StudentCheckPageProps) {
  const { user } = useFirebaseAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<InputTab>('interactive');
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSavingCloud, setIsSavingCloud] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  // Interactive checklist state (synced from existing session if present)
  const [gradeMap, setGradeMap] = useState<Record<string, string>>(() => {
    if (!studentSession) return {};
    const map: Record<string, string> = {};
    for (const rec of studentSession.records) {
      if (rec.matchStatus === 'in_curriculum' && rec.grade) {
        map[courseCodeComparisonKey(rec.courseCode)] = rec.grade;
      }
    }
    return map;
  });

  const [externalCourses, setExternalCourses] = useState<StudentCourseRecord[]>(
    () => {
      if (!studentSession) return [];
      return studentSession.records.filter(
        (rec) => rec.matchStatus === 'outside_curriculum',
      );
    },
  );

  // Reviewable draft state before confirming session
  const [draft, setDraft] = useState<StudentImportDraft | null>(null);
  const [draftSearch, setDraftSearch] = useState('');
  const [draftFilter, setDraftFilter] = useState<DraftFilter>('all');
  const [confirmFeedback, setConfirmFeedback] = useState<string | null>(null);

  const publishedCourses = bundle.courses;

  const curriculumCategoryCounts = useMemo(() => {
    const counts = new Map<CourseCategory, number>();
    for (const cat of COURSE_CATEGORIES) {
      counts.set(cat.id, 0);
    }
    for (const c of publishedCourses) {
      if (c.active === false) continue;
      counts.set(c.category, (counts.get(c.category) ?? 0) + 1);
    }
    return counts;
  }, [publishedCourses]);

  const missingCurriculumCategories = useMemo(
    () =>
      COURSE_CATEGORIES.filter(
        (cat) => (curriculumCategoryCounts.get(cat.id) ?? 0) === 0,
      ),
    [curriculumCategoryCounts],
  );

  const validationIssues = useMemo(() => {
    if (!draft) return [];
    return validateStudentRecords(draft.rows, publishedCourses);
  }, [draft, publishedCourses]);

  const hasErrors = validationIssues.some((i) => i.severity === 'error');

  const errorRowIds = useMemo(() => {
    return new Set(
      validationIssues
        .filter((i) => i.severity === 'error' && i.rowId)
        .map((i) => i.rowId as string),
    );
  }, [validationIssues]);

  const draftSummary = useMemo(() => {
    if (!draft) return null;
    return summarizeStudentRecords(draft.rows);
  }, [draft]);

  const liveSessionRecords = useMemo(() => {
    if (!studentSession) return [];
    return studentSession.records.map((rec) =>
      matchStudentRecordToCurriculum(rec, publishedCourses),
    );
  }, [studentSession, publishedCourses]);

  const sessionSummary = useMemo(() => {
    if (!studentSession) return null;
    return summarizeStudentRecords(liveSessionRecords);
  }, [studentSession, liveSessionRecords]);

  const completionResult = useMemo(() => {
    if (!studentSession) return null;
    return evaluateCourseCompletion(
      publishedCourses,
      liveSessionRecords,
      bundle.degreePlan,
    );
  }, [publishedCourses, studentSession, liveSessionRecords, bundle.degreePlan]);

  const handwrittenTotalCount = useMemo(() => {
    if (!draft) return 0;
    return draft.rows.filter((r) => r.needsHandwrittenInput).length;
  }, [draft]);

  const handwrittenPendingCount = useMemo(() => {
    if (!draft) return 0;
    return draft.rows.filter(
      (r) => r.needsHandwrittenInput && !normalizeStudentGrade(r.grade),
    ).length;
  }, [draft]);

  const filteredDraftRows = useMemo(() => {
    if (!draft) return [];
    const q = draftSearch.trim().toLowerCase();
    return draft.rows.filter((row) => {
      if (draftFilter === 'handwritten' && !row.needsHandwrittenInput) {
        return false;
      }
      if (draftFilter === 'errors' && !errorRowIds.has(row.id)) return false;
      if (
        draftFilter === 'in_progress' &&
        normalizeStudentGrade(row.grade) !== '/'
      ) {
        return false;
      }
      if (
        draftFilter === 'outside' &&
        row.matchStatus !== 'outside_curriculum'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        row.courseCode.toLowerCase().includes(q) ||
        row.courseTitle.toLowerCase().includes(q)
      );
    });
  }, [draft, draftSearch, draftFilter, errorRowIds]);

  const handleChangeInteractiveGrade = (courseCode: string, grade: string) => {
    const key = courseCodeComparisonKey(courseCode);
    setGradeMap((prev) => {
      const next = { ...prev };
      if (!grade) {
        delete next[key];
      } else {
        next[key] = normalizeStudentGrade(grade);
      }
      return next;
    });
  };

  const handleReviewInteractive = () => {
    setParseError(null);
    setConfirmFeedback(null);

    const rows: StudentCourseRecord[] = [];
    for (const course of publishedCourses) {
      const key = courseCodeComparisonKey(course.courseCode);
      const selectedGrade = normalizeStudentGrade(gradeMap[key] ?? '');
      if (!selectedGrade) continue;

      rows.push({
        id: crypto.randomUUID(),
        courseCode: course.courseCode,
        courseTitle: course.courseTitle,
        credits: course.credits,
        rawGrade: selectedGrade,
        grade: selectedGrade,
        matchStatus: 'in_curriculum',
        matchedCategory: course.category,
        isZeroCreditRequirement: course.isZeroCreditRequirement,
        sourceType: 'interactive',
      });
    }

    for (const ext of externalCourses) {
      rows.push(
        matchStudentRecordToCurriculum(
          {
            ...ext,
            grade: normalizeStudentGrade(ext.grade),
          },
          publishedCourses,
        ),
      );
    }

    setDraft({
      sourceFileName: 'กรอกเกรดผ่านแบบฟอร์มหน้าเว็บ (หลักสูตร 2566)',
      sourceFormat: 'interactive',
      importedAt: new Date().toISOString(),
      rows,
      skippedBlankCount: 0,
      parserNotices: [
        'ข้อมูลถูกประมวลผลเฉพาะในหน่วยความจำของเบราว์เซอร์ ไม่มีการบันทึกไฟล์หรือข้อมูลส่วนบุคคลขึ้นเซิร์ฟเวอร์',
      ],
    });
  };

  const processUploadedFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    const isPdf = lower.endsWith('.pdf');
    const isImage =
      lower.endsWith('.png') ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      lower.endsWith('.webp');
    const isSpreadsheet =
      lower.endsWith('.xlsx') ||
      lower.endsWith('.xls') ||
      lower.endsWith('.csv');

    if (!isPdf && !isImage && !isSpreadsheet) {
      setParseError(
        'รองรับเฉพาะไฟล์ PDF (.pdf), รูปภาพผลการเรียน (.png, .jpg), Excel (.xlsx, .xls) หรือ CSV (.csv) เท่านั้น',
      );
      return;
    }

    setIsLoading(true);
    setParseError(null);
    setConfirmFeedback(null);

    try {
      const parsedDraft = isPdf
        ? await parseStudentResultsPdf(file, publishedCourses)
        : isImage
          ? await parseStudentResultsImageFile(file, publishedCourses)
          : await parseStudentResultsSpreadsheet(file, publishedCourses);
      setDraftFilter('all');
      setDraftSearch('');
      setDraft(parsedDraft);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'ไม่สามารถอ่านไฟล์ผลการเรียนได้ กรุณาตรวจสอบรูปแบบไฟล์';
      setParseError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileInput = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await processUploadedFile(file);
  };

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    await processUploadedFile(file);
  };

  const updateDraftRow = (
    rowId: string,
    patch: Partial<StudentCourseRecord>,
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rows: prev.rows.map((row) => {
          if (row.id !== rowId) return row;
          const updated: StudentCourseRecord = {
            ...row,
            ...patch,
          };
          if (patch.grade !== undefined) {
            updated.rawGrade = patch.grade;
            updated.grade = normalizeStudentGrade(patch.grade);
          }
          if (
            patch.courseCode !== undefined ||
            patch.credits !== undefined
          ) {
            return matchStudentRecordToCurriculum(updated, publishedCourses);
          }
          return updated;
        }),
      };
    });
  };

  const removeDraftRow = (rowId: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rows: prev.rows.filter((r) => r.id !== rowId),
      };
    });
  };

  const addDraftRow = () => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rows: [...prev.rows, createEmptyStudentRecord()],
      };
    });
  };

  const handleDeduplicateLatest = () => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rows: deduplicateStudentRecordsLatest(prev.rows),
        parserNotices: [
          ...prev.parserNotices,
          'รวมรายการรหัสวิชาซ้ำโดยเก็บเฉพาะแถวล่าสุดตามกติกาแล้ว',
        ],
      };
    });
  };

  const handleConfirmDraft = () => {
    if (!draft || hasErrors) return;

    const cleanedRecords = draft.rows.map((row) => {
      const {
        needsHandwrittenInput: _nh,
        handwrittenPreviewUrl: _hp,
        pdfPageNumber: _pp,
        ...cleanRow
      } = row;
      const normalized = matchStudentRecordToCurriculum(
        {
          ...cleanRow,
          courseCode: normalizeCourseCode(row.courseCode),
          courseTitle: row.courseTitle.trim() || 'รายวิชานอกตารางหลักสูตร',
          grade: normalizeStudentGrade(row.grade),
          rawGrade: normalizeStudentGrade(row.grade),
        },
        publishedCourses,
      );
      return normalized;
    });

    // Keep interactive state in sync with confirmed records
    const nextMap: Record<string, string> = {};
    const nextExternal: StudentCourseRecord[] = [];
    for (const rec of cleanedRecords) {
      if (rec.matchStatus === 'in_curriculum') {
        nextMap[courseCodeComparisonKey(rec.courseCode)] = rec.grade;
      } else {
        nextExternal.push(rec);
      }
    }
    setGradeMap(nextMap);
    setExternalCourses(nextExternal);

    onConfirmStudentSession(cleanedRecords, draft.sourceFileName);
    setDraft(null);
    setConfirmFeedback(
      `ตรวจสอบและยืนยันผลการเรียนเรียบร้อยแล้ว (${cleanedRecords.length} รายวิชา ในหน่วยความจำเบราว์เซอร์)`,
    );
  };

  const handleEditConfirmedSession = () => {
    if (!studentSession) return;
    setConfirmFeedback(null);
    setDraft({
      sourceFileName: studentSession.sourceName,
      sourceFormat: 'interactive',
      importedAt: new Date().toISOString(),
      rows: liveSessionRecords.map((r) => ({ ...r })),
      skippedBlankCount: 0,
      parserNotices: [
        'โหลดรายการผลการเรียนที่ยืนยันไว้ในหน่วยความจำขึ้นมาแก้ไข',
      ],
    });
  };

  const handleMergeDraftToChecklist = () => {
    if (!draft) return;
    const nextMap: Record<string, string> = {};
    const nextExternal: StudentCourseRecord[] = [];
    const seenExt = new Set<string>();

    for (const row of draft.rows) {
      const {
        needsHandwrittenInput: _nh,
        handwrittenPreviewUrl: _hp,
        pdfPageNumber: _pp,
        ...cleanRow
      } = row;
      const normalized = matchStudentRecordToCurriculum(
        {
          ...cleanRow,
          courseCode: normalizeCourseCode(row.courseCode),
          grade: normalizeStudentGrade(row.grade),
        },
        publishedCourses,
      );
      if (!normalized.courseCode || !normalized.grade) continue;
      if (normalized.matchStatus === 'in_curriculum') {
        nextMap[courseCodeComparisonKey(normalized.courseCode)] =
          normalized.grade;
      } else {
        const key = courseCodeComparisonKey(normalized.courseCode);
        if (!seenExt.has(key)) {
          seenExt.add(key);
          nextExternal.push(normalized);
        }
      }
    }

    setGradeMap(nextMap);
    setExternalCourses(nextExternal);
    setDraft(null);
    setActiveTab('interactive');
    setConfirmFeedback(
      `นำข้อมูลจากไฟล์มาเติมในรายการหลักสูตร 2566 แล้ว (${Object.keys(nextMap).length} วิชาในหลักสูตร · ${nextExternal.length} วิชานอกหลักสูตร) สามารถเลือกเกรดหรือกด / เพิ่มเติมได้ทันที`,
    );
  };

  const handleClearAllStudentData = () => {
    setGradeMap({});
    setExternalCourses([]);
    setDraft(null);
    setConfirmFeedback(null);
    setParseError(null);
    onClearStudentSession();
  };

  return (
    <div className="space-y-6">
      {/* Header & scope card */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-blue-900">
              {V1_CURRICULUM_SCOPE.scopeSummary} · โมดูล 3–6: นำเข้าผลการเรียน คำนวณครบหลักสูตร แผน Degree Plan และบันทึกส่วนตัวปลอดภัย
            </p>
            <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 text-balance">
              ตรวจสอบผลการเรียนและคำนวณครบหลักสูตร
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
              กรอกเกรดล่าสุดตามตารางหลักสูตรปีการศึกษา 2566 หรืออัปโหลดไฟล์ PDF / Excel / CSV
              เพื่อตรวจสอบเกณฑ์ครบหลักสูตร 132 หน่วยกิต พร้อมจับคู่รายวิชาที่เหลือเข้าสู่ภาคการศึกษาตาม Degree Plan (รุ่น 1/2 แผนปกติ)
            </p>
          </div>
        </div>

        {/* Privacy & curriculum dependency bar */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          <div className="bg-slate-50 border border-slate-200 rounded-md px-4 py-3 flex items-start gap-2.5 text-xs text-slate-700">
            <ShieldCheck
              className="w-4 h-4 text-blue-900 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="font-semibold text-slate-900">
                ประมวลผลในเบราว์เซอร์เท่านั้น (ไม่มีการเก็บไฟล์ดิบหรือข้อมูลส่วนบุคคล)
              </p>
              <p className="leading-relaxed">
                ระบบไม่บันทึกชื่อ-รหัสนักศึกษา ไม่อัปโหลดไฟล์ต้นฉบับขึ้นเซิร์ฟเวอร์
                และเก็บผลลัพธ์เฉพาะในหน่วยความจำระหว่างการใช้งานหน้านี้
              </p>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-md px-4 py-3 flex items-start justify-between gap-3 text-xs text-slate-700">
            <div className="flex items-start gap-2.5">
              <Info
                className="w-4 h-4 text-blue-900 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-semibold text-slate-900">
                  ข้อมูลหลักสูตรอ้างอิง:{' '}
                  {publishedCourses.length === 0 ? (
                    <span className="text-amber-800">
                      ยังไม่พบข้อมูลหลักสูตรที่เผยแพร่
                    </span>
                  ) : missingCurriculumCategories.length > 0 ? (
                    <span className="text-amber-800">
                      ยังไม่ครบทุกหมวด ({publishedCourses.length} รายวิชา)
                    </span>
                  ) : (
                    <span className="text-emerald-800">
                      พร้อมใช้งานครบ 5 หมวด ({publishedCourses.length} รายวิชา)
                    </span>
                  )}
                </p>
                {publishedCourses.length > 0 ? (
                  <>
                    <p className="leading-relaxed text-slate-600 tabular-nums">
                      ศึกษาทั่วไป {curriculumCategoryCounts.get('general_education') ?? 0} ·{' '}
                      วิชาแกน {curriculumCategoryCounts.get('core') ?? 0} ·{' '}
                      เอกบังคับ {curriculumCategoryCounts.get('major_required') ?? 0} ·{' '}
                      เอกเลือก {curriculumCategoryCounts.get('major_elective') ?? 0} ·{' '}
                      เลือกเสรี {curriculumCategoryCounts.get('free_elective') ?? 0} (v
                      {bundle.coursesVersion})
                    </p>
                    <p
                      className={`leading-relaxed tabular-nums ${
                        bundle.degreePlan.length > 0
                          ? 'text-slate-600'
                          : 'text-amber-800 font-medium'
                      }`}
                    >
                      Degree Plan รุ่น 1/2 แผนปกติ:{' '}
                      {bundle.degreePlan.length > 0
                        ? `พร้อมใช้งาน (${bundle.degreePlan.length} รายการ · v${bundle.degreePlanVersion})`
                        : 'ยังไม่ได้เผยแพร่ (กรุณานำเข้าหน้า 11–17 เพื่อจับคู่ภาคการศึกษา)'}
                    </p>
                    {missingCurriculumCategories.length > 0 && (
                      <p className="leading-relaxed text-amber-800 font-medium">
                        ไม่พบรายวิชาใน:{' '}
                        {missingCurriculumCategories
                          .map((c) => c.labelTh)
                          .join(', ')}{' '}
                        — กรุณาตรวจสอบช่วงหน้า PDF (หน้า 5–10) และเผยแพร่ใหม่
                      </p>
                    )}
                  </>
                ) : (
                  <p className="leading-relaxed">
                    กรุณานำเข้าและเผยแพร่รายวิชาหลักสูตร 2566 ในหน้า &ldquo;ข้อมูลหลักสูตร&rdquo; ก่อนเพื่อจับคู่รายวิชาอัตโนมัติ
                  </p>
                )}
              </div>
            </div>
            {(publishedCourses.length === 0 ||
              missingCurriculumCategories.length > 0 ||
              bundle.degreePlan.length === 0) && (
              <button
                type="button"
                onClick={() => onNavigate('curriculum')}
                className="px-2.5 py-1.5 rounded bg-blue-950 text-white font-medium hover:bg-blue-900 whitespace-nowrap shrink-0 print:hidden"
              >
                {publishedCourses.length === 0
                  ? 'ไปข้อมูลหลักสูตร'
                  : bundle.degreePlan.length === 0 &&
                      missingCurriculumCategories.length === 0
                    ? 'เพิ่ม Degree Plan'
                    : 'แก้ไขข้อมูลหลักสูตร'}
              </button>
            )}
          </div>
        </div>
      </div>

      {confirmFeedback && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 rounded-md px-4 py-3 text-sm text-emerald-900 flex items-center gap-2"
        >
          <Check className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>{confirmFeedback}</span>
        </div>
      )}

      {parseError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-md px-4 py-3 text-sm text-red-900 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
          <span>{parseError}</span>
        </div>
      )}

      {/* Confirmed Session + Module 4 Completion Audit Results */}
      {studentSession && !draft && sessionSummary && completionResult && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className="w-4 h-4 text-emerald-700 shrink-0"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-slate-900">
                  ใช้ข้อมูลผลการเรียนที่ยืนยันแล้ว ({sessionSummary.totalRows} รายวิชา)
                </p>
              </div>
              <p className="text-xs text-slate-600">
                แหล่งข้อมูล: {studentSession.sourceName} · ยืนยันเมื่อ{' '}
                {formatThaiBuddhistDateTime(studentSession.confirmedAt)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
              {user && (
                <button
                  type="button"
                  disabled={isSavingCloud}
                  onClick={() => {
                    setIsSavingCloud(true);
                    setParseError(null);
                    void onSaveStudentToCloud()
                      .then(() => {
                        setConfirmFeedback(
                          'บันทึกเฉพาะรหัสวิชาและเกรดที่ยืนยันแล้วลงบัญชี Cloud Firestore ส่วนตัวเรียบร้อยแล้ว (ไม่มีการอัปโหลดไฟล์ PDF/Excel ต้นฉบับ)',
                        );
                      })
                      .catch((err) => {
                        setParseError(
                          err instanceof Error
                            ? err.message
                            : 'ไม่สามารถบันทึกผลการเรียนลงบัญชีได้',
                        );
                      })
                      .finally(() => setIsSavingCloud(false));
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-md text-xs font-semibold bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isSavingCloud
                      ? 'กำลังบันทึก...'
                      : hasSavedCloudStudentData
                        ? 'อัปเดตผลในบัญชีของฉัน'
                        : 'บันทึกผลลงบัญชีของฉัน'}
                  </span>
                </button>
              )}
              {user && hasSavedCloudStudentData && (
                <button
                  type="button"
                  disabled={isSavingCloud}
                  onClick={() => {
                    setIsSavingCloud(true);
                    setParseError(null);
                    void onDeleteStudentFromCloud()
                      .then(() => {
                        setConfirmFeedback(
                          'ลบข้อมูลผลการเรียนที่บันทึกไว้ในบัญชี Cloud Firestore ของคุณเรียบร้อยแล้ว',
                        );
                      })
                      .catch((err) => {
                        setParseError(
                          err instanceof Error
                            ? err.message
                            : 'ไม่สามารถลบข้อมูลในบัญชีได้',
                        );
                      })
                      .finally(() => setIsSavingCloud(false));
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-md text-xs font-medium bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ลบข้อมูลในบัญชี</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  exportCompletionAuditWorkbook(
                    completionResult,
                    liveSessionRecords,
                    studentSession.sourceName,
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-md text-xs font-semibold bg-blue-950 text-white hover:bg-blue-900 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ส่งออกรายงาน (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-md text-xs font-medium bg-white text-slate-800 border border-slate-300 hover:bg-slate-50 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>พิมพ์ / บันทึก PDF</span>
              </button>
              <button
                type="button"
                onClick={handleEditConfirmedSession}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-md text-xs font-medium bg-white text-slate-800 border border-slate-300 hover:bg-slate-50 whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                <span>แก้ไขรายการในตาราง</span>
              </button>
              <button
                type="button"
                onClick={handleClearAllStudentData}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-md text-xs font-medium bg-white text-red-700 border border-red-200 hover:bg-red-50 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ล้างผลการเรียนออกจากหน่วยความจำ</span>
              </button>
            </div>
          </div>

          <CompletionAuditPanel
            result={completionResult}
            onNavigateToCurriculum={() => onNavigate('curriculum')}
          />

          <details className="bg-white border border-slate-200 rounded-lg">
            <summary className="px-6 py-4 text-sm font-semibold text-slate-900 cursor-pointer select-none hover:bg-slate-50 rounded-lg">
              ดูรายการผลการเรียนทั้งหมดที่นำเข้า ({sessionSummary.totalRows} รายวิชา)
            </summary>
            <div className="border-t border-slate-200 p-4">
              <div className="overflow-x-auto border border-slate-200 rounded-md max-h-80">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">รหัสวิชา</th>
                      <th className="py-2.5 px-3 font-semibold">ชื่อรายวิชา</th>
                      <th className="py-2.5 px-3 font-semibold text-right">หน่วยกิต</th>
                      <th className="py-2.5 px-3 font-semibold">สถานะในหลักสูตร 2566</th>
                      <th className="py-2.5 px-3 font-semibold">เกรด / สถานะผลการเรียน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {liveSessionRecords.map((rec) => {
                      const kind = evaluateGradeKind(rec.grade, rec.credits);
                      return (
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
                          <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                            {rec.matchStatus === 'in_curriculum' &&
                            rec.matchedCategory
                              ? CATEGORY_LABEL_MAP[rec.matchedCategory]
                              : 'นอกหลักสูตร (เลือกเสรีภายนอก)'}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 font-medium ${
                                kind === 'passed'
                                  ? 'text-emerald-800'
                                  : kind === 'failed'
                                    ? 'text-red-700'
                                    : kind === 'in_progress'
                                      ? 'text-blue-900'
                                      : 'text-slate-700'
                              }`}
                            >
                              {kind === 'passed' && (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              )}
                              {kind === 'failed' && (
                                <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              )}
                              {kind === 'in_progress' && (
                                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              )}
                              <span>{getGradeStatusLabelTh(rec.grade, rec.credits)}</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        </div>
      )}

      {/* Input Workspace (Interactive Checklist or Spreadsheet Upload) */}
      {!draft && (
        <section
          aria-labelledby="student-input-section-heading"
          className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 print:hidden"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3
                id="student-input-section-heading"
                className="text-base font-semibold text-slate-900"
              >
                เลือกวิธีกรอกหรือนำเข้าผลการเรียน
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                กรอกเฉพาะเกรดล่าสุดของแต่ละรายวิชา ใช้{' '}
                <code className="px-1 py-0.5 bg-slate-100 rounded text-slate-900 font-semibold">
                  /
                </code>{' '}
                สำหรับวิชาที่กำลังเรียนอยู่เทอมนี้ (ไม่ต้องสนใจไฮไลต์สีฟ้าในเอกสารเดิม)
              </p>
            </div>

            {/* Method switcher tabs */}
            <div
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start"
              role="tablist"
              aria-label="วิธีนำเข้าผลการเรียน"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'interactive'}
                onClick={() => setActiveTab('interactive')}
                className={`px-3.5 py-2 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                  activeTab === 'interactive'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                กรอกเกรดตามหลักสูตร 2566
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'spreadsheet'}
                onClick={() => setActiveTab('spreadsheet')}
                className={`px-3.5 py-2 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                  activeTab === 'spreadsheet'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                อัปโหลดไฟล์ (PDF / Excel / CSV)
              </button>
            </div>
          </div>

          {activeTab === 'interactive' ? (
            <CurriculumGradeChecklist
              publishedCourses={publishedCourses}
              gradeMap={gradeMap}
              externalCourses={externalCourses}
              onChangeGrade={handleChangeInteractiveGrade}
              onAddExternalCourse={(course) =>
                setExternalCourses((prev) => [...prev, course])
              }
              onRemoveExternalCourse={(id) =>
                setExternalCourses((prev) => prev.filter((c) => c.id !== id))
              }
              onResetAll={() => {
                setGradeMap({});
                setExternalCourses([]);
              }}
              onReviewAndValidate={handleReviewInteractive}
            />
          ) : (
            <div className="space-y-4">
              {/* Template downloads */}
              <div className="bg-slate-50 border border-slate-200 rounded-md p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="space-y-0.5 text-xs text-slate-700">
                  <p className="font-semibold text-slate-900">
                    ยังไม่มีไฟล์ Excel/CSV? ดาวน์โหลดแม่แบบไปกรอกเกรดได้เลย
                  </p>
                  <p>
                    รองรับคอลัมน์{' '}
                    <span className="font-medium text-slate-900">
                      รหัสวิชา, ชื่อรายวิชา, หน่วยกิต, เกรด
                    </span>{' '}
                    (รายวิชาที่เว้นช่องเกรดว่างไว้จะถูกข้ามอัตโนมัติเมื่ออัปโหลด)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {publishedCourses.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadStudentCurriculumChecklistCsv(publishedCourses)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-md text-xs font-medium bg-white text-blue-950 border border-slate-300 hover:bg-slate-100 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>แม่แบบรายวิชาหลักสูตร 2566 (.csv)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={downloadStudentBlankTemplateCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-md text-xs font-medium bg-white text-slate-700 border border-slate-300 hover:bg-slate-100 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>แม่แบบตัวอย่าง (.csv)</span>
                  </button>
                </div>
              </div>

              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-lg p-8 sm:p-10 text-center space-y-4 transition-colors ${
                  isDragging
                    ? 'border-blue-900 bg-blue-50/40'
                    : 'border-slate-300 bg-slate-50/60'
                }`}
              >
                <div
                  className="w-12 h-12 rounded-lg bg-slate-200/80 text-blue-950 flex items-center justify-center mx-auto"
                  aria-hidden="true"
                >
                  <FileSpreadsheet className="w-6 h-6" />
                </div>

                <div className="space-y-1.5 max-w-lg mx-auto">
                  <p className="text-sm font-semibold text-slate-900">
                    ลากไฟล์ PDF (.pdf), รูปภาพ (.png / .jpg), Excel (.xlsx / .xls) หรือ CSV (.csv) มาวางที่นี่
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    รองรับทั้งไฟล์ PDF แบบตารางหลักสูตร, ไฟล์ PDF ที่บันทึกจากภาพหน้าจอตารางเกรด (ระบบจะอ่านด้วย OCR ในเบราว์เซอร์ให้อัตโนมัติ),
                    รูปภาพ และไฟล์ Excel/CSV · ประมวลผลเฉพาะในเบราว์เซอร์ของคุณ
                  </p>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    หากไฟล์ PDF มีลายมือเขียนหรือภาพตารางที่ไม่ชัด ระบบจะตัดภาพแถว/ช่องเกรดมาให้กดเลือกเทียบในตารางทันทีโดยไม่มีค่าใช้จ่าย
                  </p>
                </div>

                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.csv"
                    onChange={handleFileInput}
                    className="sr-only"
                    aria-label="เลือกไฟล์ผลการเรียน PDF, รูปภาพ, Excel หรือ CSV"
                  />
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] rounded-md text-sm font-semibold bg-blue-950 text-white hover:bg-blue-900 disabled:opacity-50 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
                  >
                    <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {isLoading
                        ? 'กำลังอ่านและสกัดผลการเรียน...'
                        : 'เลือกไฟล์ผลการเรียน (.pdf / รูปภาพ / .xlsx / .csv)'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Reviewable & Editable Student Import Draft */}
      {draft && draftSummary && (
        <section
          aria-labelledby="student-draft-review-heading"
          className="bg-white border border-slate-200 rounded-lg p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3
                id="student-draft-review-heading"
                className="text-base font-semibold text-slate-900"
              >
                ตรวจสอบความถูกต้องผลการเรียนก่อนยืนยัน ({draft.rows.length} รายวิชา)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                แหล่งข้อมูล: {draft.sourceFileName} · ในหลักสูตร{' '}
                <span className="tabular-nums font-medium text-slate-700">
                  {draftSummary.inCurriculumCount}
                </span>{' '}
                วิชา · นอกหลักสูตร{' '}
                <span className="tabular-nums font-medium text-slate-700">
                  {draftSummary.outsideCurriculumCount}
                </span>{' '}
                วิชา · กำลังเรียน (/){' '}
                <span className="tabular-nums font-medium text-blue-900">
                  {draftSummary.inProgressCount}
                </span>{' '}
                วิชา
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {publishedCourses.length > 0 && draft.sourceFormat !== 'interactive' && (
                <button
                  type="button"
                  onClick={handleMergeDraftToChecklist}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-md text-xs font-medium bg-white border border-blue-900/30 text-blue-950 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>นำไปกรอกเพิ่มในรายการหลักสูตร 2566</span>
                </button>
              )}
              <button
                type="button"
                onClick={addDraftRow}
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
                กลับไปแก้ไขต้นทาง
              </button>
              <button
                type="button"
                disabled={hasErrors}
                onClick={handleConfirmDraft}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 min-h-[36px] rounded-md text-xs font-semibold bg-blue-950 text-white hover:bg-blue-900 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ยืนยันชุดข้อมูลผลการเรียน</span>
              </button>
            </div>
          </div>

          <StudentValidationSummaryPanel
            issues={validationIssues}
            rowCount={draft.rows.length}
            parserNotices={draft.parserNotices}
            hasDuplicates={draftSummary.duplicateCourseKeys.length > 0}
            onDeduplicateLatest={handleDeduplicateLatest}
            handwrittenTotalCount={handwrittenTotalCount}
            handwrittenPendingCount={handwrittenPendingCount}
            handwrittenPages={draft.pdfHandwrittenPages}
            onFilterHandwritten={() => setDraftFilter('handwritten')}
          />

          {/* Draft filters */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={draftSearch}
                onChange={(e) => setDraftSearch(e.target.value)}
                placeholder="ค้นหารหัสวิชาหรือชื่อรายวิชาในตารางตรวจสอบ..."
                aria-label="ค้นหารายวิชาในตารางตรวจสอบ"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
              />
            </div>
            <select
              value={draftFilter}
              onChange={(e) => setDraftFilter(e.target.value as DraftFilter)}
              aria-label="กรองรายการผลการเรียน"
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
            >
              <option value="all">ทั้งหมด ({draft.rows.length})</option>
              {handwrittenTotalCount > 0 && (
                <option value="handwritten">
                  ช่องลายมือจาก PDF ({handwrittenTotalCount})
                </option>
              )}
              <option value="errors">
                เฉพาะแถวที่พบข้อผิดพลาด ({errorRowIds.size})
              </option>
              <option value="in_progress">
                กำลังเรียนอยู่ / ({draftSummary.inProgressCount})
              </option>
              <option value="outside">
                รายวิชานอกหลักสูตร ({draftSummary.outsideCurriculumCount})
              </option>
            </select>
          </div>

          {/* Editable review table */}
          <div className="overflow-x-auto border border-slate-200 rounded-md max-h-[540px]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-2.5 font-semibold w-10 text-right">#</th>
                  <th className="py-2.5 px-2.5 font-semibold min-w-[115px]">รหัสวิชา</th>
                  <th className="py-2.5 px-2.5 font-semibold min-w-[200px]">ชื่อรายวิชา</th>
                  <th className="py-2.5 px-2.5 font-semibold w-20 text-right">หน่วยกิต</th>
                  <th className="py-2.5 px-2.5 font-semibold min-w-[250px]">เกรดล่าสุด / ภาพช่องลายมือ</th>
                  <th className="py-2.5 px-2.5 font-semibold min-w-[170px]">การจับคู่หลักสูตร</th>
                  <th className="py-2.5 px-2.5 font-semibold w-14 text-center">ลบ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDraftRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-500">
                      ไม่พบรายการที่ตรงกับตัวกรอง
                    </td>
                  </tr>
                ) : (
                  filteredDraftRows.map((row) => {
                    const rowIndex = draft.rows.findIndex((r) => r.id === row.id);
                    const hasRowError = errorRowIds.has(row.id);
                    const isKnownGrade = ALL_VALID_GRADES.includes(
                      row.grade as (typeof ALL_VALID_GRADES)[number],
                    );

                    return (
                      <tr
                        key={row.id}
                        className={hasRowError ? 'bg-red-50/70' : 'hover:bg-slate-50'}
                      >
                        <td className="py-1.5 px-2.5 text-right text-slate-500 tabular-nums">
                          {rowIndex + 1}
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={row.courseCode}
                            onChange={(e) =>
                              updateDraftRow(row.id, {
                                courseCode: e.target.value,
                              })
                            }
                            aria-label={`รหัสวิชาแถวที่ ${rowIndex + 1}`}
                            placeholder="เช่น EPT 103"
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-slate-900 font-medium"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={row.courseTitle}
                            disabled={row.matchStatus === 'in_curriculum'}
                            onChange={(e) =>
                              updateDraftRow(row.id, {
                                courseTitle: e.target.value,
                              })
                            }
                            aria-label={`ชื่อรายวิชาแถวที่ ${rowIndex + 1}`}
                            placeholder="ชื่อรายวิชา"
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-slate-900 disabled:bg-slate-50 disabled:text-slate-700"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="number"
                            min={0}
                            max={12}
                            disabled={row.matchStatus === 'in_curriculum'}
                            value={Number.isNaN(row.credits) ? '' : row.credits}
                            onChange={(e) =>
                              updateDraftRow(row.id, {
                                credits:
                                  e.target.value === ''
                                    ? NaN
                                    : Number(e.target.value),
                              })
                            }
                            aria-label={`หน่วยกิตแถวที่ ${rowIndex + 1}`}
                            className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-right text-slate-900 tabular-nums disabled:bg-slate-50 disabled:text-slate-700"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2">
                              {row.handwrittenPreviewUrl && (
                                <div className="shrink-0 flex flex-col items-center">
                                  <img
                                    src={row.handwrittenPreviewUrl}
                                    alt={`ภาพอ้างอิงผลการเรียนวิชา ${row.courseCode}`}
                                    className="h-9 w-auto max-w-[200px] rounded border border-amber-300 bg-white object-contain"
                                  />
                                  {row.pdfPageNumber && (
                                    <span className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                                      หน้า {row.pdfPageNumber}
                                    </span>
                                  )}
                                </div>
                              )}
                              <select
                                value={isKnownGrade ? row.grade : row.grade === '' ? '' : '__custom__'}
                                onChange={(e) => {
                                  if (e.target.value !== '__custom__') {
                                    updateDraftRow(row.id, {
                                      grade: e.target.value,
                                    });
                                  }
                                }}
                                aria-label={`เกรดแถวที่ ${rowIndex + 1}`}
                                className="w-full min-w-[115px] px-2 py-1 border border-slate-300 rounded bg-white text-slate-900 font-medium"
                              >
                                <option value="">— เลือกเกรด —</option>
                                {!isKnownGrade && row.grade && (
                                  <option value="__custom__">
                                    ไม่รู้จัก: {row.rawGrade || row.grade}
                                  </option>
                                )}
                                {ALL_VALID_GRADES.map((g) => (
                                  <option key={g} value={g}>
                                    {g === '/'
                                      ? '/ (กำลังเรียนอยู่)'
                                      : g === 'S'
                                        ? 'S (ผ่าน 0 หน่วยกิต)'
                                        : g === 'U'
                                          ? 'U (ไม่ผ่าน 0 หน่วยกิต)'
                                          : g}
                                  </option>
                                ))}
                              </select>
                            </div>

                            {row.needsHandwrittenInput && (
                              <div
                                className="flex flex-wrap gap-1"
                                role="group"
                                aria-label={`เลือกเกรดด่วนวิชา ${row.courseCode}`}
                              >
                                {(row.credits === 0
                                  ? QUICK_ZERO_GRADES
                                  : QUICK_CREDIT_GRADES
                                ).map((g) => (
                                  <button
                                    key={g}
                                    type="button"
                                    onClick={() =>
                                      updateDraftRow(row.id, { grade: g })
                                    }
                                    className={`px-2 py-0.5 min-h-[24px] rounded border text-[11px] font-semibold transition-colors ${
                                      row.grade === g
                                        ? 'bg-blue-950 text-white border-blue-950'
                                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                    }`}
                                  >
                                    {g}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 px-2 text-xs whitespace-nowrap">
                          {row.matchStatus === 'in_curriculum' &&
                          row.matchedCategory ? (
                            <span className="text-slate-700 font-medium">
                              {CATEGORY_LABEL_MAP[row.matchedCategory]}
                            </span>
                          ) : (
                            <span className="text-amber-900 font-medium">
                              นอกหลักสูตร (เลือกเสรีภายนอก)
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeDraftRow(row.id)}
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
        </section>
      )}
    </div>
  );
}
