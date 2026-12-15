import { GraduationCap, LogIn, LogOut, ShieldCheck, UserCheck } from 'lucide-react';
import { useFirebaseAuth } from '../contexts/FirebaseContext';
import { APP_TITLE, DEMO_LABEL, V1_CURRICULUM_SCOPE } from '../data/mockDemoData';

interface HeaderProps {
  showDemoIndicator: boolean;
}

export function Header({ showDemoIndicator }: HeaderProps) {
  const {
    authReady,
    user,
    isAdmin,
    adminCheckReady,
    isSigningIn,
    signInWithGoogle,
    signOut,
  } = useFirebaseAuth();

  return (
    <header className="bg-white border-b border-slate-200 print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div
            className="w-10 h-10 rounded-lg bg-blue-950 text-white flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight leading-snug">
              {APP_TITLE}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              {V1_CURRICULUM_SCOPE.headerSubtitle}
              {showDemoIndicator ? ` · ${DEMO_LABEL}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto shrink-0">
          {!authReady ? (
            <span className="text-xs text-slate-500 px-2 py-1.5">
              กำลังตรวจสอบสถานะบัญชี...
            </span>
          ) : user ? (
            <>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-slate-50 border border-slate-200 text-xs">
                {adminCheckReady && isAdmin ? (
                  <ShieldCheck
                    className="w-4 h-4 text-blue-900 shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <UserCheck
                    className="w-4 h-4 text-emerald-700 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <div className="leading-tight">
                  <p className="font-semibold text-slate-900 max-w-[200px] truncate">
                    {user.displayName || user.email}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {!adminCheckReady
                      ? 'กำลังตรวจสอบสิทธิ์...'
                      : isAdmin
                        ? 'ผู้ดูแลหลักสูตร (Admin)'
                        : 'นักศึกษา / ผู้ใช้งานทั่วไป'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-md text-xs font-medium bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ออกจากระบบ</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={isSigningIn}
              onClick={() => void signInWithGoogle()}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-md text-xs sm:text-sm font-semibold bg-blue-950 text-white hover:bg-blue-900 disabled:opacity-60 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
            >
              <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isSigningIn ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบด้วย Google'}
              </span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
