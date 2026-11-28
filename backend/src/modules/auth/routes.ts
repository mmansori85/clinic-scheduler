import type { FastifyPluginAsync } from 'fastify';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { query } from '../../db/index.js';
import { config } from '../../config/index.js';
import { authenticate, getUserPermissions } from '../../middleware/auth.js';
import { logAuditEvent } from '../../middleware/audit.js';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

export const authRoutes: FastifyPluginAsync = async (server) => {
  server.post('/login', async (request, reply) => {
    const parse = loginSchema.safeParse(request.body);
    if (!parse.success) {
      return reply.status(400).send({ statusCode: 400, message: 'Invalid email or password format' });
    }

    const { email, password } = parse.data;
    const clientIp = request.ip;
    const userAgent = request.headers['user-agent'] as string;

    const userRes = await query<{
      id: string;
      email: string;
      password_hash: string;
      full_name: string;
      role: 'doctor' | 'secretary';
      is_active: boolean;
    }>(
      `SELECT id, email, password_hash, full_name, role, is_active FROM users WHERE LOWER(email) = LOWER($1)`,
      [email]
    );

    if (userRes.rowCount === 0 || !userRes.rows[0].is_active) {
      await logAuditEvent({
        actorEmail: email,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'AUTH',
        sanitizedChangeData: { reason: 'User not found or inactive' },
        clientIp,
        userAgent,
      });
      return reply.status(401).send({ statusCode: 401, message: 'Invalid email or password' });
    }

    const user = userRes.rows[0];
    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) {
      await logAuditEvent({
        actorUserId: user.id,
        actorEmail: user.email,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'AUTH',
        sanitizedChangeData: { reason: 'Incorrect password' },
        clientIp,
        userAgent,
      });
      return reply.status(401).send({ statusCode: 401, message: 'Invalid email or password' });
    }

    const permissions = await getUserPermissions(user.id, user.role);

    const token = jwt.sign(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
      },
      config.jwtSecret,
      { expiresIn: '12h' }
    );

    reply.setCookie('auth_token', token, {
      path: '/',
      httpOnly: true,
      secure: config.nodeEnv === 'production',
      sameSite: 'lax',
      maxAge: 12 * 3600,
    });

    await logAuditEvent({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'AUTH_LOGIN_SUCCESS',
      entityType: 'AUTH',
      entityId: user.id,
      sanitizedChangeData: { role: user.role },
      clientIp,
      userAgent,
    });

    return reply.send({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        permissions,
      },
      token,
    });
  });

  server.post('/logout', { preHandler: authenticate }, async (request, reply) => {
    reply.clearCookie('auth_token', { path: '/' });
    if (request.user) {
      await logAuditEvent({
        actorUserId: request.user.id,
        actorEmail: request.user.email,
        action: 'AUTH_LOGOUT',
        entityType: 'AUTH',
        entityId: request.user.id,
        clientIp: request.ip,
        userAgent: request.headers['user-agent'] as string,
      });
    }
    return reply.send({ message: 'Successfully logged out' });
  });

  server.get('/me', { preHandler: authenticate }, async (request, reply) => {
    return reply.send({ user: request.user });
  });

  server.post('/change-password', { preHandler: authenticate }, async (request, reply) => {
    const parse = changePasswordSchema.safeParse(request.body);
    if (!parse.success) {
      return reply.status(400).send({
        statusCode: 400,
        message: parse.error.issues[0]?.message || 'Invalid password format',
      });
    }

    const { currentPassword, newPassword } = parse.data;
    const userId = request.user!.id;
    const userEmail = request.user!.email;
    const clientIp = request.ip;
    const userAgent = request.headers['user-agent'] as string;

    if (currentPassword === newPassword) {
      return reply.status(400).send({
        statusCode: 400,
        message: 'New password must be different from your current password',
      });
    }

    const userRes = await query<{ password_hash: string }>(
      `SELECT password_hash FROM users WHERE id = $1`,
      [userId]
    );

    if (userRes.rowCount === 0) {
      return reply.status(404).send({ statusCode: 404, message: 'User not found' });
    }

    const isMatch = await bcrypt.compare(currentPassword, userRes.rows[0].password_hash);
    if (!isMatch) {
      await logAuditEvent({
        actorUserId: userId,
        actorEmail: userEmail,
        action: 'AUTH_PASSWORD_CHANGE_FAILED',
        entityType: 'AUTH',
        entityId: userId,
        sanitizedChangeData: { reason: 'Incorrect current password' },
        clientIp,
        userAgent,
      });
      return reply.status(400).send({ statusCode: 400, message: 'Current password is incorrect' });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await query(
      `UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`,
      [newHash, userId]
    );

    await logAuditEvent({
      actorUserId: userId,
      actorEmail: userEmail,
      action: 'AUTH_PASSWORD_CHANGED',
      entityType: 'AUTH',
      entityId: userId,
      sanitizedChangeData: { changedBySelf: true },
      clientIp,
      userAgent,
    });

    return reply.send({ message: 'Password updated successfully' });
  });
};
