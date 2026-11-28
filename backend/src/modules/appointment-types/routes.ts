import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { query } from '../../db/index.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { logAuditEvent } from '../../middleware/audit.js';

export const appointmentTypeRoutes: FastifyPluginAsync = async (server) => {
  server.addHook('preHandler', authenticate);

  server.get('/', async (request, reply) => {
    const res = await query(
      `SELECT id, name, default_duration_minutes, color_code, is_active, created_at
       FROM appointment_types
       ORDER BY name ASC`
    );
    return reply.send({ appointmentTypes: res.rows });
  });

  server.post('/', { preHandler: requirePermission('appointment_types:manage') }, async (request, reply) => {
    const schema = z.object({
      name: z.string().min(2),
      defaultDurationMinutes: z.number().int().positive(),
      colorCode: z.string().optional().default('#0284c7'),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid appointment type parameters' });
    }

    const { name, defaultDurationMinutes, colorCode } = parsed.data;
    const res = await query(
      `INSERT INTO appointment_types (name, default_duration_minutes, color_code)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [name, defaultDurationMinutes, colorCode]
    );

    await logAuditEvent({
      actorUserId: request.user!.id,
      actorEmail: request.user!.email,
      action: 'APPOINTMENT_TYPE_CREATED',
      entityType: 'APPOINTMENT_TYPE',
      entityId: res.rows[0].id,
      sanitizedChangeData: { name, defaultDurationMinutes },
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    return reply.status(201).send({ appointmentType: res.rows[0] });
  });

  server.patch('/:id', { preHandler: requirePermission('appointment_types:manage') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const schema = z.object({
      name: z.string().min(2).optional(),
      defaultDurationMinutes: z.number().int().positive().optional(),
      colorCode: z.string().optional(),
      isActive: z.boolean().optional(),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid parameters' });
    }

    const d = parsed.data;
    const res = await query(
      `UPDATE appointment_types
       SET name = COALESCE($1, name),
           default_duration_minutes = COALESCE($2, default_duration_minutes),
           color_code = COALESCE($3, color_code),
           is_active = COALESCE($4, is_active),
           updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [d.name ?? null, d.defaultDurationMinutes ?? null, d.colorCode ?? null, d.isActive ?? null, id]
    );

    if (res.rowCount === 0) {
      return reply.status(404).send({ message: 'Appointment type not found' });
    }

    return reply.send({ appointmentType: res.rows[0] });
  });
};
