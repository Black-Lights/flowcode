// apps/api/src/services/encryption-service.test.ts

import { randomBytes } from 'node:crypto';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { decryptApiKey, encryptApiKey, getKeyHint } from './encryption-service';

// ============================================================
//  Helpers
// ============================================================

const TEST_KEY_HEX = randomBytes(32).toString('hex'); // 64 hex chars

const setEncryptionKey = (key: string): void => {
  vi.stubEnv('FLOWCODE_ENCRYPTION_KEY', key);
};

// ============================================================
//  Tests
// ============================================================

describe('encryption-service', () => {
  beforeEach(() => {
    setEncryptionKey(TEST_KEY_HEX);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // ----------------------------------------------------------
  //  Round-trip
  // ----------------------------------------------------------

  it('should encrypt and decrypt a key round-trip', () => {
    const plaintext = 'sk-ant-abc123xyzSuperSecretKey';
    const { encrypted, iv, authTag } = encryptApiKey(plaintext);
    const result = decryptApiKey(encrypted, iv, authTag);
    expect(result).toBe(plaintext);
  });

  it('should produce different ciphertext for the same plaintext (random IV)', () => {
    const plaintext = 'sk-ant-samekey';
    const a = encryptApiKey(plaintext);
    const b = encryptApiKey(plaintext);
    expect(a.encrypted).not.toBe(b.encrypted);
    expect(a.iv).not.toBe(b.iv);
  });

  // ----------------------------------------------------------
  //  Tamper detection
  // ----------------------------------------------------------

  it('should throw on wrong auth tag', () => {
    const { encrypted, iv } = encryptApiKey('sk-ant-test');
    const wrongTag = randomBytes(16).toString('hex');
    expect(() => decryptApiKey(encrypted, iv, wrongTag)).toThrow();
  });

  it('should throw on wrong IV', () => {
    const { encrypted, authTag } = encryptApiKey('sk-ant-test');
    const wrongIv = randomBytes(16).toString('hex');
    expect(() => decryptApiKey(encrypted, wrongIv, authTag)).toThrow();
  });

  it('should throw on tampered ciphertext', () => {
    const { encrypted, iv, authTag } = encryptApiKey('sk-ant-test');
    const tampered = 'ff' + encrypted.slice(2);
    expect(() => decryptApiKey(tampered, iv, authTag)).toThrow();
  });

  // ----------------------------------------------------------
  //  Different keys
  // ----------------------------------------------------------

  it('should fail decryption with a different encryption key', () => {
    const { encrypted, iv, authTag } = encryptApiKey('sk-ant-test');

    // Switch to a different key
    const differentKey = randomBytes(32).toString('hex');
    setEncryptionKey(differentKey);

    expect(() => decryptApiKey(encrypted, iv, authTag)).toThrow();
  });

  // ----------------------------------------------------------
  //  Missing env var
  // ----------------------------------------------------------

  it('should throw when FLOWCODE_ENCRYPTION_KEY is missing', () => {
    vi.stubEnv('FLOWCODE_ENCRYPTION_KEY', '');
    expect(() => encryptApiKey('sk-ant-test')).toThrow(
      'FLOWCODE_ENCRYPTION_KEY must be a 64-char hex string',
    );
  });

  it('should throw when FLOWCODE_ENCRYPTION_KEY is wrong length', () => {
    vi.stubEnv('FLOWCODE_ENCRYPTION_KEY', 'abc123');
    expect(() => encryptApiKey('sk-ant-test')).toThrow(
      'FLOWCODE_ENCRYPTION_KEY must be a 64-char hex string',
    );
  });

  // ----------------------------------------------------------
  //  Key hint
  // ----------------------------------------------------------

  it('should extract last 4 chars for key hint', () => {
    expect(getKeyHint('sk-ant-abc123xK7q')).toBe('...xK7q');
  });

  it('should return "..." for very short keys', () => {
    expect(getKeyHint('abc')).toBe('...');
    expect(getKeyHint('')).toBe('...');
  });
});
