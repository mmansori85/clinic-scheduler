import crypto from 'crypto';
import { config } from '../../config/index.js';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96 bits recommended for GCM
const AUTH_TAG_LENGTH = 16;

/**
 * Normalizes a national identifier before hashing or encryption.
 * Jurisdiction-neutral: removes whitespace and punctuation, converts to uppercase.
 */
export function normalizeNationalId(id: string): string {
  if (!id) return '';
  return id.trim().replace(/[\s\-_.]/g, '').toUpperCase();
}

/**
 * Computes a keyed HMAC-SHA-256 over normalized identifier for duplicate detection.
 * Never stores or leaks plaintext.
 */
export function computeNationalIdHmac(rawId: string): string {
  const normalized = normalizeNationalId(rawId);
  return crypto
    .createHmac('sha256', config.nationalIdHmacSecret)
    .update(normalized)
    .digest('hex');
}

/**
 * Encrypts national identifier using AES-256-GCM authenticated encryption.
 * Output format: "version:iv_hex:tag_hex:ciphertext_hex"
 */
export function encryptNationalId(rawId: string): { ciphertext: string; keyVersion: number } {
  const normalized = normalizeNationalId(rawId);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, config.nationalIdEncryptionKey, iv);
  
  let encrypted = cipher.update(normalized, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const tag = cipher.getAuthTag();

  const payload = `${config.keyVersion}:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted}`;
  return {
    ciphertext: payload,
    keyVersion: config.keyVersion,
  };
}

/**
 * Decrypts national identifier using AES-256-GCM.
 * Only call when authorized with patients:decrypt_national_id permission!
 */
export function decryptNationalId(payload: string): string {
  if (!payload) return '';
  const parts = payload.split(':');
  if (parts.length !== 4) {
    throw new Error('Invalid encrypted payload structure');
  }

  const [, ivHex, tagHex, encryptedHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');

  const decipher = crypto.createDecipheriv(ALGORITHM, config.nationalIdEncryptionKey, iv);
  decipher.setAuthTag(tag);

  let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

/**
 * Masks identifier showing only the last 3-4 characters for secure listing.
 */
export function maskNationalId(id: string): string {
  if (!id) return '';
  if (id.length <= 4) return '****';
  return '*'.repeat(id.length - 4) + id.slice(-4);
}
