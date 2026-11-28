import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { User } from '../types';
import { useI18n } from '../i18n/context';
import { useBranding } from '../branding/context';
import { Stethoscope, Lock, Mail, ArrowRight, ShieldCheck, Languages, CheckCircle2 } from 'lucide-react';

interface Props {
  onSuccess: (user: User) => void;
  signedOutNotice?: boolean;
}

export const LoginModal: React.FC<Props> = ({ onSuccess, signedOutNotice = false }) => {
  const { language, setLanguage, t } = useI18n();
  const { branding, displayClinicName, displayDoctorName, displaySpecialty } = useBranding();

  const [email, setEmail] = useState(branding.demoMode ? 'doctor@ortho.local' : '');
  const [password, setPassword] = useState(branding.demoMode ? 'DoctorSecure123!' : '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (branding.demoMode && !email) {
      setEmail('doctor@ortho.local');
      setPassword('DoctorSecure123!');
    }
  }, [branding.demoMode]);

  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await api.login(email, password);
      onSuccess(res.user);
    } catch (err: any) {
      setError(err.message || (language === 'fa' ? 'خطا در ورود' : 'Login failed'));
    } finally {
      setLoading(false);
    }
  };

  const selectPreset = (em: string, pw: string) => {
    setEmail(em);
    setPassword(pw);
  };

  const subtitleParts = [displayDoctorName, displaySpecialty].filter(Boolean);

  return (
    <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
        <div className="bg-gradient-to-br from-slate-900 to-brand-950 p-6 text-white text-center relative">
          {/* Language toggle at top right */}
          <div className="absolute top-4 right-4 rtl:right-auto rtl:left-4">
            <button
              onClick={() => setLanguage(language === 'en' ? 'fa' : 'en')}
              className="flex items-center space-x-1 rtl:space-x-reverse px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-xs text-white transition border border-white/20"
            >
              <Languages className="w-3.5 h-3.5 text-brand-300" />
              <span>{language === 'en' ? 'فارسی' : 'English'}</span>
            </button>
          </div>

          <div className="w-14 h-14 bg-brand-500/20 border border-brand-400/30 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-inner overflow-hidden">
            {branding.logoDataUrl ? (
              <img src={branding.logoDataUrl} alt="Clinic Logo" className="w-full h-full object-cover" />
            ) : (
              <Stethoscope className="w-8 h-8 text-brand-400" />
            )}
          </div>
          <h2 className="text-xl font-bold tracking-tight">{displayClinicName || t('login_title')}</h2>
          <p className="text-xs text-slate-300 mt-1">
            {subtitleParts.length > 0 ? subtitleParts.join(' — ') : t('login_subtitle')}
          </p>
        </div>

        <div className="p-6">
          {signedOutNotice && !error && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-center space-x-2 rtl:space-x-reverse">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{t('signed_out_notice')}</span>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t('login_email')}</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 rtl:left-auto rtl:right-3 top-3" />
                <input
                  type="email"
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 rtl:pl-3 rtl:pr-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none"
                  placeholder="doctor@clinic.com"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t('login_password')}</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 rtl:left-auto rtl:right-3 top-3" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 rtl:pl-3 rtl:pr-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none"
                  placeholder="••••••••"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-brand-600 hover:bg-brand-700 text-white font-medium text-sm rounded-lg shadow transition flex items-center justify-center space-x-2 rtl:space-x-reverse disabled:opacity-50"
            >
              <span>{loading ? t('saving') : t('btn_sign_in')}</span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </form>

          {/* Quick preset logins — shown ONLY when demoMode is active */}
          {branding.demoMode && (
            <div className="mt-6 pt-5 border-t border-slate-100">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
                {t('fast_demo_accounts')}
              </div>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => selectPreset('doctor@ortho.local', 'DoctorSecure123!')}
                  className="w-full text-left rtl:text-right p-2.5 rounded-lg border border-slate-200 hover:border-brand-300 hover:bg-brand-50/50 transition flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-900">
                      {displayDoctorName || t('doctor_role_badge')}
                    </span>
                    <span className="mx-2 text-[10px] px-1.5 py-0.5 bg-purple-100 text-purple-700 rounded font-medium">
                      {t('doctor_role_badge')}
                    </span>
                    <div className="text-[11px] text-slate-500">{t('doctor_desc')}</div>
                  </div>
                  <ShieldCheck className="w-4 h-4 text-purple-600 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => selectPreset('secretary@ortho.local', 'SecretarySecure123!')}
                  className="w-full text-left rtl:text-right p-2.5 rounded-lg border border-slate-200 hover:border-brand-300 hover:bg-brand-50/50 transition flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-900">Sarah Jenkins</span>
                    <span className="mx-2 text-[10px] px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded font-medium">
                      {t('lead_secretary_badge')}
                    </span>
                    <div className="text-[11px] text-slate-500">{t('secretary_desc')}</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180" />
                </button>
              </div>
            </div>
          )}
          <div className="mt-5 pt-3 border-t border-slate-100 text-center text-[11px] text-slate-400">
            {language === 'fa' ? 'توسعه‌یافته توسط ' : 'Built by '}
            <span className="font-semibold text-slate-500">aminestman</span>
            {language === 'fa' ? ' و ' : ' & '}
            <span className="font-semibold text-slate-500">Antigravity</span>
          </div>
        </div>
      </div>
    </div>
  );
};
