import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Cloud, LogIn, ShieldCheck } from 'lucide-react';
import { Header } from './components/Header';
import { SidebarNav } from './components/SidebarNav';
import { CurriculumDataPage } from './components/pages/CurriculumDataPage';
import { OverviewPage } from './components/pages/OverviewPage';
import { StudentCheckPage } from './components/pages/StudentCheckPage';
import { useFirebaseAuth } from './contexts/FirebaseContext';
import { NAVIGATION_ITEMS, V1_CURRICULUM_SCOPE } from './data/mockDemoData';
import type { PageId } from './types/app';
import type {
  CurriculumCourse,
  DegreePlanMapping,
  PublishedCurriculumBundle,
} from './types/curriculum';
import type { StudentCourseRecord, StudentResultSession } from './types/student';
import {
  cachePublishedBundle,
  clearPublishedBundle,
  createEmptyBundle,
  downloadBundleJson,
  loadPublishedBundle,
} from './utils/curriculumStorage';
import {
  clearCurriculumFromFirestore,
  fetchPublishedCurriculumFromFirestore,
  publishCoursesToFirestore,
  publishDegreePlanToFirestore,
} from './utils/firestoreCurriculum';
import {
  clearStudentAttemptsInFirestore,
  loadStudentAttemptsFromFirestore,
  saveStudentAttemptsToFirestore,
} from './utils/firestoreStudentChecks';

export default function App() {
  const {
    authReady,
    user,
    isAdmin,
    adminCheckReady,
    isSigningIn,
    authError,
    signInWithGoogle,
    clearAuthError,
  } = useFirebaseAuth();

  const [activePage, setActivePage] = useState<PageId>('overview');
  const [bundle, setBundle] = useState<PublishedCurriculumBundle>(() =>
    loadPublishedBundle(),
  );
  const [localFallbackBundle, setLocalFallbackBundle] =
    useState<PublishedCurriculumBundle>(() => loadPublishedBundle());

  // Student results stay in browser memory by default; signed-in users may optionally sync structured records to their own Firestore path
  const [studentSession, setStudentSession] =
    useState<StudentResultSession | null>(null);
  const [hasSavedCloudStudentData, setHasSavedCloudStudentData] =
    useState(false);

  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [isCloudSynced, setIsCloudSynced] = useState(false);

  const loadCloudState = useCallback(async () => {
    if (!authReady || !user || !adminCheckReady) return;
    setIsSyncingCloud(true);
    setCloudSyncError(null);
    try {
      const [cloudBundle, cloudStudent] = await Promise.all([
        fetchPublishedCurriculumFromFirestore(),
        loadStudentAttemptsFromFirestore(user.uid),
      ]);

      if (cloudBundle) {
        setBundle(cloudBundle);
        cachePublishedBundle(cloudBundle);
        setIsCloudSynced(true);
      } else {
        // Cloud Firestore does not have published curriculum yet
        setBundle(createEmptyBundle());
        setIsCloudSynced(true);
      }

      if (cloudStudent) {
        setStudentSession(cloudStudent);
        setHasSavedCloudStudentData(true);
      } else {
        setHasSavedCloudStudentData(false);
      }
    } catch (err) {
      setCloudSyncError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถซิงค์ข้อมูลจาก Cloud Firestore ได้',
      );
    } finally {
      setIsSyncingCloud(false);
    }
  }, [authReady, user, adminCheckReady]);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setIsCloudSynced(false);
      setHasSavedCloudStudentData(false);
      setStudentSession(null);
      const cached = loadPublishedBundle();
      setBundle(cached);
      setLocalFallbackBundle(cached);
      return;
    }
    if (adminCheckReady) {
      void loadCloudState();
    }
  }, [authReady, user, adminCheckReady, loadCloudState]);

  const hasMockDataOnCurrentPage =
    activePage === 'overview' && !studentSession;

  const handlePublishCourses = async (
    courses: CurriculumCourse[],
    sourceFileName: string,
  ) => {
    if (!user || !isAdmin) {
      setCloudSyncError(
        'เฉพาะผู้ดูแลหลักสูตร (Admin) ที่ยืนยันตัวตนแล้วเท่านั้นที่สามารถเผยแพร่รายวิชาขึ้น Cloud Firestore ได้',
      );
      return;
    }
    setIsSyncingCloud(true);
    setCloudSyncError(null);
    try {
      const updated = await publishCoursesToFirestore(
        courses,
        sourceFileName,
        user.uid,
      );
      setBundle(updated);
      cachePublishedBundle(updated);
      setLocalFallbackBundle(updated);
    } catch (err) {
      setCloudSyncError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกรายวิชาลง Cloud Firestore ได้',
      );
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handlePublishDegreePlan = async (
    rows: DegreePlanMapping[],
    sourceFileName: string,
  ) => {
    if (!user || !isAdmin) {
      setCloudSyncError(
        'เฉพาะผู้ดูแลหลักสูตร (Admin) ที่ยืนยันตัวตนแล้วเท่านั้นที่สามารถเผยแพร่ Degree Plan ขึ้น Cloud Firestore ได้',
      );
      return;
    }
    setIsSyncingCloud(true);
    setCloudSyncError(null);
    try {
      const updated = await publishDegreePlanToFirestore(
        rows,
        sourceFileName,
        user.uid,
      );
      setBundle(updated);
      cachePublishedBundle(updated);
      setLocalFallbackBundle(updated);
    } catch (err) {
      setCloudSyncError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึก Degree Plan ลง Cloud Firestore ได้',
      );
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleMigrateLocalToCloud = async () => {
    if (!user || !isAdmin) return;
    setIsSyncingCloud(true);
    setCloudSyncError(null);
    try {
      let latest = bundle;
      if (localFallbackBundle.courses.length > 0) {
        latest = await publishCoursesToFirestore(
          localFallbackBundle.courses,
          localFallbackBundle.coursesSourceFileName ?? 'local-browser-migration.pdf',
          user.uid,
        );
      }
      if (localFallbackBundle.degreePlan.length > 0) {
        latest = await publishDegreePlanToFirestore(
          localFallbackBundle.degreePlan,
          localFallbackBundle.degreePlanSourceFileName ?? 'local-browser-migration.pdf',
          user.uid,
        );
      }
      setBundle(latest);
      cachePublishedBundle(latest);
      setLocalFallbackBundle(latest);
    } catch (err) {
      setCloudSyncError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถย้ายข้อมูลจากเบราว์เซอร์ขึ้น Cloud Firestore ได้',
      );
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleClearAll = async () => {
    if (!user || !isAdmin) return;
    setIsSyncingCloud(true);
    setCloudSyncError(null);
    try {
      const empty = await clearCurriculumFromFirestore();
      clearPublishedBundle();
      setBundle(empty);
      setLocalFallbackBundle(empty);
    } catch (err) {
      setCloudSyncError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถล้างข้อมูลหลักสูตรใน Cloud Firestore ได้',
      );
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleConfirmStudentSession = (
    records: StudentCourseRecord[],
    sourceName: string,
  ) => {
    setStudentSession({
      sourceName,
      confirmedAt: new Date().toISOString(),
      records,
    });
  };

  const handleClearStudentSession = () => {
    setStudentSession(null);
  };

  const handleSaveStudentToCloud = async () => {
    if (!user || !studentSession) return;
    await saveStudentAttemptsToFirestore(
      user,
      studentSession.records,
      studentSession.sourceName,
    );
    setHasSavedCloudStudentData(true);
  };

  const handleDeleteStudentFromCloud = async () => {
    if (!user) return;
    await clearStudentAttemptsInFirestore(user);
    setHasSavedCloudStudentData(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header showDemoIndicator={hasMockDataOnCurrentPage} />

      <div className="flex-1 w-full max-w-7xl mx-auto px-0 sm:px-6 lg:px-8 lg:py-8 flex flex-col lg:flex-row lg:gap-8">
        <SidebarNav
          items={NAVIGATION_ITEMS}
          activePage={activePage}
          onSelectPage={setActivePage}
        />

        <main
          id="main-content"
          className="flex-1 min-w-0 px-4 py-6 sm:px-0 lg:py-0 space-y-5"
        >
          {authError && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 rounded-md px-4 py-3 text-xs sm:text-sm text-red-900 flex items-center justify-between gap-3 print:hidden"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
                <span>{authError}</span>
              </div>
              <button
                type="button"
                onClick={clearAuthError}
                className="text-xs font-medium text-red-800 hover:underline whitespace-nowrap"
              >
                ปิดแจ้งเตือน
              </button>
            </div>
          )}

          {authReady && !user && (
            <div className="bg-white border border-blue-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:hidden">
              <div className="flex items-start gap-3">
                <div
                  className="w-9 h-9 rounded-md bg-blue-50 text-blue-950 flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">
                    เข้าสู่ระบบด้วย Google เพื่อใช้งานฐานข้อมูลกลาง (Cloud Firestore) และสิทธิ์ตามบทบาท
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    นักศึกษาสามารถดึงข้อมูลหลักสูตร 2566 ฉบับเผยแพร่อย่างเป็นทางการและบันทึกผลการตรวจส่วนตัวได้อย่างปลอดภัย
                    ส่วนผู้ดูแลหลักสูตร (Admin) จะได้รับสิทธิ์นำเข้าและเผยแพร่ข้อมูลหลักสูตรสู่ระบบกลาง
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSigningIn}
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-md text-xs sm:text-sm font-semibold bg-blue-950 text-white hover:bg-blue-900 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {isSigningIn ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบด้วย Google'}
                </span>
              </button>
            </div>
          )}

          {user && isSyncingCloud && (
            <div
              role="status"
              className="bg-slate-100 border border-slate-200 rounded-md px-4 py-2.5 text-xs text-slate-700 flex items-center gap-2 print:hidden"
            >
              <Cloud className="w-4 h-4 text-blue-900 shrink-0 animate-pulse" aria-hidden="true" />
              <span>กำลังเชื่อมต่อและซิงค์ข้อมูลกับ Cloud Firestore...</span>
            </div>
          )}

          {activePage === 'overview' && (
            <OverviewPage
              onNavigate={setActivePage}
              bundle={bundle}
              studentSession={studentSession}
              isCloudSynced={isCloudSynced}
            />
          )}
          {activePage === 'curriculum' && (
            <CurriculumDataPage
              bundle={bundle}
              localFallbackBundle={localFallbackBundle}
              isSyncingCloud={isSyncingCloud}
              cloudSyncError={cloudSyncError}
              onPublishCourses={handlePublishCourses}
              onPublishDegreePlan={handlePublishDegreePlan}
              onMigrateLocalToCloud={handleMigrateLocalToCloud}
              onRefreshFromCloud={loadCloudState}
              onExportJson={() => downloadBundleJson(bundle)}
              onClearAll={handleClearAll}
            />
          )}
          {activePage === 'student-check' && (
            <StudentCheckPage
              bundle={bundle}
              studentSession={studentSession}
              hasSavedCloudStudentData={hasSavedCloudStudentData}
              onConfirmStudentSession={handleConfirmStudentSession}
              onClearStudentSession={handleClearStudentSession}
              onSaveStudentToCloud={handleSaveStudentToCloud}
              onDeleteStudentFromCloud={handleDeleteStudentFromCloud}
              onNavigate={setActivePage}
            />
          )}
        </main>
      </div>

      <footer className="bg-white border-t border-slate-200 mt-auto print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500">
          <p>
            ตรวจสอบการเรียนครบหลักสูตร · {V1_CURRICULUM_SCOPE.scopeSummary}
          </p>
          <p>
            โมดูลที่ 6 (Google Sign-In · Cloud Firestore · กฎความปลอดภัย RBAC และสิทธิ์รายบุคคล)
          </p>
        </div>
      </footer>
    </div>
  );
}
