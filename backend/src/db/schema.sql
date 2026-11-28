-- ORTHOPEDIC SURGEON APPOINTMENT MANAGEMENT PLATFORM
-- PostgreSQL Schema Definition

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- Types & Enums
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('doctor', 'secretary');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE location_type AS ENUM ('hospital', 'private_office', 'other');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE event_type AS ENUM ('consultation', 'surgery');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE appointment_status AS ENUM (
    'scheduled',
    'confirmed',
    'arrived',
    'in_progress',
    'completed',
    'cancelled',
    'no_show',
    'rescheduled'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE surgery_hospital_status AS ENUM (
    'not_required',
    'pending',
    'awaiting_confirmation',
    'confirmed',
    'rejected'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE waiting_list_priority AS ENUM ('low', 'medium', 'high', 'urgent');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE waiting_list_status AS ENUM ('active', 'fulfilled', 'cancelled');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  role user_role NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Permissions & Role Mapping
CREATE TABLE IF NOT EXISTS permissions (
  code VARCHAR(64) PRIMARY KEY,
  description VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role user_role NOT NULL,
  permission_code VARCHAR(64) NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  PRIMARY KEY (role, permission_code)
);

CREATE TABLE IF NOT EXISTS user_permission_overrides (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission_code VARCHAR(64) NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  is_granted BOOLEAN NOT NULL,
  PRIMARY KEY (user_id, permission_code)
);

-- 3. Locations
CREATE TABLE IF NOT EXISTS locations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  type location_type NOT NULL,
  address TEXT,
  iana_timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Appointment Types
CREATE TABLE IF NOT EXISTS appointment_types (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  default_duration_minutes INT NOT NULL CHECK (default_duration_minutes > 0),
  color_code VARCHAR(16) DEFAULT '#0284c7',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Patients
CREATE TABLE IF NOT EXISTS patients (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  encrypted_national_id TEXT NOT NULL,
  national_id_hmac VARCHAR(64) NOT NULL,
  national_id_key_version INT NOT NULL DEFAULT 1,
  id_type VARCHAR(64) NOT NULL DEFAULT 'National ID',
  issuing_country VARCHAR(64) NOT NULL DEFAULT 'Iran',
  full_name VARCHAR(255) NOT NULL,
  date_of_birth DATE,
  phone_number VARCHAR(64),
  email VARCHAR(255),
  notes TEXT,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_patients_national_id_hmac ON patients(national_id_hmac);
CREATE INDEX IF NOT EXISTS idx_patients_full_name ON patients(full_name);
CREATE INDEX IF NOT EXISTS idx_patients_phone ON patients(phone_number);

-- 6. Appointments & Exclusion Constraint (No surgeon overlap)
CREATE TABLE IF NOT EXISTS appointments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  patient_id UUID NOT NULL REFERENCES patients(id),
  location_id UUID NOT NULL REFERENCES locations(id),
  appointment_type_id UUID REFERENCES appointment_types(id),
  event_type event_type NOT NULL,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  status appointment_status NOT NULL DEFAULT 'scheduled',
  notes TEXT,
  rescheduled_to_id UUID REFERENCES appointments(id),
  rescheduled_from_id UUID REFERENCES appointments(id),
  cancellation_reason TEXT,
  created_by UUID REFERENCES users(id),
  updated_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_appointment_times CHECK (end_time > start_time)
);

-- Overlap Exclusion Constraint across all locations for active statuses!
DO $$ BEGIN
  ALTER TABLE appointments
  ADD CONSTRAINT no_overlapping_active_appointments
  EXCLUDE USING gist (
    tstzrange(start_time, end_time, '[)') WITH &&
  ) WHERE (status NOT IN ('cancelled', 'rescheduled'));
EXCEPTION
  WHEN duplicate_table THEN null;
  WHEN others THEN
    -- Fallback if btree_gist needs handling or already present
    RAISE NOTICE 'Constraint already exists or btree_gist error';
END $$;

CREATE INDEX IF NOT EXISTS idx_appointments_time_range ON appointments(start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments(patient_id);
CREATE INDEX IF NOT EXISTS idx_appointments_location ON appointments(location_id);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments(status);

-- 7. Surgery Details (1-to-1 extension of appointment)
CREATE TABLE IF NOT EXISTS surgery_details (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  appointment_id UUID UNIQUE NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  procedure_name VARCHAR(255) NOT NULL,
  hospital_reference VARCHAR(128),
  hospital_confirmation_status surgery_hospital_status NOT NULL DEFAULT 'pending',
  confirmation_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_surgery_confirmation_status ON surgery_details(hospital_confirmation_status);

-- 8. Availability Rules (Weekly recurring windows)
CREATE TABLE IF NOT EXISTS availability_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  day_of_week INT NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6), -- 0=Sunday
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_availability_times CHECK (end_time > start_time)
);

-- 9. Availability Exceptions (Specific date/time blocked or extra slots)
CREATE TABLE IF NOT EXISTS availability_exceptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  location_id UUID REFERENCES locations(id) ON DELETE CASCADE, -- NULL = surgeon-wide
  start_datetime TIMESTAMPTZ NOT NULL,
  end_datetime TIMESTAMPTZ NOT NULL,
  is_blocked BOOLEAN NOT NULL DEFAULT true, -- true = surgeon off / holiday; false = extra available slot
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_exception_times CHECK (end_datetime > start_datetime)
);

-- 10. Waiting List
CREATE TABLE IF NOT EXISTS waiting_list_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  patient_id UUID NOT NULL REFERENCES patients(id),
  appointment_type_id UUID REFERENCES appointment_types(id),
  preferred_location_id UUID REFERENCES locations(id),
  preferred_start_date DATE,
  preferred_end_date DATE,
  priority waiting_list_priority NOT NULL DEFAULT 'medium',
  status waiting_list_status NOT NULL DEFAULT 'active',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  type VARCHAR(64) NOT NULL DEFAULT 'system',
  related_entity_type VARCHAR(64),
  related_entity_id UUID,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);

-- 12. Audit Logs (Immutable, append-only)
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  actor_user_id UUID REFERENCES users(id),
  actor_email VARCHAR(255),
  action VARCHAR(64) NOT NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(64),
  sanitized_change_data JSONB,
  client_ip VARCHAR(64),
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);

-- Enforce Immutable Audit Trail via Trigger
CREATE OR REPLACE FUNCTION prevent_audit_log_modification()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are append-only. Modification or deletion is strictly prohibited.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
BEFORE UPDATE OR DELETE ON audit_logs
FOR EACH ROW
EXECUTE FUNCTION prevent_audit_log_modification();

-- 13. Practice Branding & Setup Configuration (Single-row global settings)
CREATE TABLE IF NOT EXISTS practice_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  clinic_name_en VARCHAR(255) NOT NULL DEFAULT 'Clinic Scheduler',
  clinic_name_fa VARCHAR(255) NOT NULL DEFAULT 'سامانه مدیریت مطب و جراحی',
  doctor_name_en VARCHAR(255) NOT NULL DEFAULT '',
  doctor_name_fa VARCHAR(255) NOT NULL DEFAULT '',
  specialty_en VARCHAR(255) NOT NULL DEFAULT 'Orthopedic Surgery',
  specialty_fa VARCHAR(255) NOT NULL DEFAULT 'جراحی و تخصص ارتوپدی',
  logo_data_url TEXT,
  accent_color VARCHAR(32) NOT NULL DEFAULT 'blue',
  demo_mode BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
