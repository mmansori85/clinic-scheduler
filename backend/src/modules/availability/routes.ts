import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { query } from '../../db/index.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { logAuditEvent } from '../../middleware/audit.js';
import { checkSurgeonAvailability } from './service.js';

export const availabilityRoutes: FastifyPluginAsync = async (server) => {
  server.addHook('preHandler', authenticate);

  // Check slot availability (interactive check)
  server.post('/check', async (request, reply) => {
    const schema = z.object({
      startTime: z.string().datetime(),
      endTime: z.string().datetime(),
      locationId: z.string().uuid(),
      excludeAppointmentId: z.string().uuid().optional(),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid check parameters' });
    }

    const { startTime, endTime, locationId, excludeAppointmentId } = parsed.data;
    const result = await checkSurgeonAvailability(
      new Date(startTime),
      new Date(endTime),
      locationId,
      excludeAppointmentId
    );

    return reply.send(result);
  });

  // Get weekly rules
  server.get('/rules', async (request, reply) => {
    const res = await query(
      `SELECT r.*, l.name as location_name
       FROM availability_rules r
       JOIN locations l ON r.location_id = l.id
       ORDER BY r.day_of_week ASC, r.start_time ASC`
    );
    return reply.send({ rules: res.rows });
  });

  // Create weekly rule
  server.post('/rules', { preHandler: requirePermission('availability:manage') }, async (request, reply) => {
    const schema = z.object({
      locationId: z.string().uuid(),
      dayOfWeek: z.number().int().min(0).max(6),
      startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
      endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid availability rule format' });
    }

    const { locationId, dayOfWeek, startTime, endTime } = parsed.data;
    const res = await query(
      `INSERT INTO availability_rules (location_id, day_of_week, start_time, end_time)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [locationId, dayOfWeek, startTime, endTime]
    );

    await logAuditEvent({
      actorUserId: request.user!.id,
      actorEmail: request.user!.email,
      action: 'AVAILABILITY_RULE_CREATED',
      entityType: 'AVAILABILITY_RULE',
      entityId: res.rows[0].id,
      sanitizedChangeData: parsed.data,
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    return reply.status(201).send({ rule: res.rows[0] });
  });

  // Delete weekly rule
  server.delete('/rules/:id', { preHandler: requirePermission('availability:manage') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await query(`DELETE FROM availability_rules WHERE id = $1`, [id]);
    return reply.send({ message: 'Availability rule deleted' });
  });

  // Get availability exceptions
  server.get('/exceptions', async (request, reply) => {
    const res = await query(
      `SELECT e.*, l.name as location_name
       FROM availability_exceptions e
       LEFT JOIN locations l ON e.location_id = l.id
       ORDER BY e.start_datetime ASC`
    );
    return reply.send({ exceptions: res.rows });
  });

  // Create availability exception
  server.post('/exceptions', { preHandler: requirePermission('availability:manage') }, async (request, reply) => {
    const schema = z.object({
      locationId: z.string().uuid().nullable().optional(), // Null = Surgeon-wide
      startDatetime: z.string().datetime(),
      endDatetime: z.string().datetime(),
      isBlocked: z.boolean().default(true),
      reason: z.string().min(2),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid exception format' });
    }

    const { locationId, startDatetime, endDatetime, isBlocked, reason } = parsed.data;
    const res = await query(
      `INSERT INTO availability_exceptions (location_id, start_datetime, end_datetime, is_blocked, reason)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [locationId || null, startDatetime, endDatetime, isBlocked, reason]
    );

    await logAuditEvent({
      actorUserId: request.user!.id,
      actorEmail: request.user!.email,
      action: 'AVAILABILITY_EXCEPTION_CREATED',
      entityType: 'AVAILABILITY_EXCEPTION',
      entityId: res.rows[0].id,
      sanitizedChangeData: parsed.data,
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    return reply.status(201).send({ exception: res.rows[0] });
  });

  // Delete availability exception
  server.delete('/exceptions/:id', { preHandler: requirePermission('availability:manage') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await query(`DELETE FROM availability_exceptions WHERE id = $1`, [id]);
    return reply.send({ message: 'Exception removed' });
  });
};
