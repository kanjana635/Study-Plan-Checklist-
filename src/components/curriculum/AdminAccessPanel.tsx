import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useFirebaseAuth } from '../../contexts/FirebaseContext';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../../firebase';
import {
  grantAdminInFirestore,
  listAdminsFromFirestore,
  revokeAdminInFirestore,
  type FirestoreAdminRecord,
} from '../../utils/firestoreCurriculum';

export function AdminAccessPanel() {
  const { user, isAdmin } = useFirebaseAuth();
  const [admins, setAdmins] = useState<FirestoreAdminRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);

  const [newUid, setNewUid] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');

  const loadAdmins = useCallback(async () => {
    if (!user || !isAdmin) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const list = await listAdminsFromFirestore();
      setAdmins(list);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถโหลดรายชื่อผู้ดูแลระบบได้',
      );
    } finally {
      setIsLoading(false);
    }
  }, [user, isAdmin]);

  useEffect(() => {
    void loadAdmins();
  }, [loadAdmins]);

  if (!user || !isAdmin) return null;

  const handleCopyUid = async () => {
    try {
      await navigator.clipboard.writeText(user.uid);
      setCopiedUid(true);
      setTimeout(() => setCopiedUid(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSaving(true);
    try {
      await grantAdminInFirestore(newUid, newEmail, newDisplayName, user.uid);
      setNewUid('');
      setNewEmail('');
      setNewDisplayName('');
      setSuccessMsg('เพิ่มสิทธิ์ผู้ดูแลหลักสูตรเรียบร้อยแล้ว');
      await loadAdmins();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถเพิ่มผู้ดูแลระบบได้',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleRevoke = async (targetUid: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await revokeAdminInFirestore(targetUid);
      setSuccessMsg(`ถอนสิทธิ์ผู้ดูแลของ UID ${targetUid} เรียบร้อยแล้ว`);
      await loadAdmins();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถถอนสิทธิ์ผู้ดูแลได้',
      );
    }
  };

  return (
    <section
      aria-labelledby="admin-access-heading"
      className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className="w-4 h-4 text-blue-900 shrink-0"
              aria-hidden="true"
            />
            <h3
              id="admin-access-heading"
              className="text-base font-semibold text-slate-900"
            >
              จัดการสิทธิ์ผู้ดูแลหลักสูตร (Admin Allowlist · Firestore Rules)
            </h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            เฉพาะบัญชีผู้ดูแลหลักเริ่มต้น ({BOOTSTRAPPED_ADMIN_EMAIL}) หรือ UID ที่อยู่ในรายการนี้เท่านั้น
            ที่ได้รับอนุญาตจากกฎความปลอดภัย Firestore ให้แก้ไขและเผยแพร่ข้อมูลหลักสูตรหรือ Degree Plan
          </p>
        </div>

        <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-xs shrink-0">
          <span className="text-slate-500">UID ของคุณ:</span>
          <code className="font-mono text-slate-900 select-all">
            {user.uid}
          </code>
          <button
            type="button"
            onClick={() => void handleCopyUid()}
            className="text-blue-900 hover:text-blue-950 p-1"
            aria-label="คัดลอก UID ของคุณ"
          >
            {copiedUid ? (
              <Check className="w-3.5 h-3.5 text-emerald-700" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-md px-4 py-2.5 text-xs text-red-900"
        >
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 rounded-md px-4 py-2.5 text-xs text-emerald-900"
        >
          {successMsg}
        </div>
      )}

      <form
        onSubmit={(e) => void handleAddAdmin(e)}
        className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100"
      >
        <input
          type="text"
          required
          value={newUid}
          onChange={(e) => setNewUid(e.target.value)}
          placeholder="Firebase UID ผู้ดูแลใหม่"
          aria-label="Firebase UID ผู้ดูแลใหม่"
          className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
        />
        <input
          type="email"
          required
          value={newEmail}
          onChange={(e) => setNewEmail(e.target.value)}
          placeholder="อีเมล (เช่น staff@bu.ac.th)"
          aria-label="อีเมลผู้ดูแลใหม่"
          className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
        />
        <input
          type="text"
          value={newDisplayName}
          onChange={(e) => setNewDisplayName(e.target.value)}
          placeholder="ชื่อผู้ดูแล (ไม่บังคับ)"
          aria-label="ชื่อผู้ดูแล"
          className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
        />
        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-md text-xs font-semibold bg-blue-950 text-white hover:bg-blue-900 disabled:opacity-50 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isSaving ? 'กำลังบันทึก...' : 'เพิ่มผู้ดูแล'}</span>
        </button>
      </form>

      <div className="overflow-x-auto border border-slate-200 rounded-md">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
            <tr>
              <th className="py-2 px-3 font-semibold">อีเมล / ชื่อ</th>
              <th className="py-2 px-3 font-semibold">Firebase UID</th>
              <th className="py-2 px-3 font-semibold text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <tr className="bg-slate-50/50">
              <td className="py-2 px-3 font-medium text-slate-900">
                {BOOTSTRAPPED_ADMIN_EMAIL} (ผู้ดูแลหลักเริ่มต้น)
              </td>
              <td className="py-2 px-3 font-mono text-slate-600">
                Bootstrapped Policy
              </td>
              <td className="py-2 px-3 text-right text-slate-500">ถาวร</td>
            </tr>
            {isLoading ? (
              <tr>
                <td colSpan={3} className="py-3 px-3 text-center text-slate-500">
                  กำลังโหลดรายชื่อผู้ดูแล...
                </td>
              </tr>
            ) : (
              admins.map((admin) => (
                <tr key={admin.uid}>
                  <td className="py-2 px-3 text-slate-900">
                    {admin.email}
                    {admin.displayName ? ` (${admin.displayName})` : ''}
                  </td>
                  <td className="py-2 px-3 font-mono text-slate-600">
                    {admin.uid}
                  </td>
                  <td className="py-2 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => void handleRevoke(admin.uid)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>ถอนสิทธิ์</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
