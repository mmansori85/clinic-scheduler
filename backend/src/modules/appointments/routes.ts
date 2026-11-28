import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { query, withTransaction } from '../../db/index.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { logAuditEvent } from '../../middleware/audit.js';
import { checkSurgeonAvailability } from '../availability/service.js';
import { broadcast } from '../../realtime/index.js';

export const appointmentRoutes: FastifyPluginAsync = async (server) => {
  server.addHook('preHandler', authenticate);

  // Create new consultation appointment
  server.post('/', { preHandler: requirePermission('appointments:create') }, async (request, reply) => {
    const schema = z.object({
      patientId: z.string().uuid(),
      locationId: z.string().uuid(),
      appointmentTypeId: z.string().uuid(),
      startTime: z.string().datetime(),
      durationMinutes: z.number().int().positive().optional(),
      endTime: z.string().datetime().optional(),
      notes: z.string().optional(),
      status: z.enum(['scheduled', 'confirmed']).default('scheduled'),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid appointment data', errors: parsed.error.format() });
    }

    const { patientId, locationId, appointmentTypeId, startTime, durationMinutes, endTime, notes, status } = parsed.data;

    // 1. Verify patient & location
    const patientRes = await query(`SELECT id, full_name FROM patients WHERE id = $1 AND is_archived = false`, [patientId]);
    if (patientRes.rowCount === 0) {
      return reply.status(404).send({ message: 'Patient not found or archived' });
    }

    const locRes = await query(`SELECT id, name, is_active FROM locations WHERE id = $1`, [locationId]);
    if (locRes.rowCount === 0 || !locRes.rows[0].is_active) {
      return reply.status(400).send({ message: 'Selected location is inactive or invalid' });
    }

    const typeRes = await query(`SELECT id, name, default_duration_minutes, is_active FROM appointment_types WHERE id = $1`, [appointmentTypeId]);
    if (typeRes.rowCount === 0 || !typeRes.rows[0].is_active) {
      return reply.status(400).send({ message: 'Selected appointment type is inactive or invalid' });
    }

    // 2. Compute exact start and end timestamps (adjustable duration per booking)
    const start = new Date(startTime);
    let end: Date;
    if (endTime) {
      end = new Date(endTime);
    } else {
      const dur = durationMinutes || typeRes.rows[0].default_duration_minutes;
      end = new Date(start.getTime() + dur * 60000);
    }

    if (end <= start) {
      return reply.status(400).send({ message: 'End time must be after start time' });
    }

    // 3. Check surgeon availability & schedule collision
    const availCheck = await checkSurgeonAvailability(start, end, locationId);
    if (!availCheck.valid) {
      return reply.status(409).send({
        statusCode: 409,
        error: 'Scheduling Conflict',
        message: availCheck.error,
        conflicts: availCheck.conflicts,
      });
    }

    // 4. Save booking in transaction (PostgreSQL exclusion constraint is the concurrency safety guard)
    try {
      const newApp = await withTransaction(async (client) => {
        const appRes = await client.query(
          `INSERT INTO appointments (
             patient_id, location_id, appointment_type_id, event_type,
             start_time, end_time, status, notes, created_by
           ) VALUES ($1, $2, $3, 'consultation', $4, $5, $6, $7, $8)
           RETURNING *`,
          [patientId, locationId, appointmentTypeId, start.toISOString(), end.toISOString(), status, notes || null, request.user!.id]
        );
        return appRes.rows[0];
      });

      await logAuditEvent({
        actorUserId: request.user!.id,
        actorEmail: request.user!.email,
        action: 'APPOINTMENT_CREATED',
        entityType: 'APPOINTMENT',
        entityId: newApp.id,
        sanitizedChangeData: {
          patientId,
          patientName: patientRes.rows[0].full_name,
          locationName: locRes.rows[0].name,
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          durationMinutes: Math.round((end.getTime() - start.getTime()) / 60000),
        },
        clientIp: request.ip,
        userAgent: request.headers['user-agent'] as string,
      });

      broadcast('appointment:created', { id: newApp.id });
      broadcast('calendar:updated', { eventId: newApp.id });

      return reply.status(201).send({
        appointment: newApp,
        warning: availCheck.warning,
      });
    } catch (err: any) {
      if (err.constraint === 'no_overlapping_active_appointments' || err.message.includes('overlapping')) {
        return reply.status(409).send({
          statusCode: 409,
          error: 'Scheduling Conflict',
          message: 'Concurrent conflict detected: Another user has booked this surgeon time slot.',
        });
      }
      throw err;
    }
  });

  // Get single appointment
  server.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const res = await query(
      `SELECT a.*, p.full_name as patient_name, l.name as location_name,
              at.name as appointment_type_name,
              sd.procedure_name, sd.hospital_confirmation_status
       FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       JOIN locations l ON a.location_id = l.id
       LEFT JOIN appointment_types at ON a.appointment_type_id = at.id
       LEFT JOIN surgery_details sd ON a.id = sd.appointment_id
       WHERE a.id = $1`,
      [id]
    );

    if (res.rowCount === 0) {
      return reply.status(404).send({ message: 'Appointment not found' });
    }

    return reply.send({ appointment: res.rows[0] });
  });

  // Update appointment (status, notes, or time)
  server.patch('/:id', { preHandler: requirePermission('appointments:edit') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const schema = z.object({
      status: z.enum(['scheduled', 'confirmed', 'arrived', 'in_progress', 'completed', 'no_show']).optional(),
      notes: z.string().optional(),
      startTime: z.string().datetime().optional(),
      endTime: z.string().datetime().optional(),
      durationMinutes: z.number().int().positive().optional(),
      locationId: z.string().uuid().optional(),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid update parameters' });
    }

    const existing = await query(`SELECT * FROM appointments WHERE id = $1`, [id]);
    if (existing.rowCount === 0) {
      return reply.status(404).send({ message: 'Appointment not found' });
    }
    const current = existing.rows[0];

    const d = parsed.data;
    let newStart = current.start_time;
    let newEnd = current.end_time;
    let newLocationId = d.locationId || current.location_id;

    if (d.startTime) {
      newStart = new Date(d.startTime);
      if (d.endTime) {
        newEnd = new Date(d.endTime);
      } else if (d.durationMinutes) {
        newEnd = new Date(newStart.getTime() + d.durationMinutes * 60000);
      } else {
        const curDur = new Date(current.end_time).getTime() - new Date(current.start_time).getTime();
        newEnd = new Date(newStart.getTime() + curDur);
      }
    } else if (d.endTime) {
      newEnd = new Date(d.endTime);
    } else if (d.durationMinutes) {
      newEnd = new Date(new Date(newStart).getTime() + d.durationMinutes * 60000);
    }

    // If time or location changed, verify surgeon availability
    if (d.startTime || d.endTime || d.durationMinutes || d.locationId) {
      const avail = await checkSurgeonAvailability(new Date(newStart), new Date(newEnd), newLocationId, id);
      if (!avail.valid) {
        return reply.status(409).send({
          statusCode: 409,
          error: 'Scheduling Conflict',
          message: avail.error,
          conflicts: avail.conflicts,
        });
      }
    }

    const updated = await query(
      `UPDATE appointments
       SET status = COALESCE($1, status),
           notes = COALESCE($2, notes),
           start_time = COALESCE($3, start_time),
           end_time = COALESCE($4, end_time),
           location_id = COALESCE($5, location_id),
           updated_by = $6,
           updated_at = NOW()
       WHERE id = $7
       RETURNING *`,
      [d.status ?? null, d.notes ?? null, newStart, newEnd, newLocationId, request.user!.id, id]
    );

    await logAuditEvent({
      actorUserId: request.user!.id,
      actorEmail: request.user!.email,
      action: 'APPOINTMENT_UPDATED',
      entityType: 'APPOINTMENT',
      entityId: id,
      sanitizedChangeData: d,
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    broadcast('appointment:updated', { id });
    broadcast('calendar:updated', { eventId: id });

    return reply.send({ appointment: updated.rows[0] });
  });

  // Cancel appointment (frees time slot, preserves history)
  server.post('/:id/cancel', { preHandler: requirePermission('appointments:cancel') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const schema = z.object({
      reason: z.string().min(2),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Cancellation reason is required' });
    }

    const existing = await query(`SELECT * FROM appointments WHERE id = $1`, [id]);
    if (existing.rowCount === 0) {
      return reply.status(404).send({ message: 'Appointment not found' });
    }

    const res = await query(
      `UPDATE appointments
       SET status = 'cancelled',
           cancellation_reason = $1,
           updated_by = $2,
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [parsed.data.reason, request.user!.id, id]
    );

    await logAuditEvent({
      actorUserId: request.user!.id,
      actorEmail: request.user!.email,
      action: 'APPOINTMENT_CANCELLED',
      entityType: 'APPOINTMENT',
      entityId: id,
      sanitizedChangeData: { reason: parsed.data.reason },
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    broadcast('appointment:cancelled', { id });
    broadcast('calendar:updated', { eventId: id });

    return reply.send({ message: 'Appointment cancelled successfully', appointment: res.rows[0] });
  });

  // Reschedule appointment (retains original, creates new linked event)
  server.post('/:id/reschedule', { preHandler: requirePermission('appointments:reschedule') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const schema = z.object({
      newStartTime: z.string().datetime(),
      newEndTime: z.string().datetime().optional(),
      newDurationMinutes: z.number().int().positive().optional(),
      newLocationId: z.string().uuid().optional(),
      reason: z.string().optional(),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid rescheduling parameters' });
    }

    const { newStartTime, newEndTime, newDurationMinutes, newLocationId, reason } = parsed.data;

    const existing = await query(`SELECT * FROM appointments WHERE id = $1`, [id]);
    if (existing.rowCount === 0) {
      return reply.status(404).send({ message: 'Original appointment not found' });
    }
    const original = existing.rows[0];

    const targetLocationId = newLocationId || original.location_id;
    const start = new Date(newStartTime);
    let end: Date;
    if (newEndTime) {
      end = new Date(newEndTime);
    } else {
      const dur = newDurationMinutes || Math.round((new Date(original.end_time).getTime() - new Date(original.start_time).getTime()) / 60000);
      end = new Date(start.getTime() + dur * 60000);
    }

    // Verify availability
    const avail = await checkSurgeonAvailability(start, end, targetLocationId, id);
    if (!avail.valid) {
      return reply.status(409).send({
        statusCode: 409,
        error: 'Scheduling Conflict',
        message: avail.error,
        conflicts: avail.conflicts,
      });
    }

    const result = await withTransaction(async (client) => {
      // 1. Insert new replacement appointment linked to original
      const newAppRes = await client.query(
        `INSERT INTO appointments (
           patient_id, location_id, appointment_type_id, event_type,
           start_time, end_time, status, notes, rescheduled_from_id, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, 'scheduled', $7, $8, $9)
         RETURNING *`,
        [
          original.patient_id,
          targetLocationId,
          original.appointment_type_id,
          original.event_type,
          start.toISOString(),
          end.toISOString(),
          reason ? `Rescheduled: ${reason}` : original.notes,
          original.id,
          request.user!.id,
        ]
      );
      const newApp = newAppRes.rows[0];

      // If original had surgery_details, clone surgery details to new appointment!
      if (original.event_type === 'surgery') {
        const surgRes = await client.query(`SELECT * FROM surgery_details WHERE appointment_id = $1`, [original.id]);
        if (surgRes.rowCount !== null && surgRes.rowCount > 0) {
          const sd = surgRes.rows[0];
          await client.query(
            `INSERT INTO surgery_details (appointment_id, procedure_name, hospital_reference, hospital_confirmation_status, confirmation_notes)
             VALUES ($1, $2, $3, $4, $5)`,
            [newApp.id, sd.procedure_name, sd.hospital_reference, sd.hospital_confirmation_status, sd.confirmation_notes]
          );
        }
      }

      // 2. Mark original appointment as 'rescheduled' pointing to new appointment
      await client.query(
        `UPDATE appointments
         SET status = 'rescheduled',
             rescheduled_to_id = $1,
             updated_by = $2,
             updated_at = NOW()
         WHERE id = $3`,
        [newApp.id, request.user!.id, original.id]
      );

      return newApp;
    });

    await logAuditEvent({
      actorUserId: request.user!.id,
      actorEmail: request.user!.email,
      action: 'APPOINTMENT_RESCHEDULED',
      entityType: 'APPOINTMENT',
      entityId: id,
      sanitizedChangeData: {
        originalAppointmentId: id,
        newAppointmentId: result.id,
        newStartTime: start.toISOString(),
        newEndTime: end.toISOString(),
        reason,
      },
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    broadcast('appointment:rescheduled', { originalId: id, newId: result.id });
    broadcast('calendar:updated', { eventId: result.id });

    return reply.status(201).send({
      message: 'Appointment successfully rescheduled',
      newAppointment: result,
    });
  });
};
