import type { FastifyPluginAsync } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../../db/index.js';
import { authenticate, requirePermission, getUserPermissions } from '../../middleware/auth.js';
import { logAuditEvent } from '../../middleware/audit.js';

export const userRoutes: FastifyPluginAsync = async (server) => {
  server.addHook('preHandler', authenticate);

  // List all users
  server.get('/', { preHandler: requirePermission('users:manage') }, async (request, reply) => {
    const res = await query(
      `SELECT id, email, full_name, role, is_active, created_at FROM users ORDER BY full_name ASC`
    );

    const usersWithPermissions = await Promise.all(
      res.rows.map(async (u) => {
        const perms = await getUserPermissions(u.id, u.role);
        return { ...u, permissions: perms };
      })
    );

    return reply.send({ users: usersWithPermissions });
  });

  // Get single user
  server.get('/:id', { preHandler: requirePermission('users:manage') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const res = await query(
      `SELECT id, email, full_name, role, is_active, created_at FROM users WHERE id = $1`,
      [id]
    );
    if (res.rowCount === 0) {
      return reply.status(404).send({ message: 'User not found' });
    }
    const user = res.rows[0];
    const permissions = await getUserPermissions(user.id, user.role);
    return reply.send({ user: { ...user, permissions } });
  });

  // Create new user
  server.post('/', { preHandler: requirePermission('users:manage') }, async (request, reply) => {
    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(8),
      fullName: z.string().min(2),
      role: z.enum(['doctor', 'secretary']),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid user parameters', errors: parsed.error.format() });
    }

    const { email, password, fullName, role } = parsed.data;
    const passwordHash = await bcrypt.hash(password, 10);

    try {
      const res = await query(
        `INSERT INTO users (email, password_hash, full_name, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, email, full_name, role, is_active, created_at`,
        [email, passwordHash, fullName, role]
      );
      const newUser = res.rows[0];

      await logAuditEvent({
        actorUserId: request.user!.id,
        actorEmail: request.user!.email,
        action: 'USER_CREATED',
        entityType: 'USER',
        entityId: newUser.id,
        sanitizedChangeData: { email, fullName, role },
        clientIp: request.ip,
        userAgent: request.headers['user-agent'] as string,
      });

      return reply.status(201).send({ user: newUser });
    } catch (err: any) {
      if (err.code === '23505') {
        return reply.status(409).send({ message: 'Email already exists' });
      }
      throw err;
    }
  });

  // Update user override permission
  server.post('/:id/permission-override', { preHandler: requirePermission('users:manage') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const schema = z.object({
      permissionCode: z.string(),
      isGranted: z.boolean(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ message: 'Invalid payload' });
    }

    const { permissionCode, isGranted } = parsed.data;

    await query(
      `INSERT INTO user_permission_overrides (user_id, permission_code, is_granted)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, permission_code)
       DO UPDATE SET is_granted = EXCLUDED.is_granted`,
      [id, permissionCode, isGranted]
    );

    await logAuditEvent({
      actorUserId: request.user!.id,
      actorEmail: request.user!.email,
      action: isGranted ? 'USER_PERMISSION_GRANTED' : 'USER_PERMISSION_REVOKED',
      entityType: 'USER_PERMISSION',
      entityId: id,
      sanitizedChangeData: { targetUserId: id, permissionCode, isGranted },
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    const userRes = await query(`SELECT id, role FROM users WHERE id = $1`, [id]);
    const perms = await getUserPermissions(id, userRes.rows[0].role);

    return reply.send({ message: 'Permission override updated', permissions: perms });
  });

  // List all permission definitions
  server.get('/permissions/all', async (request, reply) => {
    const res = await query(`SELECT code, description FROM permissions ORDER BY code ASC`);
    return reply.send({ permissions: res.rows });
  });
};
