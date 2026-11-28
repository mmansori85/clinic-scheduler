import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { query, withTransaction } from '../../db/index.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { logAuditEvent } from '../../middleware/audit.js';
import {
  computeNationalIdHmac,
  encryptNationalId,
  decryptNationalId,
  maskNationalId,
  normalizeNationalId,
} from './crypto.js';
import { broadcast } from '../../realtime/index.js';

export const patientRoutes: FastifyPluginAsync = async (server) => {
  server.addHook('preHandler', authenticate);

  // Search patients (by national ID HMAC, name, or phone)
  server.get('/search', { preHandler: requirePermission('patients:read') }, async (request, reply) => {
    const { q } = request.query as { q?: string };
    if (!q || q.trim().length === 0) {
      return reply.send({ results: [] });
    }

    const trimmed = q.trim();
    const queryHmac = computeNationalIdHmac(trimmed);

    const res = await query(
      `SELECT id, id_type, issuing_country, full_name, date_of_birth, phone_number, email, is_archived, created_at,
              national_id_hmac = $1 AS is_exact_id_match
       FROM patients
       WHERE (national_id_hmac = $1 OR full_name ILIKE $2 OR phone_number ILIKE $2)
         AND is_archived = false
       ORDER BY is_exact_id_match DESC, full_name ASC
       LIMIT 25`,
      [queryHmac, `%${trimmed}%`]
    );

    return reply.send({
      results: res.rows.map(p => ({
        ...p,
        maskedNationalId: p.is_exact_id_match ? maskNationalId(trimmed) : '******',
      })),
    });
  });

  // List all patients with pagination
  server.get('/', { preHandler: requirePermission('patients:read') }, async (request, reply) => {
    const { page = '1', limit = '20', search = '' } = request.query as any;
    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)));
    const offset = (pageNum - 1) * limitNum;

    let countQuery = `SELECT COUNT(*) FROM patients WHERE is_archived = false`;
    let listQuery = `
      SELECT id, id_type, issuing_country, full_name, date_of_birth, phone_number, email, is_archived, created_at
      FROM patients
      WHERE is_archived = false
    `;
    const params: any[] = [];

    if (search.trim()) {
      const hmac = computeNationalIdHmac(search.trim());
      countQuery += ` AND (national_id_hmac = $1 OR full_name ILIKE $2 OR phone_number ILIKE $2)`;
      listQuery += ` AND (national_id_hmac = $1 OR full_name ILIKE $2 OR phone_number ILIKE $2)`;
      params.push(hmac, `%${search.trim()}%`);
    }

    listQuery += ` ORDER BY full_name ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    
    const countRes = await query(countQuery, params);
    const totalCount = parseInt(countRes.rows[0].count, 10);

    const listRes = await query(listQuery, [...params, limitNum, offset]);

    return reply.send({
      patients: listRes.rows.map(p => ({
        ...p,
        maskedNationalId: '******',
      })),
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: totalCount,
        totalPages: Math.ceil(totalCount / limitNum),
      },
    });
  });

  // Register new patient (with duplicate prevention & authenticated encryption)
  server.post('/', { preHandler: requirePermission('patients:write') }, async (request, reply) => {
    const schema = z.object({
      nationalId: z.string().min(3),
      idType: z.string().default('National ID'),
      issuingCountry: z.string().default('Iran'),
      fullName: z.string().min(2),
      dateOfBirth: z.string().optional(),
      phoneNumber: z.string().optional(),
      email: z.string().email().optional().or(z.literal('')),
      notes: z.string().optional(),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid patient demographic fields', errors: parsed.error.format() });
    }

    const { nationalId, idType, issuingCountry, fullName, dateOfBirth, phoneNumber, email, notes } = parsed.data;
    
    // Duplicate detection via keyed HMAC
    const hmac = computeNationalIdHmac(nationalId);

    const existing = await query(
      `SELECT id, full_name, phone_number, created_at FROM patients WHERE national_id_hmac = $1 AND is_archived = false`,
      [hmac]
    );

    if (existing.rowCount !== null && existing.rowCount > 0) {
      return reply.status(409).send({
        statusCode: 409,
        error: 'Conflict',
        message: 'A patient with this national identifier already exists in the system.',
        existingPatient: existing.rows[0],
      });
    }

    // Authenticated encryption of the raw identifier
    const { ciphertext, keyVersion } = encryptNationalId(nationalId);

    const res = await query(
      `INSERT INTO patients (
         encrypted_national_id, national_id_hmac, national_id_key_version,
         id_type, issuing_country, full_name, date_of_birth, phone_number, email, notes
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, id_type, issuing_country, full_name, date_of_birth, phone_number, email, notes, created_at`,
      [
        ciphertext,
        hmac,
        keyVersion,
        idType,
        issuingCountry,
        fullName,
        dateOfBirth || null,
        phoneNumber || null,
        email || null,
        notes || null,
      ]
    );

    const newPatient = res.rows[0];

    await logAuditEvent({
      actorUserId: request.user!.id,
      actorEmail: request.user!.email,
      action: 'PATIENT_CREATED',
      entityType: 'PATIENT',
      entityId: newPatient.id,
      sanitizedChangeData: {
        idType,
        issuingCountry,
        fullName,
        hasPhone: !!phoneNumber,
        hasEmail: !!email,
      },
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    broadcast('patient:created', { id: newPatient.id, fullName });

    return reply.status(201).send({
      patient: {
        ...newPatient,
        maskedNationalId: maskNationalId(nationalId),
      },
    });
  });

  // Get patient detail + chronological history across all locations
  server.get('/:id', { preHandler: requirePermission('patients:read') }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const patientRes = await query(
      `SELECT id, id_type, issuing_country, full_name, date_of_birth, phone_number, email, notes, is_archived, created_at
       FROM patients
       WHERE id = $1`,
      [id]
    );

    if (patientRes.rowCount === 0) {
      return reply.status(404).send({ message: 'Patient not found' });
    }

    const patient = patientRes.rows[0];

    // Fetch chronological appointment history across all locations
    const historyRes = await query(
      `SELECT a.id, a.event_type, a.start_time, a.end_time, a.status, a.notes, a.created_at,
              l.name as location_name, l.type as location_type,
              at.name as appointment_type_name, at.color_code,
              sd.procedure_name, sd.hospital_reference, sd.hospital_confirmation_status
       FROM appointments a
       JOIN locations l ON a.location_id = l.id
       LEFT JOIN appointment_types at ON a.appointment_type_id = at.id
       LEFT JOIN surgery_details sd ON a.id = sd.appointment_id
       WHERE a.patient_id = $1
       ORDER BY a.start_time DESC`,
      [id]
    );

    await logAuditEvent({
      actorUserId: request.user!.id,
      actorEmail: request.user!.email,
      action: 'PATIENT_READ_DETAIL',
      entityType: 'PATIENT',
      entityId: id,
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    return reply.send({
      patient: {
        ...patient,
        maskedNationalId: '******',
      },
      appointments: historyRes.rows,
    });
  });

  // Decrypt national identifier (HIGH SENSITIVITY - Requires explicit permission!)
  server.post('/:id/decrypt-national-id', { preHandler: requirePermission('patients:decrypt_national_id') }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const res = await query<{ encrypted_national_id: string; full_name: string }>(
      `SELECT encrypted_national_id, full_name FROM patients WHERE id = $1`,
      [id]
    );

    if (res.rowCount === 0) {
      return reply.status(404).send({ message: 'Patient not found' });
    }

    try {
      const plaintext = decryptNationalId(res.rows[0].encrypted_national_id);

      await logAuditEvent({
        actorUserId: request.user!.id,
        actorEmail: request.user!.email,
        action: 'PATIENT_DECRYPT_NATIONAL_ID',
        entityType: 'PATIENT',
        entityId: id,
        sanitizedChangeData: { patientName: res.rows[0].full_name },
        clientIp: request.ip,
        userAgent: request.headers['user-agent'] as string,
      });

      return reply.send({
        patientId: id,
        nationalId: plaintext,
      });
    } catch (err: any) {
      return reply.status(500).send({ message: 'Decryption failed: ' + err.message });
    }
  });

  // Update demographic details
  server.patch('/:id', { preHandler: requirePermission('patients:write') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const schema = z.object({
      fullName: z.string().min(2).optional(),
      dateOfBirth: z.string().optional(),
      phoneNumber: z.string().optional(),
      email: z.string().email().optional().or(z.literal('')),
      notes: z.string().optional(),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid update parameters' });
    }

    const d = parsed.data;
    const res = await query(
      `UPDATE patients
       SET full_name = COALESCE($1, full_name),
           date_of_birth = COALESCE($2, date_of_birth),
           phone_number = COALESCE($3, phone_number),
           email = COALESCE($4, email),
           notes = COALESCE($5, notes),
           updated_at = NOW()
       WHERE id = $6
       RETURNING id, full_name, date_of_birth, phone_number, email, notes, updated_at`,
      [d.fullName ?? null, d.dateOfBirth ?? null, d.phoneNumber ?? null, d.email ?? null, d.notes ?? null, id]
    );

    if (res.rowCount === 0) {
      return reply.status(404).send({ message: 'Patient not found' });
    }

    await logAuditEvent({
      actorUserId: request.user!.id,
      actorEmail: request.user!.email,
      action: 'PATIENT_UPDATED',
      entityType: 'PATIENT',
      entityId: id,
      sanitizedChangeData: d,
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    broadcast('patient:updated', { id, fullName: res.rows[0].full_name });

    return reply.send({ patient: res.rows[0] });
  });

  // Soft archive patient
  server.post('/:id/archive', { preHandler: requirePermission('patients:write') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await query(`UPDATE patients SET is_archived = true, updated_at = NOW() WHERE id = $1`, [id]);

    await logAuditEvent({
      actorUserId: request.user!.id,
      actorEmail: request.user!.email,
      action: 'PATIENT_ARCHIVED',
      entityType: 'PATIENT',
      entityId: id,
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    return reply.send({ message: 'Patient archived' });
  });
};
