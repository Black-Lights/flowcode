// apps/api/src/services/quota-service.test.ts

import { describe, expect, it, vi } from 'vitest';

import type { QuotaUsage } from '@flowcode/types';
import { QuotaExceededError } from '@flowcode/types';

import { createQuotaService, TIER_LIMITS } from './quota-service';

// ============================================================
//  Helpers
// ============================================================

const USER_ID = 'user_test01';

const createMockDeps = (usage: QuotaUsage | null = null) => ({
  db: {
    getQuotaUsage: vi.fn().mockResolvedValue(usage),
    updateQuotaUsage: vi.fn().mockResolvedValue(undefined),
    resetQuotaIfExpired: vi.fn().mockResolvedValue(undefined),
  },
  cache: {
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue(undefined),
  },
});

const makeUsage = (overrides: Partial<QuotaUsage> = {}): QuotaUsage => ({
  userId: USER_ID,
  tokensUsed: 100,
  tokensLimit: 5_000,
  tier: 'free',
  periodStart: '2026-02-10T00:00:00.000Z',
  periodEnd: '2026-02-11T00:00:00.000Z',
  ...overrides,
});

// ============================================================
//  Tests
// ============================================================

describe('QuotaService', () => {
  describe('checkQuota', () => {
    it('should return usage when within limits', async () => {
      const usage = makeUsage({ tokensUsed: 100 });
      const deps = createMockDeps(usage);
      const service = createQuotaService(deps);

      const result = await service.checkQuota(USER_ID, 'free');

      expect(result.tokensUsed).toBe(100);
      expect(result.tokensLimit).toBe(5_000);
      expect(deps.db.resetQuotaIfExpired).toHaveBeenCalledWith(USER_ID);
    });

    it('should throw QuotaExceededError when tokens exhausted', async () => {
      const usage = makeUsage({ tokensUsed: 5_000, tokensLimit: 5_000 });
      const deps = createMockDeps(usage);
      const service = createQuotaService(deps);

      await expect(service.checkQuota(USER_ID, 'free')).rejects.toThrow(QuotaExceededError);
    });

    it('should create default usage for new users', async () => {
      const deps = createMockDeps(null);
      const service = createQuotaService(deps);

      const result = await service.checkQuota(USER_ID, 'free');

      expect(result.tokensUsed).toBe(0);
      expect(result.tokensLimit).toBe(5_000);
    });

    it('should use pro tier limits for pro users', async () => {
      const deps = createMockDeps(null);
      const service = createQuotaService(deps);

      const result = await service.checkQuota(USER_ID, 'pro');

      expect(result.tokensLimit).toBe(50_000);
    });

    it('should use team tier limits', async () => {
      const deps = createMockDeps(null);
      const service = createQuotaService(deps);

      const result = await service.checkQuota(USER_ID, 'team');

      expect(result.tokensLimit).toBe(200_000);
    });

    it('should default to free tier for unknown tier', async () => {
      const deps = createMockDeps(null);
      const service = createQuotaService(deps);

      const result = await service.checkQuota(USER_ID, 'unknown-tier');

      expect(result.tokensLimit).toBe(5_000);
    });

    it('should use cache when available', async () => {
      const usage = makeUsage({ tokensUsed: 200 });
      const deps = createMockDeps(null);
      deps.cache.get.mockResolvedValue(JSON.stringify(usage));
      const service = createQuotaService(deps);

      const result = await service.checkQuota(USER_ID, 'free');

      expect(result.tokensUsed).toBe(200);
      expect(deps.db.getQuotaUsage).not.toHaveBeenCalled();
    });

    it('should throw from cache when quota exceeded in cache', async () => {
      const usage = makeUsage({ tokensUsed: 5_000, tokensLimit: 5_000 });
      const deps = createMockDeps(null);
      deps.cache.get.mockResolvedValue(JSON.stringify(usage));
      const service = createQuotaService(deps);

      await expect(service.checkQuota(USER_ID, 'free')).rejects.toThrow(QuotaExceededError);
    });

    it('should cache the result after fetching from DB', async () => {
      const deps = createMockDeps(null);
      const service = createQuotaService(deps);

      await service.checkQuota(USER_ID, 'free');

      expect(deps.cache.set).toHaveBeenCalledWith(`quota:${USER_ID}`, expect.any(String), 60);
    });

    it('should work without cache (DB only)', async () => {
      const usage = makeUsage({ tokensUsed: 50 });
      const deps = {
        db: {
          getQuotaUsage: vi.fn().mockResolvedValue(usage),
          updateQuotaUsage: vi.fn().mockResolvedValue(undefined),
          resetQuotaIfExpired: vi.fn().mockResolvedValue(undefined),
        },
      };
      const service = createQuotaService(deps);

      const result = await service.checkQuota(USER_ID, 'free');

      expect(result.tokensUsed).toBe(50);
    });
  });

  describe('recordUsage', () => {
    it('should update DB and invalidate cache', async () => {
      const deps = createMockDeps(null);
      const service = createQuotaService(deps);

      await service.recordUsage(USER_ID, 150);

      expect(deps.db.updateQuotaUsage).toHaveBeenCalledWith(USER_ID, 150);
      expect(deps.cache.set).toHaveBeenCalledWith(`quota:${USER_ID}`, '', 0);
    });

    it('should work without cache', async () => {
      const deps = {
        db: {
          getQuotaUsage: vi.fn().mockResolvedValue(null),
          updateQuotaUsage: vi.fn().mockResolvedValue(undefined),
          resetQuotaIfExpired: vi.fn().mockResolvedValue(undefined),
        },
      };
      const service = createQuotaService(deps);

      await service.recordUsage(USER_ID, 100);

      expect(deps.db.updateQuotaUsage).toHaveBeenCalledWith(USER_ID, 100);
    });
  });

  describe('getUsage', () => {
    it('should return usage from DB', async () => {
      const usage = makeUsage({ tokensUsed: 300 });
      const deps = createMockDeps(usage);
      const service = createQuotaService(deps);

      const result = await service.getUsage(USER_ID);

      expect(result.tokensUsed).toBe(300);
      expect(deps.db.resetQuotaIfExpired).toHaveBeenCalledWith(USER_ID);
    });

    it('should return free tier defaults for new users', async () => {
      const deps = createMockDeps(null);
      const service = createQuotaService(deps);

      const result = await service.getUsage(USER_ID);

      expect(result.tokensUsed).toBe(0);
      expect(result.tier).toBe('free');
    });
  });

  describe('TIER_LIMITS', () => {
    it('should have correct limits for all tiers', () => {
      expect(TIER_LIMITS.free).toBe(5_000);
      expect(TIER_LIMITS.pro).toBe(50_000);
      expect(TIER_LIMITS.team).toBe(200_000);
      expect(TIER_LIMITS['self-hosted']).toBe(Infinity);
    });
  });
});
