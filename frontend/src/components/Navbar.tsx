import React, { useState, useEffect } from 'react';
import { User } from '../types';
import { api } from '../services/api';
import { useI18n } from '../i18n/context';
import { useBranding } from '../branding/context';
import {
  Calendar,
  Bell,
  LogOut,
  Languages,
  KeyRound,
  Palette,
  HelpCircle,
  Clock,
  CheckCircle2,
  Users
} from 'lucide-react';
import { ChangePasswordModal } from './ChangePasswordModal';
import { BrandingSettingsModal } from './BrandingSettingsModal';

interface Props {
  user: User;
  onLogout: () => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isOffline: boolean;
}

export const Navbar: React.FC<Props> = ({ user, onLogout, activeTab, setActiveTab, isOffline }) => {
  const { language, setLanguage, calendarType, setCalendarType, t, formatTime } = useI18n();
  const { branding, displayClinicName, displayDoctorName, displaySpecialty } = useBranding();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showBrandingModal, setShowBrandingModal] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const fetchNotifications = async () => {
    try {
      const res = await api.getNotifications();
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // offline or error
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000);
    return () => clearInterval(interval);
  }, []);

  const handleMarkAllRead = async () => {
    await api.markAllNotificationsRead();
    setUnreadCount(0);
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
  };

  const navItems = [
    { id: 'dashboard', label: t('tab_dashboard') },
    { id: 'calendar', label: t('tab_calendar') },
    { id: 'patients', label: t('tab_patients') },
    { id: 'surgeries', label: t('tab_surgeries') },
    { id: 'waiting-list', label: t('tab_waiting_list') },
    { id: 'availability', label: t('tab_availability') },
    { id: 'locations', label: t('tab_locations') },
    ...(user.permissions.includes('audit:read') ? [{ id: 'audit', label: t('tab_audit') }] : []),
    ...(user.permissions.includes('users:manage') ? [{ id: 'users', label: t('tab_users') }] : []),
    { id: 'guide', label: t('tab_guide') },
  ];

  return (
    <header className="bg-slate-900 text-white shadow-lg sticky top-0 z-40">
      {/* Top Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Platform Info */}
          <div className="flex items-center space-x-3 rtl:space-x-reverse cursor-pointer" onClick={() => setActiveTab('dashboard')}>
            <div className="bg-brand-500 w-9 h-9 rounded-lg text-white shadow flex items-center justify-center overflow-hidden shrink-0">
              {branding.logoDataUrl ? (
                <img src={branding.logoDataUrl} alt="Clinic Logo" className="w-full h-full object-cover" />
              ) : (
                <Calendar className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="font-bold text-base tracking-tight text-white flex items-center space-x-2 rtl:space-x-reverse">
                <span>{displayClinicName}</span>
                {displaySpecialty && (
                  <span className="hidden md:inline-block text-xs font-normal px-2 py-0.5 rounded-full bg-brand-900 text-brand-200 border border-brand-700">
                    {displaySpecialty}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-400">
                {displayDoctorName || t('surgeon_subtitle')}
              </div>
            </div>
          </div>

          {/* Right actions */}
          <div className="flex items-center space-x-3 rtl:space-x-reverse">
            {/* Calendar System Switcher (Defaults to Solar Hijri) */}
            <button
              onClick={() => setCalendarType(calendarType === 'persian' ? 'gregorian' : 'persian')}
              className="flex items-center space-x-1.5 rtl:space-x-reverse px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-medium transition"
              title={t('calendar_system')}
            >
              <Calendar className="w-3.5 h-3.5 text-amber-400" />
              <span>{calendarType === 'persian' ? (language === 'fa' ? 'هجری خورشیدی' : 'Solar Hijri') : (language === 'fa' ? 'میلادی' : 'Gregorian')}</span>
            </button>

            {/* Language Switcher Pill */}
            <button
              onClick={() => setLanguage(language === 'en' ? 'fa' : 'en')}
              className="flex items-center space-x-1.5 rtl:space-x-reverse px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-medium transition"
              title="Toggle English / فارسی"
            >
              <Languages className="w-3.5 h-3.5 text-brand-400" />
              <span>{language === 'en' ? 'فارسی' : 'English'}</span>
            </button>

            {/* Online/Offline Status Indicator */}
            <div className="hidden sm:flex items-center space-x-1.5 rtl:space-x-reverse text-xs bg-slate-800 px-3 py-1.5 rounded-full border border-slate-700">
              <div className={`w-2 h-2 rounded-full ${isOffline ? 'bg-red-500 animate-ping' : 'bg-emerald-400'}`} />
              <span className={isOffline ? 'text-red-300' : 'text-slate-300'}>
                {isOffline ? t('offline_status') : t('online_status')}
              </span>
            </div>

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
                title={t('notifications')}
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {/* Notification Dropdown */}
              {showNotifications && (
                <div className="absolute right-0 rtl:right-auto rtl:left-0 mt-2 w-80 bg-white text-slate-800 rounded-xl shadow-2xl border border-slate-200 py-2 z-50">
                  <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between">
                    <span className="font-semibold text-sm">{t('notifications')}</span>
                    {unreadCount > 0 && (
                      <button
                        onClick={handleMarkAllRead}
                        className="text-xs text-brand-600 hover:underline"
                      >
                        {t('mark_all_read')}
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-500">{t('no_notifications')}</div>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className={`p-3 text-xs ${n.is_read ? 'bg-white' : 'bg-brand-50/50 font-medium'}`}>
                          <div className="text-slate-900 font-semibold mb-0.5">{n.title}</div>
                          <div className="text-slate-600">{n.message}</div>
                          <div className="text-[10px] text-slate-400 mt-1">
                            {formatTime(n.created_at)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Pill */}
            <div className="flex items-center space-x-2 rtl:space-x-reverse bg-slate-800/80 px-3 py-1.5 rounded-lg border border-slate-700/60">
              <div className="w-7 h-7 rounded-full bg-brand-600 flex items-center justify-center text-xs font-bold text-white uppercase">
                {user.fullName.charAt(0)}
              </div>
              <div className="text-left rtl:text-right hidden sm:block">
                <div className="text-xs font-semibold text-slate-200 leading-tight">{user.fullName}</div>
                <div className="text-[10px] text-slate-400 capitalize">
                  {user.role === 'doctor' ? (language === 'fa' ? 'پزشک جراح' : 'Doctor') : (language === 'fa' ? 'منشی' : 'Secretary')}
                </div>
              </div>
            </div>

            {/* Help / User Guide */}
            <button
              onClick={() => setActiveTab('guide')}
              className={`p-2 rounded-lg transition ${
                activeTab === 'guide'
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-400 hover:text-brand-400 hover:bg-slate-800'
              }`}
              title={t('tab_guide')}
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            {/* Branding Settings (Doctor only) */}
            {user.role === 'doctor' && (
              <button
                onClick={() => setShowBrandingModal(true)}
                className="p-2 text-slate-400 hover:text-brand-400 hover:bg-slate-800 rounded-lg transition"
                title={t('branding_settings_title')}
              >
                <Palette className="w-4 h-4" />
              </button>
            )}

            {/* Change Password */}
            <button
              onClick={() => setShowChangePassword(true)}
              className="p-2 text-slate-400 hover:text-brand-400 hover:bg-slate-800 rounded-lg transition"
              title={t('change_password_title')}
            >
              <KeyRound className="w-4 h-4" />
            </button>

            {/* Logout */}
            <button
              onClick={() => setShowLogoutConfirm(true)}
              className="p-2 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-lg transition"
              title={t('sign_out')}
            >
              <LogOut className="w-5 h-5 rtl:rotate-180" />
            </button>
          </div>
        </div>
      </div>

      {/* Branding Settings Modal */}
      <BrandingSettingsModal
        isOpen={showBrandingModal}
        onClose={() => setShowBrandingModal(false)}
      />

      {/* Change Password Modal */}
      <ChangePasswordModal
        isOpen={showChangePassword}
        onClose={() => setShowChangePassword(false)}
      />

      {/* Sign Out Confirmation Modal */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white text-slate-800 rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden border border-slate-200">
            <div className="p-5 space-y-3">
              <div className="flex items-center space-x-2.5 rtl:space-x-reverse">
                <div className="w-9 h-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                  <LogOut className="w-4 h-4 rtl:rotate-180" />
                </div>
                <h3 className="font-bold text-sm text-slate-900">{t('logout_confirm_title')}</h3>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {t('logout_confirm_desc')}
              </p>
              <div className="flex items-center justify-end space-x-2 rtl:space-x-reverse pt-2">
                <button
                  type="button"
                  onClick={() => setShowLogoutConfirm(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition"
                >
                  {t('cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowLogoutConfirm(false);
                    onLogout();
                  }}
                  className="px-4 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg shadow-xs transition"
                >
                  {t('logout_confirm_btn')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <nav className="bg-slate-800/90 border-t border-slate-700/80 px-4 sm:px-6 lg:px-8 overflow-x-auto">
        <div className="max-w-7xl mx-auto flex space-x-1 sm:space-x-3 rtl:space-x-reverse py-2">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-brand-500 text-white shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
};
