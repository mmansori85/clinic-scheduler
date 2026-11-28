import React, { useState, useEffect } from 'react';
import { User } from '../types';
import { api } from '../services/api';
import { useI18n } from '../i18n/context';
import {
  Users,
  UserPlus,
  ShieldCheck,
  Lock,
  Check,
  X
} from 'lucide-react';

interface Props {
  currentUser: User;
}

export const UsersPage: React.FC<Props> = ({ currentUser }) => {
  const { t, language } = useI18n();
  const [users, setUsers] = useState<User[]>([]);
  const [allPermissions, setAllPermissions] = useState<Array<{ code: string; description: string }>>([]);
  const [loading, setLoading] = useState(false);

  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  const [isNewUserModalOpen, setIsNewUserModalOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newRole, setNewRole] = useState<'doctor' | 'secretary'>('secretary');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [uRes, pRes] = await Promise.all([
        api.getUsers(),
        api.getAllPermissions(),
      ]);
      setUsers(uRes.users);
      setAllPermissions(pRes.permissions);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.createUser({
        email: newEmail,
        password: newPassword,
        fullName: newFullName,
        role: newRole,
      });
      setIsNewUserModalOpen(false);
      setNewEmail('');
      setNewPassword('');
      setNewFullName('');
      loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleOverride = async (permCode: string, currentlyGranted: boolean) => {
    if (!selectedUser) return;
    try {
      const res = await api.setPermissionOverride(selectedUser.id, permCode, !currentlyGranted);
      setSelectedUser(prev => prev ? { ...prev, permissions: res.permissions } : null);
      loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div>
          <div className="flex items-center space-x-2 rtl:space-x-reverse">
            <Users className="w-5 h-5 text-brand-600" />
            <h2 className="font-bold text-base text-slate-900">{t('staff_title')}</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {t('staff_subtitle')}
          </p>
        </div>

        <button
          onClick={() => setIsNewUserModalOpen(true)}
          className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-xl shadow-xs transition flex items-center space-x-1.5 rtl:space-x-reverse shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>{t('btn_new_staff')}</span>
        </button>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <table className="w-full text-left rtl:text-right text-xs text-slate-600">
          <thead className="bg-slate-50 text-[11px] uppercase font-semibold text-slate-500 border-b border-slate-200">
            <tr>
              <th className="px-6 py-3">{t('staff_member')}</th>
              <th className="px-6 py-3">{t('role')}</th>
              <th className="px-6 py-3">{t('national_id_rights')}</th>
              <th className="px-6 py-3">{t('effective_permissions')}</th>
              <th className="px-6 py-3 text-right rtl:text-left">{t('actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-6 py-8 text-center text-slate-400">...</td>
              </tr>
            ) : (
              users.map((u) => {
                const hasDecrypt = u.permissions.includes('patients:decrypt_national_id');
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70 transition">
                    <td className="px-6 py-3.5">
                      <div className="font-bold text-slate-900">{u.fullName}</div>
                      <div className="text-[11px] text-slate-400 font-mono">{u.email}</div>
                    </td>

                    <td className="px-6 py-3.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        u.role === 'doctor' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'
                      }`}>
                        {u.role === 'doctor' ? (language === 'fa' ? 'پزشک جراح' : 'Doctor') : (language === 'fa' ? 'منشی' : 'Secretary')}
                      </span>
                    </td>

                    <td className="px-6 py-3.5">
                      {hasDecrypt ? (
                        <span className="flex items-center space-x-1 rtl:space-x-reverse text-emerald-700 font-semibold text-[11px]">
                          <ShieldCheck className="w-4 h-4" />
                          <span>{t('rights_authorized')}</span>
                        </span>
                      ) : (
                        <span className="flex items-center space-x-1 rtl:space-x-reverse text-slate-400 text-[11px]">
                          <Lock className="w-3.5 h-3.5" />
                          <span>{t('rights_restricted')}</span>
                        </span>
                      )}
                    </td>

                    <td className="px-6 py-3.5 text-slate-500">
                      {u.permissions.length} {language === 'fa' ? 'دسترسی فعال' : 'permissions'}
                    </td>

                    <td className="px-6 py-3.5 text-right rtl:text-left">
                      <button
                        onClick={() => setSelectedUser(u)}
                        className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg transition"
                      >
                        {t('btn_configure_rights')}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Permissions Overrides Modal */}
      {selectedUser && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 text-xs space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  {t('btn_configure_rights')}: {selectedUser.fullName}
                </h3>
                <p className="text-slate-500 text-[11px]">{t('role')}: <span className="font-semibold capitalize">{selectedUser.role}</span></p>
              </div>
              <button onClick={() => setSelectedUser(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              {allPermissions.map((perm) => {
                const isGranted = selectedUser.permissions.includes(perm.code);
                return (
                  <div
                    key={perm.code}
                    className="p-3 rounded-xl border border-slate-200 flex items-center justify-between hover:bg-slate-50 transition"
                  >
                    <div>
                      <div className="font-mono text-xs font-bold text-slate-900" dir="ltr">{perm.code}</div>
                      <div className="text-[11px] text-slate-500">{perm.description}</div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleOverride(perm.code, isGranted)}
                      className={`px-3 py-1 text-xs font-semibold rounded-lg transition flex items-center space-x-1 rtl:space-x-reverse ${
                        isGranted
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {isGranted ? <Check className="w-3.5 h-3.5" /> : null}
                      <span>{isGranted ? t('granted') : t('revoked')}</span>
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-3 border-t">
              <button
                onClick={() => setSelectedUser(null)}
                className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg"
              >
                {t('done')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New User Modal */}
      {isNewUserModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 text-xs space-y-4">
            <h3 className="font-bold text-sm text-slate-900">{t('btn_new_staff')}</h3>
            {error && (
              <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg">
                {error}
              </div>
            )}
            <form onSubmit={handleCreateUser} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">{language === 'fa' ? 'نام و نام خانوادگی *' : 'Full Name *'}</label>
                <input
                  type="text"
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="e.g. Jessica Adams"
                  className="w-full px-3 py-1.5 border rounded-lg outline-none"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">{t('login_email')} *</label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="jessica@ortho.local"
                  className="w-full px-3 py-1.5 border rounded-lg outline-none"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">{language === 'fa' ? 'کلمه عبور اولیه *' : 'Password *'}</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-1.5 border rounded-lg outline-none"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">{t('role')}</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as any)}
                  className="w-full px-3 py-1.5 border rounded-lg outline-none"
                >
                  <option value="secretary">{language === 'fa' ? 'منشی (پذیرش و نوبت‌دهی)' : 'Secretary'}</option>
                  <option value="doctor">{language === 'fa' ? 'پزشک جراح' : 'Doctor'}</option>
                </select>
              </div>

              <div className="flex justify-end space-x-2 rtl:space-x-reverse pt-3 border-t">
                <button type="button" onClick={() => setIsNewUserModalOpen(false)} className="px-3 py-1.5 text-slate-600">{t('cancel')}</button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 bg-brand-600 text-white font-semibold rounded-lg shadow">
                  {submitting ? t('saving') : t('done')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
