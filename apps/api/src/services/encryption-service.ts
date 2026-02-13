// apps/api/src/services/encryption-service.ts
// AES-256-GCM encryption for BYOK API keys

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

// ============================================================
//  Constants
// ============================================================

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16; // 128-bit IV
const AUTH_TAG_LENGTH = 16; // 128-bit auth tag
const KEY_HEX_LENGTH = 64; // 32 bytes = 64 hex chars
const KEY_HINT_LENGTH = 4;

// ============================================================
//  Internal Helpers
// ============================================================

/**
 * Returns the encryption key from environment.
 * Must be a 32-byte hex string (64 hex chars).
 */
const getEncryptionKey = (): Buffer => {
  const keyHex = process.env.FLOWCODE_ENCRYPTION_KEY;
  if (!keyHex || keyHex.length !== KEY_HEX_LENGTH) {
    throw new Error('FLOWCODE_ENCRYPTION_KEY must be a 64-char hex string (32 bytes)');
  }
  return Buffer.from(keyHex, 'hex');
};

// ============================================================
//  Public API
// ============================================================

export interface EncryptedPayload {
  readonly encrypted: string;
  readonly iv: string;
  readonly authTag: string;
}

/**
 * Encrypts a plaintext API key using AES-256-GCM.
 * @param plaintext - The API key to encrypt
 * @returns Object with encrypted data, IV, and auth tag (all hex)
 */
export const encryptApiKey = (plaintext: string): EncryptedPayload => {
  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });

  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');

  return {
    encrypted,
    iv: iv.toString('hex'),
    authTag,
  };
};

/**
 * Decrypts an AES-256-GCM encrypted API key.
 * @param encrypted - Hex-encoded ciphertext
 * @param iv - Hex-encoded initialization vector
 * @param authTag - Hex-encoded authentication tag
 * @returns The original plaintext API key
 */
export const decryptApiKey = (encrypted: string, iv: string, authTag: string): string => {
  const key = getEncryptionKey();
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'hex'), {
    authTagLength: AUTH_TAG_LENGTH,
  });
  decipher.setAuthTag(Buffer.from(authTag, 'hex'));

  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
};

/**
 * Extracts the last 4 characters of an API key for display.
 * @param apiKey - The full API key
 * @returns Hint string like "...xK7q"
 */
export const getKeyHint = (apiKey: string): string => {
  if (apiKey.length < KEY_HINT_LENGTH) return '...';
  return `...${apiKey.slice(-KEY_HINT_LENGTH)}`;
};
