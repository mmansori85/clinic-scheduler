import type { FastifyPluginAsync } from 'fastify';
import { query } from '../../db/index.js';
import { authenticate } from '../../middleware/auth.js';

export const dashboardRoutes: FastifyPluginAsync = async (server) => {
  server.addHook('preHandler', authenticate);

  server.get('/stats', async (request, reply) => {
    // 1. Today's date window in UTC
    const now = new Date();
    const startOfDay = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0)).toISOString();
    const endOfDay = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59)).toISOString();

    // Consultations today
    const consultRes = await query(
      `SELECT COUNT(*) FROM appointments
       WHERE event_type = 'consultation'
         AND status NOT IN ('cancelled', 'rescheduled')
         AND start_time >= $1 AND start_time <= $2`,
      [startOfDay, endOfDay]
    );

    // Surgeries today
    const surgTodayRes = await query(
      `SELECT COUNT(*) FROM appointments
       WHERE event_type = 'surgery'
         AND status NOT IN ('cancelled', 'rescheduled')
         AND start_time >= $1 AND start_time <= $2`,
      [startOfDay, endOfDay]
    );

    // Pending surgery hospital confirmations across entire schedule
    const pendingSurgRes = await query(
      `SELECT a.id, a.start_time, p.full_name as patient_name, l.name as hospital_name,
              sd.procedure_name, sd.hospital_confirmation_status
       FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       JOIN locations l ON a.location_id = l.id
       JOIN surgery_details sd ON a.id = sd.appointment_id
       WHERE a.event_type = 'surgery'
         AND a.status NOT IN ('cancelled', 'rescheduled')
         AND sd.hospital_confirmation_status IN ('pending', 'awaiting_confirmation')
       ORDER BY a.start_time ASC
       LIMIT 5`
    );

    // Next 5 upcoming appointments
    const upcomingRes = await query(
      `SELECT a.id, a.event_type, a.start_time, a.end_time, a.status,
              p.full_name as patient_name, l.name as location_name,
              at.name as appointment_type_name,
              sd.procedure_name, sd.hospital_confirmation_status
       FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       JOIN locations l ON a.location_id = l.id
       LEFT JOIN appointment_types at ON a.appointment_type_id = at.id
       LEFT JOIN surgery_details sd ON a.id = sd.appointment_id
       WHERE a.status NOT IN ('cancelled', 'rescheduled')
         AND a.end_time >= NOW()
       ORDER BY a.start_time ASC
       LIMIT 6`
    );

    // Active waiting list count
    const waitingRes = await query(
      `SELECT COUNT(*) FROM waiting_list_entries WHERE status = 'active'`
    );

    // Total active patients
    const patientCountRes = await query(
      `SELECT COUNT(*) FROM patients WHERE is_archived = false`
    );

    return reply.send({
      todayConsultations: parseInt(consultRes.rows[0].count, 10),
      todaySurgeries: parseInt(surgTodayRes.rows[0].count, 10),
      pendingHospitalConfirmationsCount: pendingSurgRes.rows.length,
      pendingHospitalConfirmations: pendingSurgRes.rows,
      upcomingAppointments: upcomingRes.rows,
      activeWaitingListCount: parseInt(waitingRes.rows[0].count, 10),
      totalPatientsCount: parseInt(patientCountRes.rows[0].count, 10),
    });
  });
};
