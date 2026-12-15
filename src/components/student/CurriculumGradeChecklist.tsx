import { useMemo, useState } from 'react';
import { Check, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import {
  CATEGORY_LABEL_MAP,
  COURSE_CATEGORIES,
  type CourseCategory,
  type CurriculumCourse,
} from '../../types/curriculum';
import type { StudentCourseRecord } from '../../types/student';
import {
  courseCodeComparisonKey,
  isValidCourseCodeFormat,
  normalizeCourseCode,
} from '../../utils/curriculumValidation';
import {
  CREDIT_BEARING_VALID_GRADES,
  ZERO_CREDIT_VALID_GRADES,
  evaluateGradeKind,
  getGradeStatusLabelTh,
  matchStudentRecordToCurriculum,
  normalizeStudentGrade,
} from '../../utils/studentValidation';

interface CurriculumGradeChecklistProps {
  publishedCourses: CurriculumCourse[];
  gradeMap: Record<string, string>;
  externalCourses: StudentCourseRecord[];
  onChangeGrade: (courseCode: string, grade: string) => void;
  onAddExternalCourse: (course: StudentCourseRecord) => void;
  onRemoveExternalCourse: (id: string) => void;
  onResetAll: () => void;
  onReviewAndValidate: () => void;
}

export function CurriculumGradeChecklist({
  publishedCourses,
  gradeMap,
  externalCourses,
  onChangeGrade,
  onAddExternalCourse,
  onRemoveExternalCourse,
  onResetAll,
  onReviewAndValidate,
}: CurriculumGradeChecklistProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CourseCategory | 'all'>(
    'all',
  );

  // Inline form for external / out-of-curriculum Free Elective courses
  const [extCode, setExtCode] = useState('');
  const [extTitle, setExtTitle] = useState('');
  const [extCredits, setExtCredits] = useState<number>(3);
  const [extGrade, setExtGrade] = useState<string>('A');
  const [extError, setExtError] = useState<string | null>(null);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publishedCourses.filter((course) => {
      if (categoryFilter !== 'all' && course.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        course.courseCode.toLowerCase().includes(q) ||
        course.courseTitle.toLowerCase().includes(q)
      );
    });
  }, [publishedCourses, searchQuery, categoryFilter]);

  const stats = useMemo(() => {
    let filledCount = 0;
    let passedCount = 0;
    let inProgressCount = 0;

    for (const course of publishedCourses) {
      const key = courseCodeComparisonKey(course.courseCode);
      const grade = normalizeStudentGrade(gradeMap[key] ?? '');
      if (!grade) continue;
      filledCount += 1;
      const kind = evaluateGradeKind(grade, course.credits);
      if (kind === 'passed') passedCount += 1;
      if (kind === 'in_progress') inProgressCount += 1;
    }

    for (const ext of externalCourses) {
      const grade = normalizeStudentGrade(ext.grade);
      if (!grade) continue;
      filledCount += 1;
      const kind = evaluateGradeKind(grade, ext.credits);
      if (kind === 'passed') passedCount += 1;
      if (kind === 'in_progress') inProgressCount += 1;
    }

    return { filledCount, passedCount, inProgressCount };
  }, [publishedCourses, gradeMap, externalCourses]);

  const handleAddExternal = (event: React.FormEvent) => {
    event.preventDefault();
    setExtError(null);

    const normalizedCode = normalizeCourseCode(extCode);
    if (!normalizedCode || !isValidCourseCodeFormat(normalizedCode)) {
      setExtError('กรุณาระบุรหัสวิชาให้ถูกต้อง (เช่น GE 201 หรือ MK 311)');
      return;
    }

    const compareKey = courseCodeComparisonKey(normalizedCode);
    const inCurriculum = publishedCourses.some(
      (c) => courseCodeComparisonKey(c.courseCode) === compareKey,
    );
    if (inCurriculum) {
      setExtError(
        `รหัสวิชา "${normalizedCode}" มีอยู่ในตารางหลักสูตร 2566 ด้านบนแล้ว กรุณาเลือกเกรดในตารางด้านบนแทน`,
      );
      return;
    }

    const dupExternal = externalCourses.some(
      (c) => courseCodeComparisonKey(c.courseCode) === compareKey,
    );
    if (dupExternal) {
      setExtError(`รหัสวิชา "${normalizedCode}" ถูกเพิ่มไว้ในรายการนอกหลักสูตรแล้ว`);
      return;
    }

    if (Number.isNaN(extCredits) || extCredits < 0 || extCredits > 12) {
      setExtError('หน่วยกิตต้องเป็นตัวเลขระหว่าง 0 ถึง 12');
      return;
    }

    const normalizedGrade = normalizeStudentGrade(extGrade);
    if (evaluateGradeKind(normalizedGrade, extCredits) === 'invalid') {
      setExtError(
        extCredits === 0
          ? 'รายวิชา 0 หน่วยกิต ต้องเลือกเกรด S, U, W, I หรือ /'
          : 'รายวิชามีหน่วยกิต ต้องเลือกเกรด A–F, W, I หรือ /',
      );
      return;
    }

    const newRecord = matchStudentRecordToCurriculum(
      {
        id: crypto.randomUUID(),
        courseCode: normalizedCode,
        courseTitle: extTitle.trim() || 'รายวิชานอกตารางหลักสูตร',
        credits: extCredits,
        rawGrade: normalizedGrade,
        grade: normalizedGrade,
        matchStatus: 'outside_curriculum',
        sourceType: 'interactive',
      },
      publishedCourses,
    );

    onAddExternalCourse(newRecord);
    setExtCode('');
    setExtTitle('');
    setExtCredits(3);
    setExtGrade('A');
  };

  if (publishedCourses.length === 0) {
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-md p-6 text-center space-y-2">
        <p className="text-sm font-semibold text-slate-900">
          ยังไม่มีข้อมูลหลักสูตร 2566 สำหรับสร้างรายการกรอกเกรดอัตโนมัติ
        </p>
        <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
          กรุณานำเข้าและเผยแพร่รายวิชาตามหลักสูตรในหน้า &ldquo;ข้อมูลหลักสูตร&rdquo; ก่อน
          หรือสลับไปใช้แท็บ &ldquo;นำเข้าไฟล์ Excel / CSV&rdquo; เพื่ออัปโหลดไฟล์ผลการเรียนโดยตรง
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Live selection summary & action bar */}
      <div className="bg-slate-50 border border-slate-200 rounded-md p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs sm:text-sm text-slate-700">
          <span>
            เลือกผลการเรียนแล้ว{' '}
            <strong className="text-slate-900 tabular-nums">
              {stats.filledCount}
            </strong>{' '}
            วิชา
          </span>
          <span>
            ผ่านเบื้องต้น{' '}
            <strong className="text-emerald-800 tabular-nums">
              {stats.passedCount}
            </strong>{' '}
            วิชา
          </span>
          <span>
            กำลังเรียนอยู่ (/){' '}
            <strong className="text-blue-900 tabular-nums">
              {stats.inProgressCount}
            </strong>{' '}
            วิชา
          </span>
          <span>
            วิชานอกหลักสูตร{' '}
            <strong className="text-slate-900 tabular-nums">
              {externalCourses.length}
            </strong>{' '}
            วิชา
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={stats.filledCount === 0}
            onClick={onResetAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-md text-xs font-medium bg-white text-slate-700 border border-slate-300 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>ล้างค่าที่เลือก</span>
          </button>
          <button
            type="button"
            disabled={stats.filledCount === 0}
            onClick={onReviewAndValidate}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-md text-xs font-semibold bg-blue-950 text-white hover:bg-blue-900 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>ตรวจสอบและยืนยันรายการ ({stats.filledCount} วิชา)</span>
          </button>
        </div>
      </div>

      {/* Category segmented filter & search */}
      <div className="space-y-3">
        <div
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md"
          role="group"
          aria-label="กรองรายวิชาตามหมวด"
        >
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              categoryFilter === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ทั้งหมด ({publishedCourses.length})
          </button>
          {COURSE_CATEGORIES.map((cat) => {
            const count = publishedCourses.filter(
              (c) => c.category === cat.id,
            ).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  categoryFilter === cat.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat.labelTh} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหารหัสวิชา หรือชื่อรายวิชาในหลักสูตร 2566..."
            aria-label="ค้นหารายวิชาในรายการกรอกเกรด"
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
          />
        </div>
      </div>

      {/* Interactive checklist table */}
      <div className="overflow-x-auto border border-slate-200 rounded-md max-h-[460px]">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 sticky top-0 z-10">
            <tr>
              <th className="py-2.5 px-3 font-semibold whitespace-nowrap">รหัสวิชา</th>
              <th className="py-2.5 px-3 font-semibold min-w-[220px]">ชื่อรายวิชา</th>
              <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                หน่วยกิต
              </th>
              <th className="py-2.5 px-3 font-semibold whitespace-nowrap">หมวดวิชา</th>
              <th className="py-2.5 px-3 font-semibold min-w-[220px]">
                เกรดล่าสุด / สถานะ
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredCourses.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-500">
                  ไม่พบรายวิชาที่ตรงกับคำค้นหา
                </td>
              </tr>
            ) : (
              filteredCourses.map((course) => {
                const key = courseCodeComparisonKey(course.courseCode);
                const selectedGrade = gradeMap[key] ?? '';
                const gradeOptions =
                  course.credits === 0
                    ? ZERO_CREDIT_VALID_GRADES
                    : CREDIT_BEARING_VALID_GRADES;
                const evalKind = evaluateGradeKind(selectedGrade, course.credits);

                return (
                  <tr
                    key={course.id}
                    className={
                      selectedGrade
                        ? 'bg-slate-50/70 hover:bg-slate-100/70'
                        : 'hover:bg-slate-50'
                    }
                  >
                    <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                      {course.courseCode}
                    </td>
                    <td className="py-2 px-3 text-slate-700">
                      {course.courseTitle}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-900 tabular-nums whitespace-nowrap">
                      {course.credits}
                    </td>
                    <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                      {CATEGORY_LABEL_MAP[course.category]}
                    </td>
                    <td className="py-1.5 px-3">
                      <div className="flex items-center gap-2">
                        <select
                          value={selectedGrade}
                          onChange={(e) =>
                            onChangeGrade(course.courseCode, e.target.value)
                          }
                          aria-label={`เกรดวิชา ${course.courseCode}`}
                          className="px-2.5 py-1.5 min-h-[34px] border border-slate-300 rounded bg-white text-slate-900 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
                        >
                          <option value="">— ยังไม่ลงทะเบียน —</option>
                          {gradeOptions.map((g) => (
                            <option key={g} value={g}>
                              {g === '/'
                                ? '/ (กำลังเรียนอยู่)'
                                : g === 'S'
                                  ? 'S (ผ่าน)'
                                  : g === 'U'
                                    ? 'U (ไม่ผ่าน)'
                                    : g}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() =>
                            onChangeGrade(
                              course.courseCode,
                              selectedGrade === '/' ? '' : '/',
                            )
                          }
                          title="ทำเครื่องหมาย / (กำลังเรียนอยู่เทอมนี้)"
                          aria-pressed={selectedGrade === '/'}
                          className={`px-2.5 py-1.5 min-h-[34px] rounded border text-xs font-semibold transition-colors whitespace-nowrap ${
                            selectedGrade === '/'
                              ? 'bg-blue-950 text-white border-blue-950'
                              : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          /
                        </button>

                        {selectedGrade && (
                          <span
                            className={`text-xs font-medium whitespace-nowrap ${
                              evalKind === 'passed'
                                ? 'text-emerald-800'
                                : evalKind === 'failed'
                                  ? 'text-red-700'
                                  : evalKind === 'in_progress'
                                    ? 'text-blue-900'
                                    : 'text-slate-600'
                            }`}
                          >
                            {getGradeStatusLabelTh(selectedGrade, course.credits)}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* External / Free Elective courses outside the fixed 2566 list */}
      <div className="border-t border-slate-200 pt-5 space-y-3">
        <div className="space-y-1">
          <h4 className="text-sm font-semibold text-slate-900">
            เพิ่มรายวิชาเลือกเสรีนอกตารางหลักสูตร (ถ้ามี)
          </h4>
          <p className="text-xs text-slate-600">
            สำหรับรายวิชาที่นักศึกษาลงเรียนจากคณะ/สาขาอื่นในมหาวิทยาลัยเพื่อใช้นับเป็นวิชาเลือกเสรี
            (หรือวิชาที่ไม่อยู่ในรายการหลักสูตร 2566 ด้านบน)
          </p>
        </div>

        <form
          onSubmit={handleAddExternal}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-slate-50 border border-slate-200 rounded-md p-3.5"
        >
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              รหัสวิชา
            </label>
            <input
              type="text"
              value={extCode}
              onChange={(e) => setExtCode(e.target.value)}
              placeholder="เช่น GE 201"
              className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded bg-white text-slate-900"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              ชื่อรายวิชา (ถ้าทราบ)
            </label>
            <input
              type="text"
              value={extTitle}
              onChange={(e) => setExtTitle(e.target.value)}
              placeholder="ชื่อรายวิชา"
              className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded bg-white text-slate-900"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              หน่วยกิต
            </label>
            <input
              type="number"
              min={0}
              max={12}
              value={Number.isNaN(extCredits) ? '' : extCredits}
              onChange={(e) =>
                setExtCredits(
                  e.target.value === '' ? NaN : Number(e.target.value),
                )
              }
              className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded bg-white text-right text-slate-900 tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              เกรดล่าสุด
            </label>
            <select
              value={extGrade}
              onChange={(e) => setExtGrade(e.target.value)}
              className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded bg-white text-slate-900"
            >
              {(extCredits === 0
                ? ZERO_CREDIT_VALID_GRADES
                : CREDIT_BEARING_VALID_GRADES
              ).map((g) => (
                <option key={g} value={g}>
                  {g === '/' ? '/ (กำลังเรียน)' : g}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-1">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 min-h-[34px] rounded text-xs font-semibold bg-blue-950 text-white hover:bg-blue-900 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>เพิ่ม</span>
            </button>
          </div>
        </form>

        {extError && (
          <p role="alert" className="text-xs text-red-700 font-medium">
            {extError}
          </p>
        )}

        {externalCourses.length > 0 && (
          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3 font-medium">รหัสวิชา (นอกหลักสูตร)</th>
                  <th className="py-2 px-3 font-medium">ชื่อรายวิชา</th>
                  <th className="py-2 px-3 font-medium text-right">หน่วยกิต</th>
                  <th className="py-2 px-3 font-medium">เกรด</th>
                  <th className="py-2 px-3 font-medium text-center w-14">ลบ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {externalCourses.map((ext) => (
                  <tr key={ext.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                      {ext.courseCode}
                    </td>
                    <td className="py-2 px-3 text-slate-700">{ext.courseTitle}</td>
                    <td className="py-2 px-3 text-right tabular-nums text-slate-900">
                      {ext.credits}
                    </td>
                    <td className="py-2 px-3 font-medium text-slate-800">
                      {getGradeStatusLabelTh(ext.grade, ext.credits)}
                    </td>
                    <td className="py-1.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => onRemoveExternalCourse(ext.id)}
                        aria-label={`ลบรายวิชา ${ext.courseCode}`}
                        className="p-1 text-slate-500 hover:text-red-700 rounded hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
