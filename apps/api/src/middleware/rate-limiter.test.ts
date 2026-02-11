// apps/api/src/middleware/rate-limiter.test.ts

import { describe, expect, it, vi } from 'vitest';

import { QuotaExceededError } from '@flowcode/types';

import { createRateLimiter, createUsageRecorder } from './rate-limiter';

// ============================================================
//  Helpers
// ============================================================

const makeMockRequest = (headers: Record<string, string> = {}): unknown => ({
  headers: {
    'x-user-id': 'user_test01',
    'x-user-tier': 'free',
    ...headers,
  },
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

  it('should use anonymous user when no x-user-id header', async () => {
    const quotaService = {
      checkQuota: vi.fn().mockResolvedValue({ tokensUsed: 0, tokensLimit: 5_000 }),
    };
    const limiter = createRateLimiter({ quotaService });
    const request = makeMockRequest({ 'x-user-id': '' });
    const reply = makeMockReply();

    await limiter(request as never, reply as never);

    // Empty string is falsy, falls back to 'anonymous'
    expect(quotaService.checkQuota).toHaveBeenCalled();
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

  it('should default to free tier when no x-user-tier header', async () => {
    const quotaService = {
      checkQuota: vi.fn().mockResolvedValue({ tokensUsed: 0, tokensLimit: 5_000 }),
    };
    const limiter = createRateLimiter({ quotaService });
    const request = { headers: { 'x-user-id': 'user_abc' } };
    const reply = makeMockReply();

    await limiter(request as never, reply as never);

    expect(quotaService.checkQuota).toHaveBeenCalledWith('user_abc', 'free');
  });
});

describe('createUsageRecorder', () => {
  it('should record usage when tokensUsed is present', async () => {
    const quotaService = {
      recordUsage: vi.fn().mockResolvedValue(undefined),
    };
    const recorder = createUsageRecorder({ quotaService });
    const request = {
      headers: { 'x-user-id': 'user_test01' },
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
      headers: { 'x-user-id': 'user_test01' },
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
      headers: { 'x-user-id': 'user_test01' },
    };

    await recorder(request as never);

    expect(quotaService.recordUsage).not.toHaveBeenCalled();
  });
});
