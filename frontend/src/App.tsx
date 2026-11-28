import React, { useState, useEffect } from 'react';
import { User, CalendarEvent, Patient } from './types';
import { api } from './services/api';
import { socketService } from './services/socket';
import { I18nProvider, useI18n } from './i18n/context';
import { BrandingProvider, useBranding } from './branding/context';

// Components
import { Navbar } from './components/Navbar';
import { OfflineBanner } from './components/OfflineBanner';
import { LoginModal } from './components/LoginModal';
import { SetupWizard } from './components/SetupWizard';
import { NewAppointmentModal } from './components/NewAppointmentModal';
import { NewSurgeryModal } from './components/NewSurgeryModal';
import { EventDetailModal } from './components/EventDetailModal';
import { PatientDetailModal } from './components/PatientDetailModal';
import { NewPatientModal } from './components/NewPatientModal';

// Pages
import { DashboardPage } from './pages/DashboardPage';
import { CalendarPage } from './pages/CalendarPage';
import { PatientsPage } from './pages/PatientsPage';
import { SurgeriesPage } from './pages/SurgeriesPage';
import { WaitingListPage } from './pages/WaitingListPage';
import { AvailabilityPage } from './pages/AvailabilityPage';
import { LocationsPage } from './pages/LocationsPage';
import { AuditPage } from './pages/AuditPage';
import { UsersPage } from './pages/UsersPage';
import { GuidePage } from './pages/GuidePage';

const AppContent: React.FC = () => {
  const { t, language } = useI18n();
  const { isInitialized, loadingBranding, displayClinicName, displayDoctorName } = useBranding();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [signedOutNotice, setSignedOutNotice] = useState(false);

  // Modals state
  const [isNewAppointmentOpen, setIsNewAppointmentOpen] = useState(false);
  const [isNewSurgeryOpen, setIsNewSurgeryOpen] = useState(false);
  const [isNewPatientOpen, setIsNewPatientOpen] = useState(false);
  
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedEventData, setSelectedEventData] = useState<CalendarEvent | null>(null);
  
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [bookingPrefillPatientId, setBookingPrefillPatientId] = useState<string | undefined>();
  const [bookingPrefillDate, setBookingPrefillDate] = useState<string | undefined>();

  // Global refresh counter triggered by Socket.IO
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    api.setOfflineListener((offline) => setIsOffline(offline));
    checkAuth();
    socketService.connect();

    const unsubCalendar = socketService.subscribe('calendar:updated', () => setRefreshKey((k) => k + 1));
    const unsubApp = socketService.subscribe('appointment:created', () => setRefreshKey((k) => k + 1));
    const unsubSurgery = socketService.subscribe('surgery:status_updated', () => setRefreshKey((k) => k + 1));

    return () => {
      unsubCalendar();
      unsubApp();
      unsubSurgery();
      socketService.disconnect();
    };
  }, []);

  const checkAuth = async () => {
    try {
      if (api.getToken()) {
        const res = await api.getMe();
        setCurrentUser(res.user);
      }
    } catch {
      api.setToken(null);
    } finally {
      setLoadingUser(false);
    }
  };

  const handleSelectEvent = async (id: string) => {
    setSelectedEventId(id);
    try {
      const res = await api.getCalendarEvents({ from: new Date(0).toISOString() });
      const found = res.events.find((e) => e.id === id);
      if (found) {
        setSelectedEventData(found);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleOpenAppointmentModal = (date?: string, patientId?: string) => {
    setBookingPrefillDate(date);
    setBookingPrefillPatientId(patientId);
    setIsNewAppointmentOpen(true);
  };

  const handleOpenSurgeryModal = (date?: string, patientId?: string) => {
    setBookingPrefillDate(date);
    setBookingPrefillPatientId(patientId);
    setIsNewSurgeryOpen(true);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } finally {
      socketService.disconnect();
      setCurrentUser(null);
      setActiveTab('dashboard');
      setSelectedEventId(null);
      setSelectedEventData(null);
      setSelectedPatientId(null);
      setSignedOutNotice(true);
    }
  };

  const handleAuthSuccess = (user: User) => {
    setSignedOutNotice(false);
    setCurrentUser(user);
    socketService.connect();
  };

  if (loadingUser || loadingBranding) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white text-sm">
        {language === 'fa' ? 'در حال بارگذاری سامانه...' : 'Loading practice workspace...'}
      </div>
    );
  }

  if (!isInitialized) {
    return <SetupWizard onComplete={handleAuthSuccess} />;
  }

  if (!currentUser) {
    return <LoginModal onSuccess={handleAuthSuccess} signedOutNotice={signedOutNotice} />;
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans">
      <OfflineBanner isOffline={isOffline} />

      <Navbar
        user={currentUser}
        onLogout={handleLogout}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isOffline={isOffline}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'dashboard' && (
          <DashboardPage
            key={refreshKey}
            onOpenNewAppointment={() => handleOpenAppointmentModal()}
            onOpenNewSurgery={() => handleOpenSurgeryModal()}
            onOpenNewPatient={() => setIsNewPatientOpen(true)}
            onSelectEvent={handleSelectEvent}
            onSelectPatient={(pid) => setSelectedPatientId(pid)}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarPage
            key={refreshKey}
            onSelectEvent={handleSelectEvent}
            onNewAppointment={(date) => handleOpenAppointmentModal(date)}
            onNewSurgery={(date) => handleOpenSurgeryModal(date)}
          />
        )}

        {activeTab === 'patients' && (
          <PatientsPage
            key={refreshKey}
            currentUser={currentUser}
            onSelectPatient={(pid) => setSelectedPatientId(pid)}
            onOpenNewPatient={() => setIsNewPatientOpen(true)}
            onBookAppointment={(pid) => handleOpenAppointmentModal(undefined, pid)}
          />
        )}

        {activeTab === 'surgeries' && (
          <SurgeriesPage
            key={refreshKey}
            onSelectEvent={handleSelectEvent}
            onNewSurgery={() => handleOpenSurgeryModal()}
          />
        )}

        {activeTab === 'waiting-list' && (
          <WaitingListPage
            key={refreshKey}
            onBookAppointmentForPatient={(pid) => handleOpenAppointmentModal(undefined, pid)}
          />
        )}

        {activeTab === 'availability' && (
          <AvailabilityPage
            key={refreshKey}
            currentUser={currentUser}
          />
        )}

        {activeTab === 'locations' && (
          <LocationsPage
            key={refreshKey}
            currentUser={currentUser}
          />
        )}

        {activeTab === 'audit' && (
          <AuditPage
            key={refreshKey}
            currentUser={currentUser}
          />
        )}

        {activeTab === 'users' && (
          <UsersPage
            key={refreshKey}
            currentUser={currentUser}
          />
        )}

        {activeTab === 'guide' && (
          <GuidePage
            currentUser={currentUser}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}
      </main>

      {/* Global Modals */}
      <NewAppointmentModal
        isOpen={isNewAppointmentOpen}
        onClose={() => setIsNewAppointmentOpen(false)}
        onSuccess={() => setRefreshKey((k) => k + 1)}
        initialDate={bookingPrefillDate}
        initialPatientId={bookingPrefillPatientId}
      />

      <NewSurgeryModal
        isOpen={isNewSurgeryOpen}
        onClose={() => setIsNewSurgeryOpen(false)}
        onSuccess={() => setRefreshKey((k) => k + 1)}
        initialDate={bookingPrefillDate}
        initialPatientId={bookingPrefillPatientId}
      />

      <NewPatientModal
        isOpen={isNewPatientOpen}
        onClose={() => setIsNewPatientOpen(false)}
        onSuccess={() => setRefreshKey((k) => k + 1)}
      />

      <EventDetailModal
        event={selectedEventData}
        onClose={() => {
          setSelectedEventId(null);
          setSelectedEventData(null);
        }}
        onRefresh={() => setRefreshKey((k) => k + 1)}
      />

      <PatientDetailModal
        patientId={selectedPatientId}
        currentUser={currentUser}
        onClose={() => setSelectedPatientId(null)}
        onBookAppointment={(pid) => handleOpenAppointmentModal(undefined, pid)}
      />

      <footer className="bg-white border-t border-slate-200 py-3 px-4 text-center text-xs text-slate-500 flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
        <span>{displayClinicName}</span>
        <span>•</span>
        <span>{displayDoctorName || t('surgeon_subtitle')}</span>
        <span>•</span>
        <span>{t('online_status')}</span>
        <span className="text-slate-300">|</span>
        <span className="text-slate-400">
          {language === 'fa' ? 'توسعه‌یافته توسط ' : 'Powered by '}
          <span className="font-semibold text-slate-600">aminestman</span>
          {language === 'fa' ? ' و ' : ' & '}
          <span className="font-semibold text-slate-600">Antigravity</span>
        </span>
      </footer>
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <I18nProvider>
      <BrandingProvider>
        <AppContent />
      </BrandingProvider>
    </I18nProvider>
  );
};

export default App;
