import type { FastifyPluginAsync } from 'fastify';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { query, withTransaction } from '../../db/index.js';
import { config } from '../../config/index.js';
import { authenticate, getUserPermissions } from '../../middleware/auth.js';
import { logAuditEvent } from '../../middleware/audit.js';
import {
  ensurePermissionsSeeded,
  seedDefaultAppointmentTypes,
  seedDemoDataForDoctor,
} from '../../db/seed.js';

const ACCENT_COLORS = ['blue', 'teal', 'emerald', 'indigo', 'rose', 'amber'] as const;

const logoSchema = z
  .string()
  .max(700000, 'Logo image is too large (max ~500 KB)')
  .refine((val) => val.startsWith('data:image/'), 'Logo must be a valid image data URL')
  .nullable()
  .optional();

const setupSchema = z
  .object({
    doctorNameEn: z.string().trim().max(255).optional().default(''),
    doctorNameFa: z.string().trim().max(255).optional().default(''),
    clinicNameEn: z.string().trim().max(255).optional().default(''),
    clinicNameFa: z.string().trim().max(255).optional().default(''),
    specialtyEn: z.string().trim().max(255).optional().default('Orthopedic Surgery'),
    specialtyFa: z.string().trim().max(255).optional().default('جراحی و تخصص ارتوپدی'),
    logoDataUrl: logoSchema,
    accentColor: z.enum(ACCENT_COLORS).optional().default('blue'),
    email: z.string().trim().email(),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    loadDemoData: z.boolean().optional().default(false),
  })
  .refine((d) => Boolean(d.doctorNameEn || d.doctorNameFa), {
    message: 'Please provide the doctor name in English or Farsi',
  });

const updateBrandingSchema = z
  .object({
    doctorNameEn: z.string().trim().max(255).optional(),
    doctorNameFa: z.string().trim().max(255).optional(),
    clinicNameEn: z.string().trim().max(255).optional(),
    clinicNameFa: z.string().trim().max(255).optional(),
    specialtyEn: z.string().trim().max(255).optional(),
    specialtyFa: z.string().trim().max(255).optional(),
    logoDataUrl: logoSchema,
    accentColor: z.enum(ACCENT_COLORS).optional(),
  })
  .refine(
    (d) =>
      d.doctorNameEn === undefined ||
      d.doctorNameFa === undefined ||
      Boolean(d.doctorNameEn || d.doctorNameFa),
    { message: 'Doctor name cannot be empty in both languages' }
  );

interface PracticeSettingsRow {
  clinic_name_en: string;
  clinic_name_fa: string;
  doctor_name_en: string;
  doctor_name_fa: string;
  specialty_en: string;
  specialty_fa: string;
  logo_data_url: string | null;
  accent_color: (typeof ACCENT_COLORS)[number];
  demo_mode: boolean;
}

function serializeBranding(row?: Partial<PracticeSettingsRow> | null, fallbackDoctorName = '') {
  return {
    clinicNameEn: row?.clinic_name_en || 'Clinic Scheduler',
    clinicNameFa: row?.clinic_name_fa || 'سامانه مدیریت مطب و جراحی',
    doctorNameEn: row?.doctor_name_en ?? fallbackDoctorName,
    doctorNameFa: row?.doctor_name_fa || '',
    specialtyEn: row?.specialty_en || 'Orthopedic Surgery',
    specialtyFa: row?.specialty_fa || 'جراحی و تخصص ارتوپدی',
    logoDataUrl: row?.logo_data_url ?? null,
    accentColor: row?.accent_color || 'blue',
    demoMode: Boolean(row?.demo_mode),
  };
}

export const brandingRoutes: FastifyPluginAsync = async (server) => {
  // Public endpoint used before login / during first-run setup
  server.get('/', async (_request, reply) => {
    const docCountRes = await query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM users WHERE role = 'doctor'`
    );
    const isInitialized = (docCountRes.rows[0]?.count ?? 0) > 0;

    const settingsRes = await query<PracticeSettingsRow>(
      `SELECT clinic_name_en, clinic_name_fa, doctor_name_en, doctor_name_fa,
              specialty_en, specialty_fa, logo_data_url, accent_color, demo_mode
       FROM practice_settings WHERE id = 1`
    );

    let fallbackDoctor = '';
    if (isInitialized && settingsRes.rowCount === 0) {
      const firstDoc = await query<{ full_name: string }>(
        `SELECT full_name FROM users WHERE role = 'doctor' ORDER BY created_at ASC LIMIT 1`
      );
      fallbackDoctor = firstDoc.rows[0]?.full_name || '';
    }

    return reply.send({
      isInitialized,
      branding: serializeBranding(settingsRes.rows[0], fallbackDoctor),
    });
  });

  // First-Run Setup Wizard completion endpoint (only allowed when no doctor exists yet)
  server.post('/setup', async (request, reply) => {
    const docCountRes = await query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM users WHERE role = 'doctor'`
    );
    if ((docCountRes.rows[0]?.count ?? 0) > 0) {
      return reply.status(403).send({
        statusCode: 403,
        message: 'Practice setup has already been completed. Please sign in instead.',
      });
    }

    const parse = setupSchema.safeParse(request.body);
    if (!parse.success) {
      return reply.status(400).send({
        statusCode: 400,
        message: parse.error.issues[0]?.message || 'Invalid setup fields',
      });
    }

    const data = parse.data;
    const primaryDoctorName = data.doctorNameEn || data.doctorNameFa;
    const clinicNameEn = data.clinicNameEn || data.doctorNameEn || 'Clinical Practice';
    const clinicNameFa = data.clinicNameFa || data.doctorNameFa || 'مطب تخصصی';
    const specialtyEn = data.specialtyEn || 'Orthopedic Surgery';
    const specialtyFa = data.specialtyFa || 'جراحی و تخصص ارتوپدی';

    const passwordHash = await bcrypt.hash(data.password, 10);

    const result = await withTransaction(async (client) => {
      await ensurePermissionsSeeded(client);

      const userRes = await client.query<{
        id: string;
        email: string;
        full_name: string;
        role: 'doctor' | 'secretary';
      }>(
        `INSERT INTO users (email, password_hash, full_name, role)
         VALUES ($1, $2, $3, 'doctor')
         RETURNING id, email, full_name, role`,
        [data.email, passwordHash, primaryDoctorName]
      );
      const user = userRes.rows[0];

      const settingsRes = await client.query<PracticeSettingsRow>(
        `INSERT INTO practice_settings (
           id, clinic_name_en, clinic_name_fa, doctor_name_en, doctor_name_fa,
           specialty_en, specialty_fa, logo_data_url, accent_color, demo_mode, updated_at
         ) VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
         ON CONFLICT (id) DO UPDATE SET
           clinic_name_en = EXCLUDED.clinic_name_en,
           clinic_name_fa = EXCLUDED.clinic_name_fa,
           doctor_name_en = EXCLUDED.doctor_name_en,
           doctor_name_fa = EXCLUDED.doctor_name_fa,
           specialty_en = EXCLUDED.specialty_en,
           specialty_fa = EXCLUDED.specialty_fa,
           logo_data_url = EXCLUDED.logo_data_url,
           accent_color = EXCLUDED.accent_color,
           demo_mode = EXCLUDED.demo_mode,
           updated_at = NOW()
         RETURNING *`,
        [
          clinicNameEn,
          clinicNameFa,
          data.doctorNameEn,
          data.doctorNameFa,
          specialtyEn,
          specialtyFa,
          data.logoDataUrl ?? null,
          data.accentColor,
          data.loadDemoData,
        ]
      );

      // Ensure primary clinic location & default consultation types exist
      const existingLoc = await client.query<{ id: string }>(
        `SELECT id FROM locations ORDER BY created_at ASC LIMIT 1`
      );
      let primaryOfficeId: string;
      if ((existingLoc.rowCount ?? 0) > 0) {
        primaryOfficeId = existingLoc.rows[0].id;
      } else {
        const locName = data.clinicNameFa && !data.clinicNameEn ? clinicNameFa : clinicNameEn;
        const locRes = await client.query<{ id: string }>(
          `INSERT INTO locations (name, type, address, iana_timezone)
           VALUES ($1, 'private_office', 'Primary Clinic Suite', 'Asia/Tehran')
           RETURNING id`,
          [locName]
        );
        primaryOfficeId = locRes.rows[0].id;
      }

      await seedDefaultAppointmentTypes(client);

      if (data.loadDemoData) {
        await seedDemoDataForDoctor(client, user.id, primaryOfficeId, primaryDoctorName);
      }

      return { user, settings: settingsRes.rows[0] };
    });

    const permissions = await getUserPermissions(result.user.id, result.user.role);
    const token = jwt.sign(
      {
        sub: result.user.id,
        email: result.user.email,
        role: result.user.role,
      },
      config.jwtSecret,
      { expiresIn: '12h' }
    );

    reply.setCookie('auth_token', token, {
      path: '/',
      httpOnly: true,
      secure: config.nodeEnv === 'production',
      sameSite: 'lax',
      maxAge: 12 * 3600,
    });

    await logAuditEvent({
      actorUserId: result.user.id,
      actorEmail: result.user.email,
      action: 'SYSTEM_INITIALIZED',
      entityType: 'PRACTICE_SETTINGS',
      entityId: '1',
      sanitizedChangeData: {
        clinicNameEn,
        clinicNameFa,
        accentColor: data.accentColor,
        loadDemoData: data.loadDemoData,
      },
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    return reply.status(201).send({
      user: {
        id: result.user.id,
        email: result.user.email,
        fullName: result.user.full_name,
        role: result.user.role,
        permissions,
      },
      token,
      branding: serializeBranding(result.settings),
    });
  });

  // Doctor-only endpoint to customize practice branding anytime
  server.patch('/', { preHandler: authenticate }, async (request, reply) => {
    if (request.user?.role !== 'doctor') {
      return reply.status(403).send({
        statusCode: 403,
        message: 'Only the attending doctor can update practice branding settings.',
      });
    }

    const parse = updateBrandingSchema.safeParse(request.body);
    if (!parse.success) {
      return reply.status(400).send({
        statusCode: 400,
        message: parse.error.issues[0]?.message || 'Invalid branding settings',
      });
    }

    const input = parse.data;
    const currentRes = await query<PracticeSettingsRow>(
      `SELECT clinic_name_en, clinic_name_fa, doctor_name_en, doctor_name_fa,
              specialty_en, specialty_fa, logo_data_url, accent_color, demo_mode
       FROM practice_settings WHERE id = 1`
    );
    const cur = serializeBranding(currentRes.rows[0], request.user.fullName);

    const nextDoctorEn = input.doctorNameEn !== undefined ? input.doctorNameEn : cur.doctorNameEn;
    const nextDoctorFa = input.doctorNameFa !== undefined ? input.doctorNameFa : cur.doctorNameFa;
    if (!nextDoctorEn && !nextDoctorFa) {
      return reply.status(400).send({
        statusCode: 400,
        message: 'Please provide the doctor name in English or Farsi.',
      });
    }

    const nextClinicEn =
      input.clinicNameEn !== undefined
        ? input.clinicNameEn || nextDoctorEn || 'Clinic Scheduler'
        : cur.clinicNameEn;
    const nextClinicFa =
      input.clinicNameFa !== undefined
        ? input.clinicNameFa || nextDoctorFa || 'سامانه مدیریت مطب و جراحی'
        : cur.clinicNameFa;
    const nextSpecEn = input.specialtyEn !== undefined ? input.specialtyEn : cur.specialtyEn;
    const nextSpecFa = input.specialtyFa !== undefined ? input.specialtyFa : cur.specialtyFa;
    const nextLogo = input.logoDataUrl !== undefined ? input.logoDataUrl : cur.logoDataUrl;
    const nextAccent = input.accentColor !== undefined ? input.accentColor : cur.accentColor;

    const updated = await withTransaction(async (client) => {
      const res = await client.query<PracticeSettingsRow>(
        `INSERT INTO practice_settings (
           id, clinic_name_en, clinic_name_fa, doctor_name_en, doctor_name_fa,
           specialty_en, specialty_fa, logo_data_url, accent_color, demo_mode, updated_at
         ) VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
         ON CONFLICT (id) DO UPDATE SET
           clinic_name_en = EXCLUDED.clinic_name_en,
           clinic_name_fa = EXCLUDED.clinic_name_fa,
           doctor_name_en = EXCLUDED.doctor_name_en,
           doctor_name_fa = EXCLUDED.doctor_name_fa,
           specialty_en = EXCLUDED.specialty_en,
           specialty_fa = EXCLUDED.specialty_fa,
           logo_data_url = EXCLUDED.logo_data_url,
           accent_color = EXCLUDED.accent_color,
           updated_at = NOW()
         RETURNING *`,
        [
          nextClinicEn,
          nextClinicFa,
          nextDoctorEn,
          nextDoctorFa,
          nextSpecEn,
          nextSpecFa,
          nextLogo,
          nextAccent,
          cur.demoMode,
        ]
      );

      const primaryName = nextDoctorEn || nextDoctorFa;
      await client.query(`UPDATE users SET full_name = $1, updated_at = NOW() WHERE id = $2`, [
        primaryName,
        request.user!.id,
      ]);

      return res.rows[0];
    });

    await logAuditEvent({
      actorUserId: request.user.id,
      actorEmail: request.user.email,
      action: 'BRANDING_UPDATED',
      entityType: 'PRACTICE_SETTINGS',
      entityId: '1',
      sanitizedChangeData: {
        clinicNameEn: nextClinicEn,
        clinicNameFa: nextClinicFa,
        doctorNameEn: nextDoctorEn,
        doctorNameFa: nextDoctorFa,
        accentColor: nextAccent,
        hasLogo: Boolean(nextLogo),
      },
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    return reply.send({ branding: serializeBranding(updated) });
  });
};
