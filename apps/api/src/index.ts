import { S3Client } from '@aws-sdk/client-s3';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import websocket from '@fastify/websocket';
import { PrismaPg } from '@prisma/adapter-pg';
import Fastify from 'fastify';
import pg from 'pg';

import { PrismaClient } from './generated/prisma/client';
import { createAuthMiddleware } from './middleware/auth';
import { createErrorHandler } from './middleware/error-handler';
import { createRateLimiter, createUsageRecorder } from './middleware/rate-limiter';
import { registerAiRoutes } from './routes/ai';
import { registerApiKeyRoutes } from './routes/api-keys';
import { registerAuthRoutes } from './routes/auth';
import { registerCodeGenRoutes } from './routes/code-gen';
import { registerExecutionRoutes } from './routes/execution';
import { registerFileRoutes } from './routes/files';
import { registerPypiRoutes } from './routes/pypi-routes';
import { registerQuotaRoutes } from './routes/quota-routes';
import { createAuthInstance } from './services/auth-service';
import { createFileService } from './services/file-service';
import { createQuotaService } from './services/quota-service';

const PORT = Number(process.env.FLOWCODE_API_PORT) || 3001;

async function start(): Promise<void> {
  const app = Fastify({ logger: true });

  // ── Error Handler (must be first) ──
  app.setErrorHandler(createErrorHandler());

  // ── CORS ──
  const trustedOrigins = (process.env.FLOWCODE_TRUSTED_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim());

  await app.register(cors, {
    origin: trustedOrigins,
    credentials: true, // Required for auth cookies
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  });

  await app.register(websocket);
  await app.register(multipart, { limits: { fileSize: 50 * 1024 * 1024 } });

  // ── Database ──
  const connectionString =
    process.env['FLOWCODE_DATABASE_URL'] ?? process.env['DATABASE_URL'] ?? '';
  const pool = new pg.Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  // ── Auth ──
  const auth = createAuthInstance(prisma);
  const authMiddleware = createAuthMiddleware(auth);

  // ── Health (no auth required) ──
  app.get('/api/v1/health', () => ({ success: true, data: { status: 'ok' } }));

  // ── Auth routes (no auth required — handles login/signup) ──
  registerAuthRoutes(app, auth);

  // ── Quota Service (real Prisma DB) ──
  const quotaService = createQuotaService({
    db: {
      async getQuotaUsage(userId) {
        const record = await prisma.userQuota.findUnique({ where: { userId } });
        if (!record) return null;
        return {
          userId: record.userId,
          tokensUsed: record.tokensUsed,
          tokensLimit: record.tokensLimit,
          tier: record.tier as 'free' | 'pro' | 'team' | 'self-hosted',
          periodStart: record.periodStart.toISOString(),
          periodEnd: record.periodEnd.toISOString(),
        };
      },
      async updateQuotaUsage(userId, tokensUsed) {
        await prisma.userQuota.update({
          where: { userId },
          data: { tokensUsed: { increment: tokensUsed } },
        });
      },
      async resetQuotaIfExpired(userId) {
        const record = await prisma.userQuota.findUnique({ where: { userId } });
        if (record && record.periodEnd < new Date()) {
          await prisma.userQuota.update({
            where: { userId },
            data: {
              tokensUsed: 0,
              creditsUsed: 0,
              periodStart: new Date(),
              periodEnd: new Date(Date.now() + 30 * 86_400_000), // +30 days
            },
          });
        }
      },
    },
  });

  // ── Protected Routes (auth required) ──
  app.addHook('preHandler', async (request, reply) => {
    // Skip auth for health, auth routes, PyPI proxy, and code gen (stateless transpilation)
    const publicPaths = ['/api/v1/health', '/api/auth/', '/api/v1/code/', '/api/v1/pypi/'];
    const isPublic = publicPaths.some((p) => request.url.startsWith(p));

    if (!isPublic) {
      await authMiddleware(request, reply);
    }
  });

  // ── Rate limiter (AI routes only) ──
  const rateLimiter = createRateLimiter({ quotaService, prisma });
  const usageRecorder = createUsageRecorder({ quotaService });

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

  // ── Register routes ──
  registerPypiRoutes(app);
  registerCodeGenRoutes(app);
  registerQuotaRoutes(app, quotaService);
  registerExecutionRoutes(app);

  registerApiKeyRoutes(app, prisma);

  // ── File Service (S3 + Prisma) ──
  const s3 = new S3Client({
    region: process.env['FLOWCODE_S3_REGION'] ?? 'us-east-1',
    ...(process.env['FLOWCODE_S3_ENDPOINT']
      ? {
          endpoint: process.env['FLOWCODE_S3_ENDPOINT'],
          forcePathStyle: true,
        }
      : {}),
  });
  const fileService = createFileService({
    prisma,
    s3,
    bucket: process.env['FLOWCODE_S3_BUCKET'] ?? 'flowcode-files',
  });
  registerFileRoutes(app, fileService);

  // ── AI Service (BYOK key resolution + server-level fallback) ──
  const defaultClaudeKey = process.env['FLOWCODE_CLAUDE_API_KEY'];
  const stubAiService = {
    generateBlock(params: unknown) {
      return Promise.resolve({ stub: true, params });
    },
    validateConnection(params: unknown) {
      return Promise.resolve({ stub: true, params });
    },
  };
  registerAiRoutes(app, {
    aiService: stubAiService,
    prisma,
    defaultClaudeKey,
  });

  await app.listen({ port: PORT, host: '0.0.0.0' });
}

start().catch((err: unknown) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
