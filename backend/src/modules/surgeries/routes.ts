import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { query, withTransaction } from '../../db/index.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { logAuditEvent } from '../../middleware/audit.js';
import { checkSurgeonAvailability } from '../availability/service.js';
import { broadcast } from '../../realtime/index.js';

export const surgeryRoutes: FastifyPluginAsync = async (server) => {
  server.addHook('preHandler', authenticate);

  // List surgery reservations
  server.get('/', { preHandler: requirePermission('surgeries:manage') }, async (request, reply) => {
    const { status, hospitalId } = request.query as { status?: string; hospitalId?: string };

    let sql = `
      SELECT a.id as appointment_id, a.start_time, a.end_time, a.status as appointment_status,
             a.notes as appointment_notes, a.created_at,
             p.id as patient_id, p.full_name as patient_name, p.phone_number as patient_phone,
             l.id as location_id, l.name as hospital_name, l.address as hospital_address,
             sd.id as surgery_id, sd.procedure_name, sd.hospital_reference,
             sd.hospital_confirmation_status, sd.confirmation_notes
      FROM appointments a
      JOIN patients p ON a.patient_id = p.id
      JOIN locations l ON a.location_id = l.id
      JOIN surgery_details sd ON a.id = sd.appointment_id
      WHERE a.event_type = 'surgery'
    `;
    const params: any[] = [];

    if (status && status !== 'all') {
      params.push(status);
      sql += ` AND sd.hospital_confirmation_status = $${params.length}`;
    }
    if (hospitalId && hospitalId !== 'all') {
      params.push(hospitalId);
      sql += ` AND a.location_id = $${params.length}`;
    }

    sql += ` ORDER BY a.start_time ASC`;

    const res = await query(sql, params);
    return reply.send({ surgeries: res.rows });
  });

  // Create new surgery reservation
  server.post('/', { preHandler: requirePermission('surgeries:manage') }, async (request, reply) => {
    const schema = z.object({
      patientId: z.string().uuid(),
      locationId: z.string().uuid(), // Hospital
      procedureName: z.string().min(2),
      hospitalReference: z.string().optional(),
      startTime: z.string().datetime(),
      endTime: z.string().datetime(),
      hospitalConfirmationStatus: z.enum([
        'not_required',
        'pending',
        'awaiting_confirmation',
        'confirmed',
        'rejected',
      ]).default('pending'),
      confirmationNotes: z.string().optional(),
      notes: z.string().optional(),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid surgery reservation data', errors: parsed.error.format() });
    }

    const {
      patientId,
      locationId,
      procedureName,
      hospitalReference,
      startTime,
      endTime,
      hospitalConfirmationStatus,
      confirmationNotes,
      notes,
    } = parsed.data;

    const start = new Date(startTime);
    const end = new Date(endTime);

    if (end <= start) {
      return reply.status(400).send({ message: 'Surgery end time must be after start time' });
    }

    // Check surgeon availability
    const avail = await checkSurgeonAvailability(start, end, locationId);
    if (!avail.valid) {
      return reply.status(409).send({
        statusCode: 409,
        error: 'Scheduling Conflict',
        message: avail.error,
        conflicts: avail.conflicts,
      });
    }

    const newSurgery = await withTransaction(async (client) => {
      // 1. Insert appointment row
      const appRes = await client.query(
        `INSERT INTO appointments (
           patient_id, location_id, event_type, start_time, end_time,
           status, notes, created_by
         ) VALUES ($1, $2, 'surgery', $3, $4, 'scheduled', $5, $6)
         RETURNING *`,
        [patientId, locationId, start.toISOString(), end.toISOString(), notes || null, request.user!.id]
      );
      const app = appRes.rows[0];

      // 2. Insert surgery_details row
      const sdRes = await client.query(
        `INSERT INTO surgery_details (
           appointment_id, procedure_name, hospital_reference,
           hospital_confirmation_status, confirmation_notes
         ) VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [app.id, procedureName, hospitalReference || null, hospitalConfirmationStatus, confirmationNotes || null]
      );

      return {
        appointment: app,
        surgeryDetails: sdRes.rows[0],
      };
    });

    await logAuditEvent({
      actorUserId: request.user!.id,
      actorEmail: request.user!.email,
      action: 'SURGERY_RESERVATION_CREATED',
      entityType: 'SURGERY',
      entityId: newSurgery.appointment.id,
      sanitizedChangeData: {
        procedureName,
        hospitalConfirmationStatus,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
      },
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    broadcast('surgery:status_updated', { appointmentId: newSurgery.appointment.id });
    broadcast('calendar:updated', { eventId: newSurgery.appointment.id });

    return reply.status(201).send({
      message: 'Surgery reservation successfully created',
      ...newSurgery,
    });
  });

  // Update surgery reservation / hospital confirmation status
  server.patch('/:appointmentId', { preHandler: requirePermission('surgeries:manage') }, async (request, reply) => {
    const { appointmentId } = request.params as { appointmentId: string };
    const schema = z.object({
      procedureName: z.string().optional(),
      hospitalReference: z.string().optional(),
      hospitalConfirmationStatus: z.enum([
        'not_required',
        'pending',
        'awaiting_confirmation',
        'confirmed',
        'rejected',
      ]).optional(),
      confirmationNotes: z.string().optional(),
      appointmentStatus: z.enum(['scheduled', 'confirmed', 'arrived', 'in_progress', 'completed', 'cancelled', 'no_show']).optional(),
      notes: z.string().optional(),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid update payload' });
    }

    const d = parsed.data;

    const res = await withTransaction(async (client) => {
      if (d.procedureName || d.hospitalReference || d.hospitalConfirmationStatus || d.confirmationNotes) {
        await client.query(
          `UPDATE surgery_details
           SET procedure_name = COALESCE($1, procedure_name),
               hospital_reference = COALESCE($2, hospital_reference),
               hospital_confirmation_status = COALESCE($3, hospital_confirmation_status),
               confirmation_notes = COALESCE($4, confirmation_notes),
               updated_at = NOW()
           WHERE appointment_id = $5`,
          [d.procedureName ?? null, d.hospitalReference ?? null, d.hospitalConfirmationStatus ?? null, d.confirmationNotes ?? null, appointmentId]
        );
      }

      if (d.appointmentStatus || d.notes) {
        await client.query(
          `UPDATE appointments
           SET status = COALESCE($1, status),
               notes = COALESCE($2, notes),
               updated_by = $3,
               updated_at = NOW()
           WHERE id = $4`,
          [d.appointmentStatus ?? null, d.notes ?? null, request.user!.id, appointmentId]
        );
      }

      const updated = await client.query(
        `SELECT a.*, sd.procedure_name, sd.hospital_reference, sd.hospital_confirmation_status, sd.confirmation_notes
         FROM appointments a
         JOIN surgery_details sd ON a.id = sd.appointment_id
         WHERE a.id = $1`,
        [appointmentId]
      );
      return updated.rows[0];
    });

    await logAuditEvent({
      actorUserId: request.user!.id,
      actorEmail: request.user!.email,
      action: 'SURGERY_CONFIRMATION_UPDATED',
      entityType: 'SURGERY',
      entityId: appointmentId,
      sanitizedChangeData: d,
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    broadcast('surgery:status_updated', { appointmentId });
    broadcast('calendar:updated', { eventId: appointmentId });

    return reply.send({ surgery: res });
  });
};
