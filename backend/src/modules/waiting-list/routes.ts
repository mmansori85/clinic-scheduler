import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { query } from '../../db/index.js';
import { authenticate } from '../../middleware/auth.js';
import { logAuditEvent } from '../../middleware/audit.js';
import { broadcast } from '../../realtime/index.js';

export const waitingListRoutes: FastifyPluginAsync = async (server) => {
  server.addHook('preHandler', authenticate);

  // List waiting list entries
  server.get('/', async (request, reply) => {
    const { status = 'active' } = request.query as { status?: string };

    let sql = `
      SELECT w.*, p.full_name as patient_name, p.phone_number as patient_phone,
             at.name as appointment_type_name,
             l.name as preferred_location_name
      FROM waiting_list_entries w
      JOIN patients p ON w.patient_id = p.id
      LEFT JOIN appointment_types at ON w.appointment_type_id = at.id
      LEFT JOIN locations l ON w.preferred_location_id = l.id
    `;
    const params: any[] = [];
    if (status && status !== 'all') {
      params.push(status);
      sql += ` WHERE w.status = $1`;
    }

    sql += ` ORDER BY 
      CASE w.priority
        WHEN 'urgent' THEN 1
        WHEN 'high' THEN 2
        WHEN 'medium' THEN 3
        WHEN 'low' THEN 4
      END ASC, w.created_at ASC`;

    const res = await query(sql, params);
    return reply.send({ entries: res.rows });
  });

  // Add to waiting list
  server.post('/', async (request, reply) => {
    const schema = z.object({
      patientId: z.string().uuid(),
      appointmentTypeId: z.string().uuid().optional(),
      preferredLocationId: z.string().uuid().optional(),
      preferredStartDate: z.string().optional(),
      preferredEndDate: z.string().optional(),
      priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
      notes: z.string().optional(),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid waiting list data' });
    }

    const { patientId, appointmentTypeId, preferredLocationId, preferredStartDate, preferredEndDate, priority, notes } = parsed.data;

    const res = await query(
      `INSERT INTO waiting_list_entries (
         patient_id, appointment_type_id, preferred_location_id,
         preferred_start_date, preferred_end_date, priority, notes
       ) VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        patientId,
        appointmentTypeId || null,
        preferredLocationId || null,
        preferredStartDate || null,
        preferredEndDate || null,
        priority,
        notes || null,
      ]
    );

    await logAuditEvent({
      actorUserId: request.user!.id,
      actorEmail: request.user!.email,
      action: 'WAITING_LIST_ENTRY_CREATED',
      entityType: 'WAITING_LIST',
      entityId: res.rows[0].id,
      sanitizedChangeData: parsed.data,
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    broadcast('waiting_list:updated', { id: res.rows[0].id });

    return reply.status(201).send({ entry: res.rows[0] });
  });

  // Update status (e.g. fulfilled or cancelled)
  server.patch('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const schema = z.object({
      status: z.enum(['active', 'fulfilled', 'cancelled']).optional(),
      priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
      notes: z.string().optional(),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid payload' });
    }

    const d = parsed.data;
    const res = await query(
      `UPDATE waiting_list_entries
       SET status = COALESCE($1, status),
           priority = COALESCE($2, priority),
           notes = COALESCE($3, notes),
           updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [d.status ?? null, d.priority ?? null, d.notes ?? null, id]
    );

    if (res.rowCount === 0) {
      return reply.status(404).send({ message: 'Entry not found' });
    }

    broadcast('waiting_list:updated', { id });
    return reply.send({ entry: res.rows[0] });
  });
};
