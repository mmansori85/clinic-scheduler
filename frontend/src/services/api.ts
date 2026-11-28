import { User, CalendarEvent, Patient, Location, AppointmentType, DashboardStats, WaitingListEntry, AvailabilityRule, AvailabilityException, AuditLogEntry } from '../types';

const API_BASE = '/api/v1';

class ApiService {
  private token: string | null = localStorage.getItem('ortho_token');
  private onOfflineCallback?: (isOffline: boolean) => void;

  constructor() {
    window.addEventListener('online', () => this.handleNetworkChange(false));
    window.addEventListener('offline', () => this.handleNetworkChange(true));
  }

  setOfflineListener(cb: (isOffline: boolean) => void) {
    this.onOfflineCallback = cb;
  }

  private handleNetworkChange(isOffline: boolean) {
    if (this.onOfflineCallback) {
      this.onOfflineCallback(isOffline);
    }
  }

  setToken(token: string | null) {
    this.token = token;
    if (token) {
      localStorage.setItem('ortho_token', token);
    } else {
      localStorage.removeItem('ortho_token');
    }
  }

  getToken(): string | null {
    return this.token;
  }

  private async request<T = any>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const headers = new Headers(options.headers || {});
    if (options.body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    if (this.token) {
      headers.set('Authorization', `Bearer ${this.token}`);
    }

    try {
      const response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers,
        credentials: 'omit', // Using JWT in Authorization header for reliability
      });

      if (!response.ok) {
        let errData: any;
        try {
          errData = await response.json();
        } catch {
          errData = { message: response.statusText };
        }
        throw new Error(errData.message || `Request failed with status ${response.status}`);
      }

      return await response.json();
    } catch (err: any) {
      if (!window.navigator.onLine || err.message?.includes('Failed to fetch')) {
        this.handleNetworkChange(true);
      }
      throw err;
    }
  }

  // Auth
  async login(email: string, password: string): Promise<{ user: User; token: string }> {
    const res = await this.request<{ user: User; token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    this.setToken(res.token);
    return res;
  }

  async logout(): Promise<void> {
    try {
      await this.request('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({}),
      });
    } catch {
      // Always clear local token even if session expired or network is unavailable
    } finally {
      this.setToken(null);
    }
  }

  async getMe(): Promise<{ user: User }> {
    return this.request<{ user: User }>('/auth/me');
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<{ message: string }> {
    return this.request<{ message: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  }

  // Branding & Initial Practice Setup
  async getBranding(): Promise<{ isInitialized: boolean; branding: any }> {
    return this.request('/branding');
  }

  async completeSetup(payload: {
    doctorNameEn: string;
    doctorNameFa: string;
    clinicNameEn: string;
    clinicNameFa: string;
    specialtyEn: string;
    specialtyFa: string;
    logoDataUrl?: string | null;
    accentColor: string;
    email: string;
    password: string;
    loadDemoData: boolean;
  }): Promise<{ user: User; token: string; branding: any }> {
    const res = await this.request<{ user: User; token: string; branding: any }>('/branding/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    this.setToken(res.token);
    return res;
  }

  async updateBranding(payload: {
    doctorNameEn?: string;
    doctorNameFa?: string;
    clinicNameEn?: string;
    clinicNameFa?: string;
    specialtyEn?: string;
    specialtyFa?: string;
    logoDataUrl?: string | null;
    accentColor?: string;
  }): Promise<{ branding: any }> {
    return this.request('/branding', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  // Dashboard
  async getDashboardStats(): Promise<DashboardStats> {
    return this.request<DashboardStats>('/dashboard/stats');
  }

  // Calendar
  async getCalendarEvents(params: { from?: string; to?: string; locationId?: string; eventType?: string }): Promise<{ events: CalendarEvent[] }> {
    const query = new URLSearchParams();
    if (params.from) query.set('from', params.from);
    if (params.to) query.set('to', params.to);
    if (params.locationId) query.set('locationId', params.locationId);
    if (params.eventType) query.set('eventType', params.eventType);
    return this.request<{ events: CalendarEvent[] }>(`/calendar/events?${query.toString()}`);
  }

  // Appointments
  async createAppointment(data: {
    patientId: string;
    locationId: string;
    appointmentTypeId: string;
    startTime: string;
    durationMinutes?: number;
    endTime?: string;
    notes?: string;
    status?: string;
  }): Promise<{ appointment: any; warning?: string }> {
    return this.request('/appointments', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateAppointment(id: string, data: any): Promise<{ appointment: any }> {
    return this.request(`/appointments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async cancelAppointment(id: string, reason: string): Promise<{ appointment: any }> {
    return this.request(`/appointments/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  async rescheduleAppointment(id: string, data: {
    newStartTime: string;
    newEndTime?: string;
    newDurationMinutes?: number;
    newLocationId?: string;
    reason?: string;
  }): Promise<{ newAppointment: any }> {
    return this.request(`/appointments/${id}/reschedule`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Surgeries
  async getSurgeries(params?: { status?: string; hospitalId?: string }): Promise<{ surgeries: any[] }> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.hospitalId) query.set('hospitalId', params.hospitalId);
    return this.request(`/surgeries?${query.toString()}`);
  }

  async createSurgery(data: any): Promise<{ appointment: any; surgeryDetails: any }> {
    return this.request('/surgeries', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateSurgery(appointmentId: string, data: any): Promise<{ surgery: any }> {
    return this.request(`/surgeries/${appointmentId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  // Patients
  async searchPatients(q: string): Promise<{ results: Patient[] }> {
    return this.request(`/patients/search?q=${encodeURIComponent(q)}`);
  }

  async getPatients(params?: { page?: number; limit?: number; search?: string }): Promise<{ patients: Patient[]; pagination: any }> {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', params.page.toString());
    if (params?.limit) query.set('limit', params.limit.toString());
    if (params?.search) query.set('search', params.search);
    return this.request(`/patients?${query.toString()}`);
  }

  async getPatient(id: string): Promise<{ patient: Patient; appointments: any[] }> {
    return this.request(`/patients/${id}`);
  }

  async createPatient(data: {
    nationalId: string;
    idType?: string;
    issuingCountry?: string;
    fullName: string;
    dateOfBirth?: string;
    phoneNumber?: string;
    email?: string;
    notes?: string;
  }): Promise<{ patient: Patient }> {
    return this.request('/patients', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async decryptNationalId(patientId: string): Promise<{ nationalId: string }> {
    return this.request(`/patients/${patientId}/decrypt-national-id`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  async updatePatient(id: string, data: any): Promise<{ patient: Patient }> {
    return this.request(`/patients/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  // Locations & Appointment Types
  async getLocations(): Promise<{ locations: Location[] }> {
    return this.request('/locations');
  }

  async createLocation(data: any): Promise<{ location: Location }> {
    return this.request('/locations', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getAppointmentTypes(): Promise<{ appointmentTypes: AppointmentType[] }> {
    return this.request('/appointment-types');
  }

  async createAppointmentType(data: any): Promise<{ appointmentType: AppointmentType }> {
    return this.request('/appointment-types', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Availability
  async checkAvailability(data: {
    startTime: string;
    endTime: string;
    locationId: string;
    excludeAppointmentId?: string;
  }): Promise<{ valid: boolean; hasConflict: boolean; conflicts: any[]; withinWorkingHours: boolean; warning?: string; error?: string }> {
    return this.request('/availability/check', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getAvailabilityRules(): Promise<{ rules: AvailabilityRule[] }> {
    return this.request('/availability/rules');
  }

  async createAvailabilityRule(data: any): Promise<{ rule: AvailabilityRule }> {
    return this.request('/availability/rules', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async deleteAvailabilityRule(id: string): Promise<void> {
    await this.request(`/availability/rules/${id}`, { method: 'DELETE' });
  }

  async getAvailabilityExceptions(): Promise<{ exceptions: AvailabilityException[] }> {
    return this.request('/availability/exceptions');
  }

  async createAvailabilityException(data: any): Promise<{ exception: AvailabilityException }> {
    return this.request('/availability/exceptions', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async deleteAvailabilityException(id: string): Promise<void> {
    await this.request(`/availability/exceptions/${id}`, { method: 'DELETE' });
  }

  // Waiting List
  async getWaitingList(status?: string): Promise<{ entries: WaitingListEntry[] }> {
    const q = status ? `?status=${status}` : '';
    return this.request(`/waiting-list${q}`);
  }

  async createWaitingListEntry(data: any): Promise<{ entry: WaitingListEntry }> {
    return this.request('/waiting-list', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateWaitingListEntry(id: string, data: any): Promise<{ entry: WaitingListEntry }> {
    return this.request(`/waiting-list/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  // Notifications
  async getNotifications(): Promise<{ notifications: any[]; unreadCount: number }> {
    return this.request('/notifications');
  }

  async markNotificationRead(id: string): Promise<void> {
    await this.request(`/notifications/${id}/read`, { method: 'POST', body: JSON.stringify({}) });
  }

  async markAllNotificationsRead(): Promise<void> {
    await this.request('/notifications/read-all', { method: 'POST', body: JSON.stringify({}) });
  }

  // Audit
  async getAuditLogs(params?: any): Promise<{ logs: AuditLogEntry[]; pagination: any }> {
    const q = new URLSearchParams(params || {}).toString();
    return this.request(`/audit-logs?${q}`);
  }

  async exportAuditLogs(): Promise<{ logs: AuditLogEntry[] }> {
    return this.request('/audit-logs/export');
  }

  // Users & Permissions
  async getUsers(): Promise<{ users: User[] }> {
    return this.request('/users');
  }

  async createUser(data: any): Promise<{ user: User }> {
    return this.request('/users', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async setPermissionOverride(userId: string, permissionCode: string, isGranted: boolean): Promise<any> {
    return this.request(`/users/${userId}/permission-override`, {
      method: 'POST',
      body: JSON.stringify({ permissionCode, isGranted }),
    });
  }

  async getAllPermissions(): Promise<{ permissions: Array<{ code: string; description: string }> }> {
    return this.request('/users/permissions/all');
  }
}

export const api = new ApiService();
