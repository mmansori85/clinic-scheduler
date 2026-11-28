import type { FastifyPluginAsync } from 'fastify';
import { query } from '../../db/index.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { logAuditEvent } from '../../middleware/audit.js';

export const auditRoutes: FastifyPluginAsync = async (server) => {
  server.addHook('preHandler', authenticate);

  // Read audit logs (requires audit:read permission)
  server.get('/', { preHandler: requirePermission('audit:read') }, async (request, reply) => {
    const { action, entityType, actorEmail, from, to, page = '1', limit = '50' } = request.query as any;

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)));
    const offset = (pageNum - 1) * limitNum;

    let countSql = `SELECT COUNT(*) FROM audit_logs WHERE 1=1`;
    let listSql = `
      SELECT id, actor_user_id, actor_email, action, entity_type, entity_id,
             sanitized_change_data, client_ip, created_at
      FROM audit_logs
      WHERE 1=1
    `;
    const params: any[] = [];

    if (action) {
      params.push(`%${action}%`);
      countSql += ` AND action ILIKE $${params.length}`;
      listSql += ` AND action ILIKE $${params.length}`;
    }
    if (entityType) {
      params.push(entityType);
      countSql += ` AND entity_type = $${params.length}`;
      listSql += ` AND entity_type = $${params.length}`;
    }
    if (actorEmail) {
      params.push(`%${actorEmail}%`);
      countSql += ` AND actor_email ILIKE $${params.length}`;
      listSql += ` AND actor_email ILIKE $${params.length}`;
    }
    if (from) {
      params.push(from);
      countSql += ` AND created_at >= $${params.length}`;
      listSql += ` AND created_at >= $${params.length}`;
    }
    if (to) {
      params.push(to);
      countSql += ` AND created_at <= $${params.length}`;
      listSql += ` AND created_at <= $${params.length}`;
    }

    listSql += ` ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;

    const countRes = await query(countSql, params);
    const total = parseInt(countRes.rows[0].count, 10);

    const listRes = await query(listSql, [...params, limitNum, offset]);

    return reply.send({
      logs: listRes.rows,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  });

  // Export audit logs (audited access)
  server.get('/export', { preHandler: requirePermission('audit:read') }, async (request, reply) => {
    const res = await query(
      `SELECT id, actor_user_id, actor_email, action, entity_type, entity_id,
              sanitized_change_data, client_ip, created_at
       FROM audit_logs
       ORDER BY created_at DESC
       LIMIT 1000`
    );

    await logAuditEvent({
      actorUserId: request.user!.id,
      actorEmail: request.user!.email,
      action: 'AUDIT_LOG_EXPORTED',
      entityType: 'AUDIT_LOG',
      sanitizedChangeData: { exportedRows: res.rowCount },
      clientIp: request.ip,
      userAgent: request.headers['user-agent'] as string,
    });

    return reply.send({ logs: res.rows });
  });
};
