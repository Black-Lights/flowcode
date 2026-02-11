// apps/api/src/services/quota-service.ts
// Framework-agnostic — no Fastify objects

import type { QuotaTier, QuotaUsage } from '@flowcode/types';
import { QuotaExceededError } from '@flowcode/types';

// ============================================================
//  Tier Limits (from Dev Pipeline §8)
// ============================================================

/** Daily token limits per tier. */
const TIER_LIMITS: Readonly<Record<string, number>> = {
  free: 5_000,
  pro: 50_000,
  team: 200_000,
  'self-hosted': Infinity, // BYOK — unlimited
};

/** Default token limit when tier is unknown. */
const DEFAULT_LIMIT = 5_000;

// ============================================================
//  Dependency Interface
// ============================================================

export interface QuotaServiceDeps {
  /** Database access for persistent quota tracking. */
  readonly db: {
    getQuotaUsage: (userId: string) => Promise<QuotaUsage | null>;
    updateQuotaUsage: (userId: string, tokensUsed: number) => Promise<void>;
    resetQuotaIfExpired: (userId: string) => Promise<void>;
  };
  /** Optional Redis for caching (falls back to DB). */
  readonly cache?: {
    get: (key: string) => Promise<string | null>;
    set: (key: string, value: string, ttlSeconds: number) => Promise<void>;
  };
}

// ============================================================
//  Quota Service Type
// ============================================================

export interface QuotaService {
  checkQuota: (userId: string, tier: string) => Promise<QuotaUsage>;
  recordUsage: (userId: string, tokensConsumed: number) => Promise<void>;
  getUsage: (userId: string) => Promise<QuotaUsage>;
}

// ============================================================
//  Factory
// ============================================================

const CACHE_TTL_SECONDS = 60;

/**
 * Creates a quota service with dependency injection.
 * @param deps - Database and optional cache dependencies
 * @returns QuotaService with checkQuota, recordUsage, and getUsage methods
 */
export const createQuotaService = (deps: QuotaServiceDeps): QuotaService => {
  return {
    /**
     * Checks if a user has remaining quota for an AI operation.
     * @param userId - The user to check
     * @param tier - The user's subscription tier
     * @returns Current quota usage
     * @throws QuotaExceededError if quota is exhausted
     */
    async checkQuota(userId: string, tier: string): Promise<QuotaUsage> {
      // Reset expired periods first
      await deps.db.resetQuotaIfExpired(userId);

      // Check cache first (Redis fast path)
      if (deps.cache) {
        const cached = await deps.cache.get(`quota:${userId}`);
        if (cached) {
          const usage = JSON.parse(cached) as QuotaUsage;
          if (usage.tokensUsed >= usage.tokensLimit) {
            throw new QuotaExceededError(usage.tokensUsed, usage.tokensLimit, usage.periodEnd);
          }
          return usage;
        }
      }

      // Fetch from database
      const usage = await deps.db.getQuotaUsage(userId);
      const limit = TIER_LIMITS[tier] ?? DEFAULT_LIMIT;

      const currentUsage: QuotaUsage = usage ?? {
        userId,
        tokensUsed: 0,
        tokensLimit: limit,
        tier: tier as QuotaTier,
        periodStart: new Date().toISOString(),
        periodEnd: new Date(Date.now() + 86_400_000).toISOString(), // +24h
      };

      // Cache the result
      if (deps.cache) {
        await deps.cache.set(`quota:${userId}`, JSON.stringify(currentUsage), CACHE_TTL_SECONDS);
      }

      if (currentUsage.tokensUsed >= currentUsage.tokensLimit) {
        throw new QuotaExceededError(
          currentUsage.tokensUsed,
          currentUsage.tokensLimit,
          currentUsage.periodEnd,
        );
      }

      return currentUsage;
    },

    /**
     * Records token usage after an AI operation completes.
     * @param userId - The user to record for
     * @param tokensConsumed - Number of tokens consumed
     */
    async recordUsage(userId: string, tokensConsumed: number): Promise<void> {
      await deps.db.updateQuotaUsage(userId, tokensConsumed);

      // Invalidate cache so next check gets fresh data
      if (deps.cache) {
        await deps.cache.set(`quota:${userId}`, '', 0);
      }
    },

    /**
     * Gets current quota usage for display in the UI.
     * @param userId - The user to query
     * @returns Current quota usage (defaults to free tier if no record)
     */
    async getUsage(userId: string): Promise<QuotaUsage> {
      await deps.db.resetQuotaIfExpired(userId);
      const usage = await deps.db.getQuotaUsage(userId);
      return (
        usage ?? {
          userId,
          tokensUsed: 0,
          tokensLimit: TIER_LIMITS.free ?? DEFAULT_LIMIT,
          tier: 'free' as QuotaTier,
          periodStart: new Date().toISOString(),
          periodEnd: new Date(Date.now() + 86_400_000).toISOString(),
        }
      );
    },
  };
};

/** Exported for testing. */
export { TIER_LIMITS };
