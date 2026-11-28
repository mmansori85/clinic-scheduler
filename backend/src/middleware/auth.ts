import type { FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { query } from '../db/index.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: 'doctor' | 'secretary';
  permissions: string[];
}

declare module 'fastify' {
  interface FastifyRequest {
    user?: AuthenticatedUser;
  }
}

export async function getUserPermissions(userId: string, role: string): Promise<string[]> {
  // 1. Fetch base role permissions
  const rolePerms = await query<{ permission_code: string }>(
    `SELECT permission_code FROM role_permissions WHERE role = $1`,
    [role]
  );
  const permSet = new Set<string>(rolePerms.rows.map(r => r.permission_code));

  // 2. Fetch user-specific overrides
  const overrides = await query<{ permission_code: string; is_granted: boolean }>(
    `SELECT permission_code, is_granted FROM user_permission_overrides WHERE user_id = $1`,
    [userId]
  );

  for (const o of overrides.rows) {
    if (o.is_granted) {
      permSet.add(o.permission_code);
    } else {
      permSet.delete(o.permission_code);
    }
  }

  return Array.from(permSet);
}

export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  let token: string | undefined;

  const authHeader = request.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7);
  } else if (request.cookies && request.cookies.auth_token) {
    token = request.cookies.auth_token;
  }

  if (!token) {
    return reply.status(401).send({
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Authentication required. No session or token found.',
    });
  }

  try {
    const decoded = jwt.verify(token, config.jwtSecret) as any;
    
    // Verify user exists and is active
    const userRes = await query<{
      id: string;
      email: string;
      full_name: string;
      role: 'doctor' | 'secretary';
      is_active: boolean;
    }>(
      `SELECT id, email, full_name, role, is_active FROM users WHERE id = $1`,
      [decoded.sub]
    );

    if (userRes.rowCount === 0 || !userRes.rows[0].is_active) {
      return reply.status(401).send({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Account is deactivated or does not exist.',
      });
    }

    const u = userRes.rows[0];
    const permissions = await getUserPermissions(u.id, u.role);

    request.user = {
      id: u.id,
      email: u.email,
      fullName: u.full_name,
      role: u.role,
      permissions,
    };
  } catch (err) {
    return reply.status(401).send({
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Invalid or expired authentication token.',
    });
  }
}

export function requirePermission(permissionCode: string) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user) {
      return reply.status(401).send({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Authentication required.',
      });
    }

    if (!request.user.permissions.includes(permissionCode)) {
      return reply.status(403).send({
        statusCode: 403,
        error: 'Forbidden',
        message: `Missing required permission: ${permissionCode}`,
        requiredPermission: permissionCode,
      });
    }
  };
}
