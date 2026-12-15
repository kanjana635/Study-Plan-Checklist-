import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  handleFirestoreError,
  signInWithGooglePopup,
  signOutFromFirebase,
} from '../firebase';

export type AppUserRole = 'guest' | 'student' | 'admin';

interface FirebaseContextValue {
  authReady: boolean;
  user: User | null;
  role: AppUserRole;
  isAdmin: boolean;
  isBootstrappedAdmin: boolean;
  adminCheckReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  clearAuthError: () => void;
  refreshAdminRole: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isBootstrappedAdmin, setIsBootstrappedAdmin] = useState(false);
  const [adminCheckReady, setAdminCheckReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const verifyAdminRole = useCallback(async (currentUser: User | null) => {
    if (!currentUser || !currentUser.emailVerified) {
      setIsAdmin(false);
      setIsBootstrappedAdmin(false);
      setAdminCheckReady(true);
      return;
    }

    const emailMatch =
      (currentUser.email ?? '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
    if (emailMatch) {
      setIsBootstrappedAdmin(true);
      setIsAdmin(true);
      setAdminCheckReady(true);
      return;
    }

    setIsBootstrappedAdmin(false);
    try {
      const adminRef = doc(db, 'admins', currentUser.uid);
      const snap = await getDoc(adminRef);
      const data = snap.data();
      setIsAdmin(snap.exists() && data?.role === 'admin');
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.GET,
        `admins/${currentUser.uid}`,
      );
    } finally {
      setAdminCheckReady(true);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setAdminCheckReady(false);
      void verifyAdminRole(nextUser).catch((err) => {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'ไม่สามารถตรวจสอบสิทธิ์ผู้ใช้งานได้',
        );
      });
    });

    return unsubscribe;
  }, [verifyAdminRole]);

  const signInWithGoogle = useCallback(async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGooglePopup();
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('ยกเลิกหน้าต่างเข้าสู่ระบบ Google ก่อนดำเนินการเสร็จสิ้น');
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'เบราว์เซอร์บล็อกหน้าต่างเข้าสู่ระบบ กรุณาอนุญาตป๊อปอัป (Pop-up) สำหรับเว็บไซต์นี้แล้วลองใหม่อีกครั้ง',
        );
      } else {
        setAuthError(
          error instanceof Error
            ? `เข้าสู่ระบบไม่สำเร็จ: ${error.message}`
            : 'เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    try {
      await signOutFromFirebase();
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? `ออกจากระบบไม่สำเร็จ: ${error.message}`
          : 'ออกจากระบบไม่สำเร็จ',
      );
    }
  }, []);

  const refreshAdminRole = useCallback(async () => {
    await verifyAdminRole(auth.currentUser);
  }, [verifyAdminRole]);

  const role: AppUserRole = !user ? 'guest' : isAdmin ? 'admin' : 'student';

  const value = useMemo<FirebaseContextValue>(
    () => ({
      authReady,
      user,
      role,
      isAdmin,
      isBootstrappedAdmin,
      adminCheckReady,
      isSigningIn,
      authError,
      signInWithGoogle,
      signOut,
      clearAuthError: () => setAuthError(null),
      refreshAdminRole,
    }),
    [
      authReady,
      user,
      role,
      isAdmin,
      isBootstrappedAdmin,
      adminCheckReady,
      isSigningIn,
      authError,
      signInWithGoogle,
      signOut,
      refreshAdminRole,
    ],
  );

  return (
    <FirebaseContext.Provider value={value}>
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebaseAuth(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used inside FirebaseProvider');
  }
  return ctx;
}
