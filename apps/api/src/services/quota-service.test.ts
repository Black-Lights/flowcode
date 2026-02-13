// apps/api/src/services/quota-service.test.ts

import { describe, expect, it, vi } from 'vitest';

import type { CreditUsage, QuotaUsage } from '@flowcode/types';
import { MONTHLY_CREDIT_LIMITS, QuotaExceededError } from '@flowcode/types';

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
    getCreditUsage: vi.fn().mockResolvedValue(null),
    updateCreditUsage: vi.fn().mockResolvedValue(undefined),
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

  // ============================================================
  //  Credit-Based Methods (Week 17)
  // ============================================================

  describe('checkCredits', () => {
    it('should allow when credits are within limit', async () => {
      const creditUsage: CreditUsage = {
        userId: USER_ID,
        creditsUsed: 10,
        creditsLimit: 50,
        tier: 'free',
        periodStart: new Date().toISOString(),
        periodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      };
      const deps = createMockDeps();
      deps.db.getCreditUsage = vi.fn().mockResolvedValue(creditUsage);
      const service = createQuotaService(deps);

      const result = await service.checkCredits(USER_ID, 'free', 'standard');
      expect(result.creditsUsed).toBe(10);
      expect(result.creditsLimit).toBe(50);
    });

    it('should throw QuotaExceededError when credits would exceed limit', async () => {
      const creditUsage: CreditUsage = {
        userId: USER_ID,
        creditsUsed: 49,
        creditsLimit: 50,
        tier: 'free',
        periodStart: new Date().toISOString(),
        periodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      };
      const deps = createMockDeps();
      deps.db.getCreditUsage = vi.fn().mockResolvedValue(creditUsage);
      const service = createQuotaService(deps);

      // standard = 3 credits, 49 + 3 = 52 > 50
      await expect(service.checkCredits(USER_ID, 'free', 'standard')).rejects.toThrow(
        QuotaExceededError,
      );
    });

    it('should allow heavy operation when enough credits remain', async () => {
      const creditUsage: CreditUsage = {
        userId: USER_ID,
        creditsUsed: 30,
        creditsLimit: 50,
        tier: 'free',
        periodStart: new Date().toISOString(),
        periodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      };
      const deps = createMockDeps();
      deps.db.getCreditUsage = vi.fn().mockResolvedValue(creditUsage);
      const service = createQuotaService(deps);

      // heavy = 10 credits, 30 + 10 = 40 <= 50
      const result = await service.checkCredits(USER_ID, 'free', 'heavy');
      expect(result.creditsUsed).toBe(30);
    });

    it('should return default usage when no credit record exists', async () => {
      const deps = createMockDeps();
      deps.db.getCreditUsage = vi.fn().mockResolvedValue(null);
      const service = createQuotaService(deps);

      const result = await service.checkCredits(USER_ID, 'pro', 'light');
      expect(result.creditsUsed).toBe(0);
      expect(result.creditsLimit).toBe(500);
    });
  });

  describe('recordCredits', () => {
    it('should call updateCreditUsage with correct weight', async () => {
      const deps = createMockDeps();
      deps.db.updateCreditUsage = vi.fn().mockResolvedValue(undefined);
      const service = createQuotaService(deps);

      await service.recordCredits(USER_ID, 'standard');
      expect(deps.db.updateCreditUsage).toHaveBeenCalledWith(USER_ID, 3);
    });

    it('should record heavy credits (10 weight)', async () => {
      const deps = createMockDeps();
      deps.db.updateCreditUsage = vi.fn().mockResolvedValue(undefined);
      const service = createQuotaService(deps);

      await service.recordCredits(USER_ID, 'heavy');
      expect(deps.db.updateCreditUsage).toHaveBeenCalledWith(USER_ID, 10);
    });
  });

  describe('getCreditUsage', () => {
    it('should return existing credit usage', async () => {
      const creditUsage: CreditUsage = {
        userId: USER_ID,
        creditsUsed: 25,
        creditsLimit: 50,
        tier: 'free',
        periodStart: new Date().toISOString(),
        periodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      };
      const deps = createMockDeps();
      deps.db.getCreditUsage = vi.fn().mockResolvedValue(creditUsage);
      const service = createQuotaService(deps);

      const result = await service.getCreditUsage(USER_ID, 'free');
      expect(result.creditsUsed).toBe(25);
    });

    it('should return defaults when no record exists', async () => {
      const deps = createMockDeps();
      deps.db.getCreditUsage = vi.fn().mockResolvedValue(null);
      const service = createQuotaService(deps);

      const result = await service.getCreditUsage(USER_ID, 'pro');
      expect(result.creditsUsed).toBe(0);
      expect(result.creditsLimit).toBe(500);
    });
  });

  describe('MONTHLY_CREDIT_LIMITS', () => {
    it('should have correct credit limits for all tiers', () => {
      expect(MONTHLY_CREDIT_LIMITS.free).toBe(50);
      expect(MONTHLY_CREDIT_LIMITS.pro).toBe(500);
      expect(MONTHLY_CREDIT_LIMITS.team).toBe(500);
      expect(MONTHLY_CREDIT_LIMITS['self-hosted']).toBe(Infinity);
    });
  });
});
