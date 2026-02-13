// apps/api/src/routes/quota-routes.test.ts

import { describe, expect, it, vi } from 'vitest';

import type { QuotaUsage } from '@flowcode/types';

import { registerQuotaRoutes } from './quota-routes';

// ============================================================
//  Mock Fastify
// ============================================================

const createMockApp = () => {
  const routes = new Map<string, (req: unknown, rep: unknown) => Promise<unknown>>();
  return {
    get: vi.fn((path: string, handler: (req: unknown, rep: unknown) => Promise<unknown>) => {
      routes.set(path, handler);
    }),
    routes,
  };
};

const createMockReply = () => ({
  send: vi.fn().mockReturnThis(),
  status: vi.fn().mockReturnThis(),
});

// ============================================================
//  Tests
// ============================================================

describe('registerQuotaRoutes', () => {
  it('should register GET /api/v1/quota route', () => {
    const app = createMockApp();
    const quotaService = {
      getUsage: vi.fn(),
      checkQuota: vi.fn(),
      recordUsage: vi.fn(),
      checkCredits: vi.fn(),
      recordCredits: vi.fn(),
      getCreditUsage: vi.fn(),
    };

    registerQuotaRoutes(app as never, quotaService);

    expect(app.get).toHaveBeenCalledWith('/api/v1/quota', expect.any(Function));
  });

  it('should return quota usage for a user', async () => {
    const app = createMockApp();
    const usage: QuotaUsage = {
      userId: 'user_test01',
      tokensUsed: 100,
      tokensLimit: 5_000,
      tier: 'free',
      periodStart: '2026-02-10T00:00:00.000Z',
      periodEnd: '2026-02-11T00:00:00.000Z',
    };
    const quotaService = {
      getUsage: vi.fn().mockResolvedValue(usage),
      checkQuota: vi.fn(),
      recordUsage: vi.fn(),
      checkCredits: vi.fn(),
      recordCredits: vi.fn(),
      getCreditUsage: vi.fn().mockResolvedValue({ creditsUsed: 0, creditsLimit: 50 }),
    };

    registerQuotaRoutes(app as never, quotaService);

    const handler = app.routes.get('/api/v1/quota');
    if (!handler) throw new Error('Route not registered');
    const request = { headers: { 'x-user-id': 'user_test01' } };
    const reply = createMockReply();

    await handler(request, reply);

    expect(quotaService.getUsage).toHaveBeenCalledWith('user_test01');
    expect(reply.send).toHaveBeenCalledWith({ success: true, data: { ...usage, creditsUsed: 0, creditsLimit: 50 } });
  });

  it('should default to anonymous when no user header', async () => {
    const app = createMockApp();
    const quotaService = {
      getUsage: vi.fn().mockResolvedValue({ tokensUsed: 0 }),
      checkQuota: vi.fn(),
      recordUsage: vi.fn(),
      checkCredits: vi.fn(),
      recordCredits: vi.fn(),
      getCreditUsage: vi.fn(),
    };

    registerQuotaRoutes(app as never, quotaService);

    const handler = app.routes.get('/api/v1/quota');
    if (!handler) throw new Error('Route not registered');
    const request = { headers: {} };
    const reply = createMockReply();

    await handler(request, reply);

    expect(quotaService.getUsage).toHaveBeenCalledWith('anonymous');
  });

  it('should return 500 on service error', async () => {
    const app = createMockApp();
    const quotaService = {
      getUsage: vi.fn().mockRejectedValue(new Error('DB down')),
      checkQuota: vi.fn(),
      recordUsage: vi.fn(),
      checkCredits: vi.fn(),
      recordCredits: vi.fn(),
      getCreditUsage: vi.fn(),
    };

    registerQuotaRoutes(app as never, quotaService);

    const handler = app.routes.get('/api/v1/quota');
    if (!handler) throw new Error('Route not registered');
    const request = { headers: { 'x-user-id': 'user_x' } };
    const reply = createMockReply();

    await handler(request, reply);

    expect(reply.status).toHaveBeenCalledWith(500);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
        error: expect.objectContaining({ code: 'QUOTA_FETCH_ERROR' }),
      }),
    );
  });
});
