import bcrypt from 'bcryptjs';
import type pg from 'pg';
import { withTransaction } from './index.js';
import { computeNationalIdHmac, encryptNationalId } from '../modules/patients/crypto.js';

export const SYSTEM_PERMISSIONS = [
  { code: 'patients:read', description: 'View patient records and search results' },
  { code: 'patients:write', description: 'Create and update patient demographic details' },
  { code: 'patients:decrypt_national_id', description: 'Decrypt and view unmasked national identifiers' },
  { code: 'calendar:read', description: 'View surgeon calendar and schedules' },
  { code: 'appointments:create', description: 'Book new appointments and consultations' },
  { code: 'appointments:edit', description: 'Modify existing appointments and durations' },
  { code: 'appointments:cancel', description: 'Cancel scheduled appointments' },
  { code: 'appointments:reschedule', description: 'Reschedule appointments with linked history' },
  { code: 'surgeries:manage', description: 'Create and update surgery reservations and confirmation status' },
  { code: 'locations:manage', description: 'Manage hospital and clinic locations' },
  { code: 'appointment_types:manage', description: 'Configure appointment types and default durations' },
  { code: 'availability:manage', description: 'Configure weekly availability and block exceptions' },
  { code: 'users:manage', description: 'Manage user accounts, roles and permission overrides' },
  { code: 'audit:read', description: 'Access immutable security and access audit logs' },
];

export const DEFAULT_SECRETARY_PERMISSIONS = [
  'patients:read',
  'patients:write',
  'calendar:read',
  'appointments:create',
  'appointments:edit',
  'appointments:cancel',
  'appointments:reschedule',
  'surgeries:manage',
  'availability:manage',
];

/**
 * Ensures permissions and role_permissions rows are populated idempotently.
 */
export async function ensurePermissionsSeeded(client: pg.PoolClient): Promise<void> {
  for (const p of SYSTEM_PERMISSIONS) {
    await client.query(
      `INSERT INTO permissions (code, description)
       VALUES ($1, $2)
       ON CONFLICT (code) DO UPDATE SET description = EXCLUDED.description`,
      [p.code, p.description]
    );
  }

  for (const p of SYSTEM_PERMISSIONS) {
    await client.query(
      `INSERT INTO role_permissions (role, permission_code)
       VALUES ('doctor', $1)
       ON CONFLICT DO NOTHING`,
      [p.code]
    );
  }

  for (const code of DEFAULT_SECRETARY_PERMISSIONS) {
    await client.query(
      `INSERT INTO role_permissions (role, permission_code)
       VALUES ('secretary', $1)
       ON CONFLICT DO NOTHING`,
      [code]
    );
  }
}

/**
 * Seeds sensible default consultation types if none exist yet.
 */
export async function seedDefaultAppointmentTypes(client: pg.PoolClient): Promise<{
  initialId: string;
  followUpId: string;
  preOpId: string;
  urgentId: string;
}> {
  const existing = await client.query<{ id: string; name: string }>(
    `SELECT id, name FROM appointment_types ORDER BY name ASC`
  );
  if ((existing.rowCount ?? 0) >= 4) {
    return {
      initialId: existing.rows[0].id,
      followUpId: existing.rows[1].id,
      preOpId: existing.rows[2].id,
      urgentId: existing.rows[3].id,
    };
  }

  const typeInitial = await client.query<{ id: string }>(
    `INSERT INTO appointment_types (name, default_duration_minutes, color_code)
     VALUES ('Initial Consultation (New Patient)', 45, '#0284c7')
     RETURNING id`
  );
  const typeFollowUp = await client.query<{ id: string }>(
    `INSERT INTO appointment_types (name, default_duration_minutes, color_code)
     VALUES ('Follow-up / Post-Op Check', 20, '#059669')
     RETURNING id`
  );
  const typePreOp = await client.query<{ id: string }>(
    `INSERT INTO appointment_types (name, default_duration_minutes, color_code)
     VALUES ('Pre-Operative Clearance', 30, '#d97706')
     RETURNING id`
  );
  const typeUrgent = await client.query<{ id: string }>(
    `INSERT INTO appointment_types (name, default_duration_minutes, color_code)
     VALUES ('Urgent Assessment', 30, '#dc2626')
     RETURNING id`
  );

  return {
    initialId: typeInitial.rows[0].id,
    followUpId: typeFollowUp.rows[0].id,
    preOpId: typePreOp.rows[0].id,
    urgentId: typeUrgent.rows[0].id,
  };
}

/**
 * Optionally populates sample hospitals, secretaries, patients, appointments, surgeries, and waiting list entries
 * for evaluation or demo setups.
 */
export async function seedDemoDataForDoctor(
  client: pg.PoolClient,
  doctorId: string,
  primaryOfficeId: string,
  doctorDisplayName = 'Doctor'
): Promise<void> {
  const secretaryPasswordHash = await bcrypt.hash('SecretarySecure123!', 10);
  const emilyPasswordHash = await bcrypt.hash('EmilySecure123!', 10);

  const secRes = await client.query<{ id: string }>(
    `INSERT INTO users (email, password_hash, full_name, role)
     VALUES ('secretary@ortho.local', $1, 'Sarah Jenkins (Lead Secretary)', 'secretary')
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
     RETURNING id`,
    [secretaryPasswordHash]
  );
  const secretaryId = secRes.rows[0].id;

  await client.query(
    `INSERT INTO users (email, password_hash, full_name, role)
     VALUES ('emily@ortho.local', $1, 'Emily Davis (Office Secretary)', 'secretary')
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
    [emilyPasswordHash]
  );

  const locStJude = await client.query<{ id: string }>(
    `INSERT INTO locations (name, type, address, iana_timezone)
     VALUES ('St. Jude Memorial Hospital (OR Wing)', 'hospital', '100 Memorial Drive, Surgical Tower B', 'Asia/Tehran')
     RETURNING id`
  );
  const stJudeId = locStJude.rows[0].id;

  const locMetro = await client.query<{ id: string }>(
    `INSERT INTO locations (name, type, address, iana_timezone)
     VALUES ('Metro Health Surgical Pavilion', 'hospital', '450 Metro Boulevard, OR 3', 'Asia/Tehran')
     RETURNING id`
  );
  const metroId = locMetro.rows[0].id;

  const types = await seedDefaultAppointmentTypes(client);

  // Weekly recurring windows (0=Sun..6=Sat)
  const weeklyRules = [
    { loc: primaryOfficeId, day: 6, start: '08:30:00', end: '16:30:00' }, // Sat
    { loc: primaryOfficeId, day: 0, start: '08:30:00', end: '16:30:00' }, // Sun
    { loc: primaryOfficeId, day: 1, start: '08:30:00', end: '16:30:00' }, // Mon
    { loc: stJudeId, day: 2, start: '08:00:00', end: '15:00:00' },        // Tue OR
    { loc: primaryOfficeId, day: 3, start: '08:30:00', end: '17:00:00' }, // Wed
    { loc: metroId, day: 4, start: '08:00:00', end: '15:30:00' },         // Thu OR
  ];

  for (const r of weeklyRules) {
    await client.query(
      `INSERT INTO availability_rules (location_id, day_of_week, start_time, end_time)
       VALUES ($1, $2, $3, $4)`,
      [r.loc, r.day, r.start, r.end]
    );
  }

  const samplePatients = [
    {
      rawId: 'US-849-20-4192',
      country: 'US',
      idType: 'SSN',
      name: 'James Anderson',
      dob: '1978-04-12',
      phone: '+1 (555) 234-5678',
      email: 'j.anderson@example.com',
      notes: 'Right knee meniscus tear following sports injury.',
    },
    {
      rawId: 'US-392-11-8840',
      country: 'US',
      idType: 'SSN',
      name: 'Eleanor Vance',
      dob: '1965-09-24',
      phone: '+1 (555) 345-6789',
      email: 'eleanor.vance@example.com',
      notes: 'Severe bilateral osteoarthritis. Candidate for joint replacement.',
    },
    {
      rawId: 'CA-902-145-812',
      country: 'CA',
      idType: 'Health Card',
      name: 'Marcus Brody',
      dob: '1985-11-03',
      phone: '+1 (555) 456-7890',
      email: 'marcus.brody@example.com',
      notes: 'Left rotator cuff supraspinatus tear.',
    },
    {
      rawId: 'US-771-88-2941',
      country: 'US',
      idType: 'SSN',
      name: 'Sophia Martinez',
      dob: '1992-06-18',
      phone: '+1 (555) 567-8901',
      email: 'sophia.m@example.com',
      notes: 'Distal radius fracture - post-reduction checkup.',
    },
    {
      rawId: 'US-102-44-6632',
      country: 'US',
      idType: 'SSN',
      name: 'William Taylor',
      dob: '1954-01-30',
      phone: '+1 (555) 678-9012',
      email: 'will.taylor@example.com',
      notes: 'Hip impingement and chronic pelvic pain.',
    },
  ];

  const patientIds: string[] = [];
  for (const p of samplePatients) {
    const hmac = computeNationalIdHmac(p.rawId);
    const { ciphertext, keyVersion } = encryptNationalId(p.rawId);

    const pRes = await client.query<{ id: string }>(
      `INSERT INTO patients (
         encrypted_national_id, national_id_hmac, national_id_key_version,
         id_type, issuing_country, full_name, date_of_birth, phone_number, email, notes
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id`,
      [ciphertext, hmac, keyVersion, p.idType, p.country, p.name, p.dob, p.phone, p.email, p.notes]
    );
    patientIds.push(pRes.rows[0].id);
  }

  const now = new Date();
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0, 0));

  const c1Start = new Date(today);
  const c1End = new Date(today.getTime() + 45 * 60000);
  await client.query(
    `INSERT INTO appointments (
       patient_id, location_id, appointment_type_id, event_type, start_time, end_time,
       status, notes, created_by
     ) VALUES ($1, $2, $3, 'consultation', $4, $5, 'confirmed', 'Patient arriving with MRI scan disc', $6)`,
    [patientIds[0], primaryOfficeId, types.initialId, c1Start.toISOString(), c1End.toISOString(), secretaryId]
  );

  const c2Start = new Date(today.getTime() + 60 * 60000);
  const c2End = new Date(today.getTime() + 80 * 60000);
  await client.query(
    `INSERT INTO appointments (
       patient_id, location_id, appointment_type_id, event_type, start_time, end_time,
       status, notes, created_by
     ) VALUES ($1, $2, $3, 'consultation', $4, $5, 'scheduled', '6-week post-op assessment', $6)`,
    [patientIds[3], primaryOfficeId, types.followUpId, c2Start.toISOString(), c2End.toISOString(), secretaryId]
  );

  const c3Start = new Date(today.getTime() + 120 * 60000);
  const c3End = new Date(today.getTime() + 150 * 60000);
  await client.query(
    `INSERT INTO appointments (
       patient_id, location_id, appointment_type_id, event_type, start_time, end_time,
       status, notes, created_by
     ) VALUES ($1, $2, $3, 'consultation', $4, $5, 'scheduled', 'Pre-op physical assessment', $6)`,
    [patientIds[1], primaryOfficeId, types.preOpId, c3Start.toISOString(), c3End.toISOString(), secretaryId]
  );

  const tomorrow = new Date(today.getTime() + 24 * 3600000);
  const s1Start = new Date(tomorrow.getTime() - 30 * 60000);
  const s1End = new Date(tomorrow.getTime() + 150 * 60000);

  const surg1App = await client.query<{ id: string }>(
    `INSERT INTO appointments (
       patient_id, location_id, event_type, start_time, end_time,
       status, notes, created_by
     ) VALUES ($1, $2, 'surgery', $3, $4, 'scheduled', 'Left total knee arthroplasty (TKA)', $5)
     RETURNING id`,
    [patientIds[1], stJudeId, s1Start.toISOString(), s1End.toISOString(), secretaryId]
  );

  await client.query(
    `INSERT INTO surgery_details (
       appointment_id, procedure_name, hospital_reference, hospital_confirmation_status, confirmation_notes
     ) VALUES ($1, 'Total Knee Arthroplasty (Left)', 'OR-STJ-2026-904', 'confirmed', 'OR-1 and anesthesia team confirmed')`,
    [surg1App.rows[0].id]
  );

  const dayAfter = new Date(today.getTime() + 48 * 3600000);
  const s2Start = new Date(dayAfter);
  const s2End = new Date(dayAfter.getTime() + 120 * 60000);

  const surg2App = await client.query<{ id: string }>(
    `INSERT INTO appointments (
       patient_id, location_id, event_type, start_time, end_time,
       status, notes, created_by
     ) VALUES ($1, $2, 'surgery', $3, $4, 'scheduled', 'Arthroscopic rotator cuff repair', $5)
     RETURNING id`,
    [patientIds[2], metroId, s2Start.toISOString(), s2End.toISOString(), secretaryId]
  );

  await client.query(
    `INSERT INTO surgery_details (
       appointment_id, procedure_name, hospital_reference, hospital_confirmation_status, confirmation_notes
     ) VALUES ($1, 'Arthroscopic Rotator Cuff Repair (Left)', 'METRO-REQ-551', 'awaiting_confirmation', 'Hospital portal submission sent')`,
    [surg2App.rows[0].id]
  );

  await client.query(
    `INSERT INTO waiting_list_entries (
       patient_id, appointment_type_id, preferred_location_id, priority, status, notes
     ) VALUES ($1, $2, $3, 'urgent', 'active', 'Severe pain; requested any cancellation this week')`,
    [patientIds[4], types.urgentId, primaryOfficeId]
  );

  await client.query(
    `INSERT INTO waiting_list_entries (
       patient_id, appointment_type_id, preferred_location_id, priority, status, notes
     ) VALUES ($1, $2, $3, 'high', 'active', 'Wants earlier consultation before travel')`,
    [patientIds[3], types.followUpId, primaryOfficeId]
  );

  await client.query(
    `INSERT INTO notifications (
       user_id, title, message, type, related_entity_type, related_entity_id
     ) VALUES ($1, 'Pending Hospital Confirmation', 'Surgery for Marcus Brody at Metro Health is awaiting confirmation.', 'surgery_status', 'appointments', $2)`,
    [secretaryId, surg2App.rows[0].id]
  );

  await client.query(
    `INSERT INTO notifications (
       user_id, title, message, type
     ) VALUES ($1, 'System Ready', $2, 'system')`,
    [doctorId, `Sample clinical schedule loaded. Welcome, ${doctorDisplayName}.`]
  );
}

/**
 * Standalone CLI seed function for development / automated testing.
 */
export async function seedDatabase() {
  console.log('Seeding development demo dataset...');

  await withTransaction(async (client) => {
    await ensurePermissionsSeeded(client);

    const doctorPasswordHash = await bcrypt.hash('DoctorSecure123!', 10);
    const doctorRes = await client.query<{ id: string }>(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ('doctor@ortho.local', $1, 'Dr. Demo Surgeon', 'doctor')
       ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
       RETURNING id`,
      [doctorPasswordHash]
    );
    const doctorId = doctorRes.rows[0].id;

    await client.query(
      `INSERT INTO practice_settings (
         id, clinic_name_en, clinic_name_fa, doctor_name_en, doctor_name_fa,
         specialty_en, specialty_fa, accent_color, demo_mode
       ) VALUES (
         1, 'Demo Surgical Practice', 'کلینیک تخصصی نمونه', 'Dr. Demo Surgeon', 'دکتر نمونه',
         'Orthopedic Surgery', 'جراحی و تخصص ارتوپدی', 'blue', TRUE
       ) ON CONFLICT (id) DO NOTHING`
    );

    const locOffice = await client.query<{ id: string }>(
      `INSERT INTO locations (name, type, address, iana_timezone)
       VALUES ('Private Practice — Suite 402', 'private_office', '742 Evergreen Medical Park, Suite 402', 'Asia/Tehran')
       RETURNING id`
    );

    await seedDemoDataForDoctor(client, doctorId, locOffice.rows[0].id, 'Dr. Demo Surgeon');

    await client.query(
      `INSERT INTO audit_logs (
         actor_user_id, actor_email, action, entity_type, entity_id, sanitized_change_data, client_ip
       ) VALUES ($1, 'system', 'SYSTEM_INITIALIZE_AND_SEED', 'SYSTEM', 'SEED_V1', '{"status": "Database seeded"}'::jsonb, '127.0.0.1')`,
      [doctorId]
    );
  });

  console.log('Seeding completed successfully!');
}

const isDirectExecution =
  process.argv[1] &&
  (process.argv[1].endsWith('seed.ts') || process.argv[1].endsWith('seed.js'));

if (isDirectExecution) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seeding failed:', err);
      process.exit(1);
    });
}
