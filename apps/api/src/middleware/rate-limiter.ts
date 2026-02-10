// apps/api/src/middleware/rate-limiter.ts

import type { FastifyReply, FastifyRequest } from 'fastify';

import { QuotaExceededError } from '@flowcode/types';

import type { QuotaService } from '../services/quota-service';

// ============================================================
//  Rate Limiter — pre-handler hook
// ============================================================

/**
 * Creates a Fastify preHandler that checks user quota before AI operations.
 * Applied ONLY to `/api/v1/ai/*` routes.
 *
 * Flow: extract user → checkQuota → allow or 429.
 *
 * @param deps - Requires a QuotaService instance
 * @returns Fastify preHandler hook
 */
export const createRateLimiter = (deps: {
  readonly quotaService: Pick<QuotaService, 'checkQuota'>;
}): ((request: FastifyRequest, reply: FastifyReply) => Promise<void>) => {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    // Extract user from headers (placeholder — auth is Phase 3B)
    const userId = (request.headers['x-user-id'] as string | undefined) ?? 'anonymous';
    const tier = (request.headers['x-user-tier'] as string | undefined) ?? 'free';

    try {
      await deps.quotaService.checkQuota(userId, tier);
    } catch (error: unknown) {
      if (error instanceof QuotaExceededError) {
        await reply.status(429).send({
          success: false,
          error: {
            code: 'QUOTA_EXCEEDED',
            message: `You've used ${String(error.tokensUsed)} of ${String(error.tokensLimit)} AI tokens this period. Resets on ${error.resetTimestamp}.`,
            tokensUsed: error.tokensUsed,
            tokensLimit: error.tokensLimit,
            resetTimestamp: error.resetTimestamp,
          },
        });
        return;
      }
      throw error;
    }
  };
};

// ============================================================
//  Usage Recorder — onResponse hook
// ============================================================

/**
 * Creates a Fastify onResponse hook that records actual token consumption.
 * Reads `tokensUsed` from the request context set by AI route handlers.
 *
 * @param deps - Requires a QuotaService instance
 * @returns Fastify onResponse hook
 */
export const createUsageRecorder = (deps: {
  readonly quotaService: Pick<QuotaService, 'recordUsage'>;
}): ((request: FastifyRequest) => Promise<void>) => {
  return async (request: FastifyRequest): Promise<void> => {
    const userId = (request.headers['x-user-id'] as string | undefined) ?? 'anonymous';

    // AI route handlers store tokensUsed on the request context
    const tokensUsed = (request as unknown as Record<string, unknown>).tokensUsed;
    if (typeof tokensUsed === 'number' && tokensUsed > 0) {
      await deps.quotaService.recordUsage(userId, tokensUsed);
    }
  };
};
