import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { query } from '../../db/index.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { logAuditEvent } from '../../middleware/audit.js';

export const locationRoutes: FastifyPluginAsync = async (server) => {
  server.addHook('preHandler', authenticate);

  // List locations
  server.get('/', async (request, reply) => {
    const res = await query(
      `SELECT id, name, type, address, iana_timezone, is_active, created_at
       FROM locations
       ORDER BY type ASC, name ASC`
    );
    return reply.send({ locations: res.rows });
  });

  // Create location
  server.post('/', { preHandler: requirePermission('locations:manage') }, async (request, reply) => {
    const schema = z.object({
      name: z.string().min(2),
      type: z.enum(['hospital', 'private_office', 'other']),
      address: z.string().optional(),
      ianaTimezone: z.string().default('America/New_York'),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid location parameters' });
    }

    const { name, type, address, ianaTimezone } = parsed.data;
    const res = await query(
      `INSERT INTO locations (name, type, address, iana_timezone)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [name, type, address || null, ianaTimezone]
    );

    await logAuditEvent({
      actorUserId: request.user!.id,
      actorEmail: request.user!.email,
      action: 'LOCATION_CREATED',
      entityType: 'LOCATION',
      entityId: res.rows[0].id,
      sanitizedChangeData: { name, type },
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    return reply.status(201).send({ location: res.rows[0] });
  });

  // Update location
  server.patch('/:id', { preHandler: requirePermission('locations:manage') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const schema = z.object({
      name: z.string().min(2).optional(),
      type: z.enum(['hospital', 'private_office', 'other']).optional(),
      address: z.string().optional(),
      isActive: z.boolean().optional(),
      ianaTimezone: z.string().optional(),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid update parameters' });
    }

    const existing = await query(`SELECT * FROM locations WHERE id = $1`, [id]);
    if (existing.rowCount === 0) {
      return reply.status(404).send({ message: 'Location not found' });
    }

    const d = parsed.data;
    const res = await query(
      `UPDATE locations
       SET name = COALESCE($1, name),
           type = COALESCE($2, type),
           address = COALESCE($3, address),
           is_active = COALESCE($4, is_active),
           iana_timezone = COALESCE($5, iana_timezone),
           updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [d.name ?? null, d.type ?? null, d.address ?? null, d.isActive ?? null, d.ianaTimezone ?? null, id]
    );

    await logAuditEvent({
      actorUserId: request.user!.id,
      actorEmail: request.user!.email,
      action: 'LOCATION_UPDATED',
      entityType: 'LOCATION',
      entityId: id,
      sanitizedChangeData: d,
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    return reply.send({ location: res.rows[0] });
  });
};
