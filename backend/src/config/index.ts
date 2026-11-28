import dotenv from 'dotenv';
import crypto from 'crypto';

dotenv.config();

/**
 * Safely converts an environment secret into an exact 32-byte Buffer for AES-256 / HMAC-SHA-256.
 * Accepts either a 64-character hex string or any arbitrary high-entropy string (e.g. from Render/Railway).
 */
function to32ByteKey(value: string | undefined, fallbackSeed: string): Buffer {
  const raw = (value || '').trim();
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(raw || fallbackSeed).digest();
}

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  host: process.env.HOST || '0.0.0.0',
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'ortho-secure-jwt-surgeons-secret-key-super-2026',
  databaseUrl: process.env.DATABASE_URL || 'postgres://postgres:postgres@127.0.0.1:5432/ortho_db',
  dbSsl: process.env.DB_SSL === 'true' || (process.env.DATABASE_URL || '').includes('sslmode=require') || (process.env.DATABASE_URL || '').includes('.render.com'),

  // Security: Crypto keys for national identifier protection (always guaranteed 32 bytes)
  nationalIdEncryptionKey: to32ByteKey(
    process.env.NATIONAL_ID_ENCRYPTION_KEY,
    'ortho-master-kms-key-aes-256-gcm-secret'
  ),
  nationalIdHmacSecret: to32ByteKey(
    process.env.NATIONAL_ID_HMAC_SECRET || process.env.HMAC_SECRET,
    'ortho-master-lookup-hmac-sha-256-salt'
  ),
  keyVersion: 1,

  // Availability constraint enforcement policy: 'reject' (hard enforcement) or 'warn'
  availabilityPolicy: (process.env.AVAILABILITY_POLICY || 'reject') as 'reject' | 'warn',

  // Optional static frontend path for single-service cloud deployments (e.g. Render)
  frontendDistPath: process.env.FRONTEND_DIST_PATH || '',
};
