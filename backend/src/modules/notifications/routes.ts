import type { FastifyPluginAsync } from 'fastify';
import { query } from '../../db/index.js';
import { authenticate } from '../../middleware/auth.js';

export const notificationRoutes: FastifyPluginAsync = async (server) => {
  server.addHook('preHandler', authenticate);

  // Get notifications for current user
  server.get('/', async (request, reply) => {
    const res = await query(
      `SELECT * FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [request.user!.id]
    );

    const unreadCount = res.rows.filter(n => !n.is_read).length;

    return reply.send({
      notifications: res.rows,
      unreadCount,
    });
  });

  // Mark notification as read
  server.post('/:id/read', async (request, reply) => {
    const { id } = request.params as { id: string };
    await query(
      `UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2`,
      [id, request.user!.id]
    );
    return reply.send({ success: true });
  });

  // Mark all notifications as read
  server.post('/read-all', async (request, reply) => {
    await query(
      `UPDATE notifications SET is_read = true WHERE user_id = $1`,
      [request.user!.id]
    );
    return reply.send({ success: true });
  });
};
