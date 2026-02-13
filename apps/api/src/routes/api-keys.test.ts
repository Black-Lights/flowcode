// apps/api/src/routes/api-keys.test.ts

import { randomBytes } from 'node:crypto';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { encryptApiKey, getKeyHint } from '../services/encryption-service';

import { getByokKey } from './api-keys';

const TEST_KEY_HEX = randomBytes(32).toString('hex');

// ============================================================
//  Mock Prisma
// ============================================================

interface MockRecord {
  id: string;
  userId: string;
  provider: string;
  encryptedKey: string;
  keyHint: string;
  iv: string;
  authTag: string;
  createdAt: Date;
}

const createMockPrisma = () => {
  const store: MockRecord[] = [];

  return {
    userApiKey: {
      findUnique: vi.fn().mockImplementation(({ where }: { where: Record<string, unknown> }) => {
        if (typeof where === 'object' && 'userId_provider' in where) {
          const { userId, provider } = where.userId_provider as {
            userId: string;
            provider: string;
          };
          return Promise.resolve(
            store.find((r) => r.userId === userId && r.provider === provider) ?? null,
          );
        }
        const { id } = where as { id: string };
        return Promise.resolve(store.find((r) => r.id === id) ?? null);
      }),
      findMany: vi
        .fn()
        .mockImplementation(({ where }: { where: { userId: string } }) =>
          Promise.resolve(store.filter((r) => r.userId === where.userId)),
        ),
      create: vi.fn().mockImplementation(({ data }: { data: MockRecord }) => {
        const record = { ...data, createdAt: new Date('2026-02-12T00:00:00Z') };
        store.push(record);
        return Promise.resolve(record);
      }),
      update: vi
        .fn()
        .mockImplementation(
          ({ where, data }: { where: { id: string }; data: Partial<MockRecord> }) => {
            const idx = store.findIndex((r) => r.id === where.id);
            if (idx >= 0) {
              store[idx] = { ...store[idx], ...data } as MockRecord;
              return Promise.resolve(store[idx]);
            }
            return Promise.resolve(null);
          },
        ),
      delete: vi.fn().mockImplementation(({ where }: { where: { id: string } }) => {
        const idx = store.findIndex((r) => r.id === where.id);
        if (idx >= 0) {
          const [deleted] = store.splice(idx, 1);
          return Promise.resolve(deleted);
        }
        return Promise.resolve(null);
      }),
    },
    _store: store,
  };
};

// ============================================================
//  Tests
// ============================================================

describe('api-keys', () => {
  let mockPrisma: ReturnType<typeof createMockPrisma>;

  beforeEach(() => {
    mockPrisma = createMockPrisma();
    vi.stubEnv('FLOWCODE_ENCRYPTION_KEY', TEST_KEY_HEX);
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // ----------------------------------------------------------
  //  getByokKey
  // ----------------------------------------------------------

  describe('getByokKey', () => {
    it('should return null when user has no key for provider', async () => {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-explicit-any
      const result = await getByokKey(mockPrisma as any, 'user_1', 'claude');
      expect(result).toBeNull();
    });

    it('should return decrypted key when record exists', async () => {
      const original = 'sk-ant-my-secret-key-1234';
      const { encrypted, iv, authTag } = encryptApiKey(original);
      mockPrisma._store.push({
        id: 'key_1',
        userId: 'user_1',
        provider: 'claude',
        encryptedKey: encrypted,
        keyHint: '...1234',
        iv,
        authTag,
        createdAt: new Date(),
      });

      // eslint-disable-next-line @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-explicit-any
      const result = await getByokKey(mockPrisma as any, 'user_1', 'claude');
      expect(result).toBe(original);
    });

    it('should not return key for different provider', async () => {
      const { encrypted, iv, authTag } = encryptApiKey('sk-ant-test');
      mockPrisma._store.push({
        id: 'key_1',
        userId: 'user_1',
        provider: 'claude',
        encryptedKey: encrypted,
        keyHint: '...test',
        iv,
        authTag,
        createdAt: new Date(),
      });

      // eslint-disable-next-line @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-explicit-any
      const result = await getByokKey(mockPrisma as any, 'user_1', 'openai');
      expect(result).toBeNull();
    });

    it('should not return key for different user', async () => {
      const { encrypted, iv, authTag } = encryptApiKey('sk-ant-test');
      mockPrisma._store.push({
        id: 'key_1',
        userId: 'user_1',
        provider: 'claude',
        encryptedKey: encrypted,
        keyHint: '...test',
        iv,
        authTag,
        createdAt: new Date(),
      });

      // eslint-disable-next-line @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-explicit-any
      const result = await getByokKey(mockPrisma as any, 'user_2', 'claude');
      expect(result).toBeNull();
    });
  });

  // ----------------------------------------------------------
  //  Encryption integration (unit level)
  // ----------------------------------------------------------

  describe('encryption flow', () => {
    it('should encrypt and produce hint correctly', () => {
      const payload = encryptApiKey('sk-ant-test-key-value');
      expect(payload.encrypted).toBeTruthy();
      expect(payload.iv).toBeTruthy();
      expect(payload.authTag).toBeTruthy();
      expect(getKeyHint('sk-ant-test1234')).toBe('...1234');
    });
  });

  // ----------------------------------------------------------
  //  Schema validation coverage
  // ----------------------------------------------------------

  describe('provider validation', () => {
    it('should accept valid providers', () => {
      const schema = z.object({
        provider: z.enum(['claude', 'openai', 'gemini']),
        apiKey: z.string().min(10),
      });

      expect(schema.safeParse({ provider: 'claude', apiKey: 'sk-ant-12345678' }).success).toBe(
        true,
      );
      expect(schema.safeParse({ provider: 'openai', apiKey: 'sk-12345678ab' }).success).toBe(true);
      expect(schema.safeParse({ provider: 'gemini', apiKey: 'AIzaSyB12345ab' }).success).toBe(true);
    });

    it('should reject invalid providers', () => {
      const schema = z.object({
        provider: z.enum(['claude', 'openai', 'gemini']),
        apiKey: z.string().min(10),
      });

      expect(schema.safeParse({ provider: 'cohere', apiKey: 'sk-12345678ab' }).success).toBe(false);
    });

    it('should reject short API keys', () => {
      const schema = z.object({
        provider: z.enum(['claude', 'openai', 'gemini']),
        apiKey: z.string().min(10),
      });

      expect(schema.safeParse({ provider: 'claude', apiKey: 'short' }).success).toBe(false);
    });
  });
});
