import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import Fastify from 'fastify';

import { createRateLimiter, createUsageRecorder } from './middleware/rate-limiter';
import { registerAiRoutes } from './routes/ai';
import { registerCodeGenRoutes } from './routes/code-gen';
import { registerExecutionRoutes } from './routes/execution';
import { registerPypiRoutes } from './routes/pypi-routes';
import { registerQuotaRoutes } from './routes/quota-routes';
import { createQuotaService } from './services/quota-service';

const PORT = Number(process.env.FLOWCODE_API_PORT) || 3001;

async function start(): Promise<void> {
  const app = Fastify({ logger: true });

  await app.register(cors, { origin: true });

  // Register WebSocket support (needed for execution streaming)
  await app.register(websocket);

  app.get('/api/v1/health', () => ({ success: true, data: { status: 'ok' } }));

  // ── Quota Service (in-memory stub DB — replaced with real DB in Phase 2) ──
  const quotaRecords = new Map<
    string,
    {
      tokensUsed: number;
      tokensLimit: number;
      tier: string;
      periodStart: string;
      periodEnd: string;
    }
  >();

  const quotaService = createQuotaService({
    db: {
      getQuotaUsage(userId) {
        const record = quotaRecords.get(userId);
        if (!record) return Promise.resolve(null);
        return Promise.resolve({
          userId,
          ...record,
          tier: record.tier as 'free' | 'pro' | 'team' | 'self-hosted',
        });
      },
      updateQuotaUsage(userId, tokensUsed) {
        const existing = quotaRecords.get(userId);
        if (existing) {
          existing.tokensUsed += tokensUsed;
        }
        return Promise.resolve();
      },
      resetQuotaIfExpired(userId) {
        const existing = quotaRecords.get(userId);
        if (existing && new Date(existing.periodEnd) < new Date()) {
          existing.tokensUsed = 0;
          existing.periodStart = new Date().toISOString();
          existing.periodEnd = new Date(Date.now() + 86_400_000).toISOString();
        }
        return Promise.resolve();
      },
    },
  });

  // ── Rate limiter (applied to AI routes only) ──
  const rateLimiter = createRateLimiter({ quotaService });
  const usageRecorder = createUsageRecorder({ quotaService });

  // Register route modules
  registerPypiRoutes(app);
  registerCodeGenRoutes(app);
  registerQuotaRoutes(app, quotaService);

  // Register AI routes with rate limiter hooks
  const stubAiService = {
    generateBlock(params: unknown) {
      return Promise.resolve({ stub: true, params });
    },
    validateConnection(params: unknown) {
      return Promise.resolve({ stub: true, params });
    },
  };

  registerAiRoutes(app, { aiService: stubAiService });

  // Apply rate limiter + usage recorder to all /api/v1/ai/* routes
  app.addHook('preHandler', async (request, reply) => {
    if (request.url.startsWith('/api/v1/ai/')) {
      await rateLimiter(request, reply);
    }
  });

  app.addHook('onResponse', async (request) => {
    if (request.url.startsWith('/api/v1/ai/')) {
      await usageRecorder(request);
    }
  });

  // ── Execution routes (gated behind FLOWCODE_ENABLE_EXECUTION) ──
  if (process.env.FLOWCODE_ENABLE_EXECUTION === 'true') {
    registerExecutionRoutes(app);
  }

  await app.listen({ port: PORT, host: '0.0.0.0' });
}

start().catch((err: unknown) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
