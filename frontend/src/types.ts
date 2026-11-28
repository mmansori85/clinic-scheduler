export type UserRole = 'doctor' | 'secretary';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive?: boolean;
  permissions: string[];
}

export type LocationType = 'hospital' | 'private_office' | 'other';

export interface Location {
  id: string;
  name: string;
  type: LocationType;
  address?: string;
  iana_timezone: string;
  is_active: boolean;
}

export interface AppointmentType {
  id: string;
  name: string;
  default_duration_minutes: number;
  color_code: string;
  is_active: boolean;
}

export type AppointmentStatus =
  | 'scheduled'
  | 'confirmed'
  | 'arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_show'
  | 'rescheduled';

export type SurgeryHospitalStatus =
  | 'not_required'
  | 'pending'
  | 'awaiting_confirmation'
  | 'confirmed'
  | 'rejected';

export interface SurgeryDetails {
  id?: string;
  appointmentId?: string;
  procedureName: string;
  hospitalReference?: string;
  hospitalConfirmationStatus: SurgeryHospitalStatus;
  confirmationNotes?: string;
}

export interface CalendarEvent {
  id: string;
  patientId: string;
  patientName: string;
  patientPhone?: string;
  locationId: string;
  locationName: string;
  locationType: LocationType;
  appointmentTypeId?: string;
  appointmentTypeName?: string;
  colorCode: string;
  eventType: 'consultation' | 'surgery';
  startTime: string;
  endTime: string;
  status: AppointmentStatus;
  notes?: string;
  cancellationReason?: string;
  rescheduledToId?: string;
  rescheduledFromId?: string;
  surgery?: SurgeryDetails | null;
}

export interface Patient {
  id: string;
  id_type: string;
  issuing_country: string;
  full_name: string;
  date_of_birth?: string;
  phone_number?: string;
  email?: string;
  notes?: string;
  maskedNationalId?: string;
  is_archived?: boolean;
  created_at: string;
}

export interface WaitingListEntry {
  id: string;
  patient_id: string;
  patient_name: string;
  patient_phone?: string;
  appointment_type_id?: string;
  appointment_type_name?: string;
  preferred_location_id?: string;
  preferred_location_name?: string;
  preferred_start_date?: string;
  preferred_end_date?: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'active' | 'fulfilled' | 'cancelled';
  notes?: string;
  created_at: string;
}

export interface AvailabilityRule {
  id: string;
  location_id: string;
  location_name?: string;
  day_of_week: number; // 0=Sun, 1=Mon, ..., 6=Sat
  start_time: string;
  end_time: string;
  is_active: boolean;
}

export interface AvailabilityException {
  id: string;
  location_id?: string | null;
  location_name?: string;
  start_datetime: string;
  end_datetime: string;
  is_blocked: boolean;
  reason?: string;
}

export interface AuditLogEntry {
  id: string;
  actor_user_id?: string;
  actor_email: string;
  action: string;
  entity_type: string;
  entity_id?: string;
  sanitized_change_data?: Record<string, any>;
  client_ip?: string;
  created_at: string;
}

export interface DashboardStats {
  todayConsultations: number;
  todaySurgeries: number;
  pendingHospitalConfirmationsCount: number;
  pendingHospitalConfirmations: Array<{
    id: string;
    start_time: string;
    patient_name: string;
    hospital_name: string;
    procedure_name: string;
    hospital_confirmation_status: SurgeryHospitalStatus;
  }>;
  upcomingAppointments: Array<{
    id: string;
    event_type: 'consultation' | 'surgery';
    start_time: string;
    end_time: string;
    status: AppointmentStatus;
    patient_name: string;
    location_name: string;
    appointment_type_name?: string;
    procedure_name?: string;
    hospital_confirmation_status?: SurgeryHospitalStatus;
  }>;
  activeWaitingListCount: number;
  totalPatientsCount: number;
}
