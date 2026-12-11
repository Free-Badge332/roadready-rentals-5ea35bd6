import * as crypto from 'crypto';

/**
 * Derives a consistent 32-byte key from a secret string.
 */
function getDerivedKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret).digest();
}

/**
 * Encrypts a plaintext string using AES-256-GCM.
 * Output format: iv:authTag:encryptedHex
 */
export function encryptSensitiveData(text: string, secret: string): string {
  if (!text) return '';
  const key = getDerivedKey(secret);
  const iv = crypto.randomBytes(12); // 96-bit IV recommended for GCM
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag();

  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

/**
 * Decrypts an AES-256-GCM encrypted string.
 */
export function decryptSensitiveData(encryptedPayload: string, secret: string): string {
  if (!encryptedPayload) return '';
  const parts = encryptedPayload.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted payload format');
  }

  const [ivHex, authTagHex, encryptedHex] = parts;
  const key = getDerivedKey(secret);
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

/**
 * Masks an account or phone number, leaving only the last 4 characters visible.
 * Example: 100012345678 -> •••• 5678
 */
export function maskSensitiveNumber(numberStr: string): string {
  if (!numberStr) return '';
  const clean = numberStr.trim();
  if (clean.length <= 4) return clean;
  const last4 = clean.slice(-4);
  return `•••• ${last4}`;
}

/**
 * Computes SHA-256 hash (e.g. for passcode hashing).
 */
export function hashPasscode(passcode: string, salt: string): string {
  return crypto.createHash('sha256').update(`${passcode}:${salt}`).digest('hex');
}

/**
 * Constant-time comparison between two strings to protect against timing attacks.
 */
export function constantTimeCompare(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies Chapa webhook signature (HMAC-SHA256).
 */
export function verifyChapaSignature(rawPayload: string | Buffer, signature: string, secret: string): boolean {
  if (!rawPayload || !signature || !secret) return false;
  const hmac = crypto.createHmac('sha256', secret);
  hmac.update(rawPayload);
  const expectedSignature = hmac.digest('hex');
  return constantTimeCompare(signature.toLowerCase(), expectedSignature.toLowerCase());
}
