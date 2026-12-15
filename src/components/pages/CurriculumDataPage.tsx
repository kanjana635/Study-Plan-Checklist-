import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CloudUpload,
  Download,
  Info,
  Lock,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useFirebaseAuth } from '../../contexts/FirebaseContext';
import { V1_CURRICULUM_SCOPE } from '../../data/mockDemoData';
import {
  COURSE_CATEGORIES,
  type CourseCategory,
  type CurriculumCourse,
  type DegreePlanMapping,
  type PublishedCurriculumBundle,
} from '../../types/curriculum';
import { formatThaiBuddhistDateTime } from '../../utils/dateThai';
import { AdminAccessPanel } from '../curriculum/AdminAccessPanel';
import { ConfirmPublishModal } from '../curriculum/ConfirmPublishModal';
import { CurriculumImportSection } from '../curriculum/CurriculumImportSection';
import { DegreePlanImportSection } from '../curriculum/DegreePlanImportSection';

interface CurriculumDataPageProps {
  bundle: PublishedCurriculumBundle;
  localFallbackBundle: PublishedCurriculumBundle;
  isSyncingCloud: boolean;
  cloudSyncError: string | null;
  onPublishCourses: (
    courses: CurriculumCourse[],
    sourceFileName: string,
  ) => Promise<void> | void;
  onPublishDegreePlan: (
    rows: DegreePlanMapping[],
    sourceFileName: string,
  ) => Promise<void> | void;
  onMigrateLocalToCloud: () => Promise<void>;
  onRefreshFromCloud: () => Promise<void>;
  onExportJson: () => void;
  onClearAll: () => Promise<void> | void;
}

export function CurriculumDataPage({
  bundle,
  localFallbackBundle,
  isSyncingCloud,
  cloudSyncError,
  onPublishCourses,
  onPublishDegreePlan,
  onMigrateLocalToCloud,
  onRefreshFromCloud,
  onExportJson,
  onClearAll,
}: CurriculumDataPageProps) {
  const { user, isAdmin, adminCheckReady } = useFirebaseAuth();
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const hasAnyPublishedData =
    bundle.courses.length > 0 || bundle.degreePlan.length > 0;

  const canMigrateLocal =
    Boolean(user) &&
    isAdmin &&
    !hasAnyPublishedData &&
    (localFallbackBundle.courses.length > 0 ||
      localFallbackBundle.degreePlan.length > 0);

  const categorySummary = useMemo(() => {
    const map = new Map<CourseCategory, { count: number; credits: number }>();
    for (const cat of COURSE_CATEGORIES) {
      map.set(cat.id, { count: 0, credits: 0 });
    }
    for (const c of bundle.courses) {
      if (c.active === false) continue;
      const cur = map.get(c.category);
      if (cur) {
        cur.count += 1;
        cur.credits += c.credits;
      }
    }
    return map;
  }, [bundle.courses]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-blue-900">
              ขอบเขตข้อมูลหลักสูตรที่เลือกใช้งาน (เวอร์ชัน 1) · โมดูล 2 & 6: จัดการหลักสูตรบน Cloud Firestore
            </p>
            <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 text-balance">
              ข้อมูลหลักสูตรและแผนการเรียน (Degree Plan)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {user && (
              <button
                type="button"
                disabled={isSyncingCloud}
                onClick={() => void onRefreshFromCloud()}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-md text-xs font-medium bg-white text-slate-800 border border-slate-300 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>ซิงค์จาก Cloud</span>
              </button>
            )}

            {hasAnyPublishedData && (
              <button
                type="button"
                onClick={onExportJson}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-md text-xs font-medium bg-white text-slate-800 border border-slate-300 hover:bg-slate-50 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ส่งออกชุดข้อมูล JSON</span>
              </button>
            )}

            {hasAnyPublishedData && user && isAdmin && (
              <button
                type="button"
                disabled={isSyncingCloud}
                onClick={() => setConfirmClearOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-md text-xs font-medium bg-white text-red-700 border border-red-200 hover:bg-red-50 disabled:opacity-50 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ล้างข้อมูลใน Cloud</span>
              </button>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
          <div>
            <dt className="text-xs text-slate-500">ปีการศึกษา</dt>
            <dd className="text-sm font-semibold text-slate-900 mt-0.5">
              {V1_CURRICULUM_SCOPE.academicYear}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">รุ่นนักศึกษา</dt>
            <dd className="text-sm font-semibold text-slate-900 mt-0.5">
              {V1_CURRICULUM_SCOPE.cohort}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">แผนการศึกษา</dt>
            <dd className="text-sm font-semibold text-slate-900 mt-0.5">
              {V1_CURRICULUM_SCOPE.studyPlan}
            </dd>
          </div>
        </dl>

        <div className="bg-slate-50 border border-slate-200 rounded-md px-4 py-3 flex items-start gap-2.5 text-xs text-slate-700">
          <Info className="w-4 h-4 text-blue-900 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="font-medium text-slate-900">
              {user
                ? isAdmin
                  ? 'โหมดผู้ดูแลหลักสูตร (Admin · เชื่อมต่อฐานข้อมูลกลาง Cloud Firestore)'
                  : 'โหมดผู้ใช้งานทั่วไป / นักศึกษา (อ่านได้อย่างเดียวจาก Cloud Firestore)'
                : 'ยังไม่ได้เข้าสู่ระบบ (แสดงข้อมูลสำรองในเบราว์เซอร์ชั่วคราว)'}
            </p>
            <p className="leading-relaxed">
              {user
                ? 'ชุดข้อมูลหลักสูตรและ Degree Plan ที่เผยแพร่จะถูกจัดเก็บใน Cloud Firestore และบังคับสิทธิ์การแก้ไขผ่าน Firestore Security Rules'
                : 'กรุณาเข้าสู่ระบบด้วย Google ด้านบนเพื่อเชื่อมต่อข้อมูลหลักสูตรกลางจาก Cloud Firestore'}
              {bundle.coursesPublishedAt && (
                <span>
                  {' '}
                  · อัปเดตรายวิชาล่าสุด:{' '}
                  {formatThaiBuddhistDateTime(bundle.coursesPublishedAt)}
                </span>
              )}
            </p>
          </div>
        </div>

        {cloudSyncError && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 rounded-md px-4 py-3 flex items-start gap-2.5 text-xs text-red-900"
          >
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{cloudSyncError}</span>
          </div>
        )}

        {canMigrateLocal && (
          <div className="bg-blue-50 border border-blue-200 rounded-md px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-blue-950">
            <div className="space-y-0.5">
              <p className="font-semibold">
                พบข้อมูลหลักสูตรที่เคยเผยแพร่ไว้ในเบราว์เซอร์ ({localFallbackBundle.courses.length} รายวิชา · {localFallbackBundle.degreePlan.length} Degree Plan)
              </p>
              <p className="text-blue-900">
                ฐานข้อมูล Cloud Firestore ยังว่างอยู่ คุณสามารถกดปุ่มด้านขวาเพื่อย้ายข้อมูลชุดเดิมขึ้นสู่ระบบกลางได้ทันทีโดยไม่ต้องนำเข้าไฟล์ PDF ใหม่
              </p>
            </div>
            <button
              type="button"
              disabled={isSyncingCloud}
              onClick={() => void onMigrateLocalToCloud()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-md font-semibold bg-blue-950 text-white hover:bg-blue-900 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ย้ายข้อมูลขึ้น Cloud Firestore</span>
            </button>
          </div>
        )}
      </div>

      {/* Role-based view: Admin gets full import/edit/publish + Admin Allowlist; Non-Admin gets clean read-only summary */}
      {!user ? (
        <section className="bg-white border border-slate-200 rounded-lg p-6 flex items-start gap-3">
          <Lock className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 text-sm text-slate-700">
            <p className="font-semibold text-slate-900">
              กรุณาเข้าสู่ระบบด้วย Google เพื่อดูหรือจัดการข้อมูลหลักสูตรใน Cloud Firestore
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              ระบบแยกสิทธิ์การเข้าถึงระหว่างนักศึกษา (อ่านข้อมูลหลักสูตรที่เผยแพร่แล้วอย่างเดียว)
              และผู้ดูแลหลักสูตร (นำเข้า ตรวจสอบ และเผยแพร่ข้อมูลหลักสูตร)
            </p>
          </div>
        </section>
      ) : !adminCheckReady ? (
        <section className="bg-white border border-slate-200 rounded-lg p-6 text-sm text-slate-600">
          กำลังตรวจสอบสิทธิ์ผู้ดูแลหลักสูตร...
        </section>
      ) : !isAdmin ? (
        <section
          aria-labelledby="readonly-curriculum-heading"
          className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h3
                id="readonly-curriculum-heading"
                className="text-base font-semibold text-slate-900"
              >
                ข้อมูลหลักสูตรที่เผยแพร่แล้ว (สิทธิ์อ่านอย่างเดียว)
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                เฉพาะบัญชีผู้ดูแลหลักสูตร (Admin) เท่านั้นที่สามารถนำเข้า แก้ไข หรือเผยแพร่รายวิชาและ Degree Plan ได้
                คุณสามารถนำข้อมูลชุดนี้ไปใช้ตรวจสอบผลการเรียนในหน้า &ldquo;ตรวจสอบผลการเรียน&rdquo; ได้ทันที
              </p>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">หมวดวิชา (หลักสูตร 2566)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">จำนวนรายวิชาที่เผยแพร่</th>
                  <th className="py-2.5 px-3 font-semibold text-right">รวมหน่วยกิต</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {COURSE_CATEGORIES.map((cat) => {
                  const row = categorySummary.get(cat.id) ?? {
                    count: 0,
                    credits: 0,
                  };
                  return (
                    <tr key={cat.id}>
                      <td className="py-2.5 px-3 font-medium text-slate-900">
                        {cat.labelTh}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                        {row.count} รายวิชา
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                        {row.credits} หน่วยกิต
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-50 font-semibold text-slate-900">
                  <td className="py-2.5 px-3">
                    Degree Plan (รุ่น 1/2 แผนปกติ)
                  </td>
                  <td colSpan={2} className="py-2.5 px-3 text-right tabular-nums">
                    {bundle.degreePlan.length > 0
                      ? `พร้อมใช้งาน ${bundle.degreePlan.length} รายการ (v${bundle.degreePlanVersion})`
                      : 'ยังไม่ได้เผยแพร่'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <>
          <CurriculumImportSection
            publishedCourses={bundle.courses}
            publishedAt={bundle.coursesPublishedAt}
            publishedVersion={bundle.coursesVersion}
            publishedSourceFileName={bundle.coursesSourceFileName}
            onPublishCourses={(courses, source) => {
              void onPublishCourses(courses, source);
            }}
          />

          <DegreePlanImportSection
            publishedDegreePlan={bundle.degreePlan}
            publishedCourses={bundle.courses}
            publishedAt={bundle.degreePlanPublishedAt}
            publishedVersion={bundle.degreePlanVersion}
            publishedSourceFileName={bundle.degreePlanSourceFileName}
            onPublishDegreePlan={(rows, source) => {
              void onPublishDegreePlan(rows, source);
            }}
          />

          <AdminAccessPanel />
        </>
      )}

      <ConfirmPublishModal
        isOpen={confirmClearOpen}
        title="ยืนยันการล้างข้อมูลหลักสูตรใน Cloud Firestore"
        description="การดำเนินการนี้จะลบชุดข้อมูลรายวิชาตามหลักสูตรและ Degree Plan ที่เผยแพร่ไว้บน Cloud Firestore และแคชในเบราว์เซอร์ทั้งหมด หากต้องการเก็บสำรองไว้กรุณากด 'ส่งออกชุดข้อมูล JSON' ก่อน"
        confirmLabel="ยืนยันล้างข้อมูล"
        variant="danger"
        onConfirm={() => {
          void onClearAll();
          setConfirmClearOpen(false);
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}
