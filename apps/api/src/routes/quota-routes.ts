// apps/api/src/routes/quota-routes.ts

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import type { QuotaService } from '../services/quota-service';

// ============================================================
//  Route Registration
// ============================================================

/**
 * Registers quota-related routes on the Fastify instance.
 * @param app - Fastify instance
 * @param quotaService - The quota service to delegate to
 */
export const registerQuotaRoutes = (app: FastifyInstance, quotaService: QuotaService): void => {
  /**
   * GET /api/v1/quota — fetch current user's quota usage.
   * Returns: { success: true, data: QuotaUsage }
   */
  app.get('/api/v1/quota', async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.user?.id ?? (request.headers['x-user-id'] as string | undefined) ?? 'anonymous';
    const tier = (request.user?.tier as string | undefined) ?? 'free';

    try {
      const usage = await quotaService.getUsage(userId);
      let credits: { creditsUsed: number; creditsLimit: number };
      try {
        credits = await quotaService.getCreditUsage(userId, tier);
      } catch {
        // Fall back to defaults if credit lookup fails
        credits = { creditsUsed: 0, creditsLimit: 50 };
      }
      return await reply.send({
        success: true,
        data: {
          ...usage,
          creditsUsed: credits.creditsUsed,
          creditsLimit: credits.creditsLimit,
        },
      });
    } catch {
      return await reply.status(500).send({
        success: false,
        error: { code: 'QUOTA_FETCH_ERROR', message: 'Failed to fetch quota' },
      });
    }
  });
};
