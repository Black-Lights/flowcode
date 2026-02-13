// apps/api/src/middleware/rate-limiter.test.ts

import { describe, expect, it, vi } from 'vitest';

import { QuotaExceededError } from '@flowcode/types';

import { createRateLimiter, createUsageRecorder } from './rate-limiter';

// ============================================================
//  Helpers
// ============================================================

const makeMockRequest = (user?: { id: string; tier: string }): unknown => ({
  user: user ?? { id: 'user_test01', tier: 'free' },
  headers: {},
});

const makeMockReply = () => {
  const reply = {
    status: vi.fn().mockReturnThis(),
    send: vi.fn().mockResolvedValue(undefined),
  };
  return reply;
};

// ============================================================
//  Tests
// ============================================================

describe('createRateLimiter', () => {
  it('should allow request when quota is within limit', async () => {
    const quotaService = {
      checkQuota: vi.fn().mockResolvedValue({ tokensUsed: 100, tokensLimit: 5_000 }),
    };
    const limiter = createRateLimiter({ quotaService });
    const request = makeMockRequest();
    const reply = makeMockReply();

    await limiter(request as never, reply as never);

    expect(quotaService.checkQuota).toHaveBeenCalledWith('user_test01', 'free');
    expect(reply.status).not.toHaveBeenCalled();
  });

  it('should return 429 when quota is exceeded', async () => {
    const quotaService = {
      checkQuota: vi
        .fn()
        .mockRejectedValue(new QuotaExceededError(5_000, 5_000, '2026-02-11T00:00:00.000Z')),
    };
    const limiter = createRateLimiter({ quotaService });
    const request = makeMockRequest();
    const reply = makeMockReply();

    await limiter(request as never, reply as never);

    expect(reply.status).toHaveBeenCalledWith(429);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
        error: expect.objectContaining({
          code: 'QUOTA_EXCEEDED',
          tokensUsed: 5_000,
          tokensLimit: 5_000,
        }),
      }),
    );
  });

  it('should use anonymous user when no user on request', async () => {
    const quotaService = {
      checkQuota: vi.fn().mockResolvedValue({ tokensUsed: 0, tokensLimit: 5_000 }),
    };
    const limiter = createRateLimiter({ quotaService });
    const request = { headers: {} };
    const reply = makeMockReply();

    await limiter(request as never, reply as never);

    expect(quotaService.checkQuota).toHaveBeenCalledWith('anonymous', 'free');
  });

  it('should rethrow non-quota errors', async () => {
    const quotaService = {
      checkQuota: vi.fn().mockRejectedValue(new Error('DB connection failed')),
    };
    const limiter = createRateLimiter({ quotaService });
    const request = makeMockRequest();
    const reply = makeMockReply();

    await expect(limiter(request as never, reply as never)).rejects.toThrow('DB connection failed');
  });

  it('should default to free tier when user has no tier', async () => {
    const quotaService = {
      checkQuota: vi.fn().mockResolvedValue({ tokensUsed: 0, tokensLimit: 5_000 }),
    };
    const limiter = createRateLimiter({ quotaService });
    const request = { user: { id: 'user_abc' }, headers: {} };
    const reply = makeMockReply();

    await limiter(request as never, reply as never);

    expect(quotaService.checkQuota).toHaveBeenCalledWith('user_abc', 'free');
  });

  it('should bypass quota when BYOK key exists', async () => {
    const quotaService = {
      checkQuota: vi.fn().mockResolvedValue({ tokensUsed: 0, tokensLimit: 5_000 }),
    };
    const mockPrisma = {
      userApiKey: {
        findUnique: vi.fn().mockResolvedValue({
          encryptedKey: 'enc',
          iv: 'iv',
          authTag: 'tag',
        }),
      },
    };

    // Mock the getByokKey import to return a key
    vi.spyOn(await import('../routes/api-keys'), 'getByokKey').mockResolvedValue('sk-ant-byok-key');

    const limiter = createRateLimiter({ quotaService, prisma: mockPrisma as never });
    const request = makeMockRequest({ id: 'user_byok', tier: 'pro' });
    (request as Record<string, unknown>).body = { provider: 'claude' };
    const reply = makeMockReply();

    await limiter(request as never, reply as never);

    // Quota should NOT be checked — BYOK bypasses it
    expect(quotaService.checkQuota).not.toHaveBeenCalled();
    // Key should be attached to request
    expect((request as Record<string, unknown>).byokApiKey).toBe('sk-ant-byok-key');

    vi.restoreAllMocks();
  });

  it('should fall through to quota check when no BYOK key', async () => {
    const quotaService = {
      checkQuota: vi.fn().mockResolvedValue({ tokensUsed: 100, tokensLimit: 5_000 }),
    };

    vi.spyOn(await import('../routes/api-keys'), 'getByokKey').mockResolvedValue(null);

    const limiter = createRateLimiter({ quotaService, prisma: {} as never });
    const request = makeMockRequest({ id: 'user_no_byok', tier: 'free' });
    (request as Record<string, unknown>).body = { provider: 'claude' };
    const reply = makeMockReply();

    await limiter(request as never, reply as never);

    expect(quotaService.checkQuota).toHaveBeenCalledWith('user_no_byok', 'free');
    vi.restoreAllMocks();
  });
});

describe('createUsageRecorder', () => {
  it('should record usage when tokensUsed is present', async () => {
    const quotaService = {
      recordUsage: vi.fn().mockResolvedValue(undefined),
    };
    const recorder = createUsageRecorder({ quotaService });
    const request = {
      user: { id: 'user_test01', tier: 'free' },
      tokensUsed: 250,
    };

    await recorder(request as never);

    expect(quotaService.recordUsage).toHaveBeenCalledWith('user_test01', 250);
  });

  it('should not record when tokensUsed is zero', async () => {
    const quotaService = {
      recordUsage: vi.fn().mockResolvedValue(undefined),
    };
    const recorder = createUsageRecorder({ quotaService });
    const request = {
      user: { id: 'user_test01', tier: 'free' },
      tokensUsed: 0,
    };

    await recorder(request as never);

    expect(quotaService.recordUsage).not.toHaveBeenCalled();
  });

  it('should not record when tokensUsed is absent', async () => {
    const quotaService = {
      recordUsage: vi.fn().mockResolvedValue(undefined),
    };
    const recorder = createUsageRecorder({ quotaService });
    const request = {
      user: { id: 'user_test01', tier: 'free' },
    };

    await recorder(request as never);

    expect(quotaService.recordUsage).not.toHaveBeenCalled();
  });
});
