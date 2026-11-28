import type { FastifyPluginAsync } from 'fastify';
import { query } from '../../db/index.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';

export const calendarRoutes: FastifyPluginAsync = async (server) => {
  server.addHook('preHandler', authenticate);

  // Unified calendar event endpoint
  server.get('/events', { preHandler: requirePermission('calendar:read') }, async (request, reply) => {
    const { from, to, locationId, eventType } = request.query as {
      from?: string;
      to?: string;
      locationId?: string;
      eventType?: string;
    };

    let sql = `
      SELECT a.id, a.patient_id, a.location_id, a.appointment_type_id,
             a.event_type, a.start_time, a.end_time, a.status, a.notes,
             a.cancellation_reason, a.rescheduled_to_id, a.rescheduled_from_id,
             a.created_at,
             p.full_name as patient_name, p.phone_number as patient_phone,
             l.name as location_name, l.type as location_type, l.iana_timezone,
             at.name as appointment_type_name, at.color_code as appointment_type_color,
             at.default_duration_minutes,
             sd.procedure_name, sd.hospital_reference, sd.hospital_confirmation_status,
             sd.confirmation_notes
      FROM appointments a
      JOIN patients p ON a.patient_id = p.id
      JOIN locations l ON a.location_id = l.id
      LEFT JOIN appointment_types at ON a.appointment_type_id = at.id
      LEFT JOIN surgery_details sd ON a.id = sd.appointment_id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (from) {
      params.push(from);
      sql += ` AND a.end_time >= $${params.length}`;
    }
    if (to) {
      params.push(to);
      sql += ` AND a.start_time <= $${params.length}`;
    }
    if (locationId && locationId !== 'all') {
      params.push(locationId);
      sql += ` AND a.location_id = $${params.length}`;
    }
    if (eventType && eventType !== 'all') {
      params.push(eventType);
      sql += ` AND a.event_type = $${params.length}`;
    }

    sql += ` ORDER BY a.start_time ASC`;

    const res = await query(sql, params);

    return reply.send({
      events: res.rows.map(row => ({
        id: row.id,
        patientId: row.patient_id,
        patientName: row.patient_name,
        patientPhone: row.patient_phone,
        locationId: row.location_id,
        locationName: row.location_name,
        locationType: row.location_type,
        appointmentTypeId: row.appointment_type_id,
        appointmentTypeName: row.appointment_type_name,
        colorCode: row.event_type === 'surgery' ? '#8b5cf6' : (row.appointment_type_color || '#0284c7'),
        eventType: row.event_type,
        startTime: row.start_time,
        endTime: row.end_time,
        status: row.status,
        notes: row.notes,
        cancellationReason: row.cancellation_reason,
        rescheduledToId: row.rescheduled_to_id,
        rescheduledFromId: row.rescheduled_from_id,
        surgery: row.event_type === 'surgery' ? {
          procedureName: row.procedure_name,
          hospitalReference: row.hospital_reference,
          hospitalConfirmationStatus: row.hospital_confirmation_status,
          confirmationNotes: row.confirmation_notes,
        } : null,
      })),
    });
  });
};
