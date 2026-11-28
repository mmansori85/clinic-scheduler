import { query } from '../db/index.js';

export interface AuditEventParams {
  actorUserId?: string | null;
  actorEmail?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  sanitizedChangeData?: Record<string, any> | null;
  clientIp?: string | null;
  userAgent?: string | null;
}

export async function logAuditEvent(params: AuditEventParams): Promise<void> {
  try {
    const sanitized = sanitizePayload(params.sanitizedChangeData);
    await query(
      `INSERT INTO audit_logs (
         actor_user_id, actor_email, action, entity_type, entity_id,
         sanitized_change_data, client_ip, user_agent
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        params.actorUserId || null,
        params.actorEmail || 'anonymous',
        params.action,
        params.entityType,
        params.entityId || null,
        sanitized ? JSON.stringify(sanitized) : null,
        params.clientIp || null,
        params.userAgent || null,
      ]
    );
  } catch (err) {
    console.error('[Audit Service Error] Failed to write audit log:', err);
  }
}

function sanitizePayload(obj: any): any {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(sanitizePayload);

  const clean: Record<string, any> = {};
  const sensitiveKeys = ['password', 'password_hash', 'national_id', 'encrypted_national_id', 'token', 'secret'];

  for (const [key, value] of Object.entries(obj)) {
    if (sensitiveKeys.some(s => key.toLowerCase().includes(s))) {
      clean[key] = '[REDACTED_SENSITIVE]';
    } else if (value && typeof value === 'object') {
      clean[key] = sanitizePayload(value);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}
