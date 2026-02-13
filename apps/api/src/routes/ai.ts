// /api/v1/ai/* routes
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { createClaudeProvider } from '@flowcode/ai-client/server';
import { AIServiceError } from '@flowcode/types';

import type { PrismaClient } from '../generated/prisma/client';

import { getByokKey } from './api-keys';

// ────────────────────────────────────────────────────────────
//  Request Schemas (Zod validation on all inputs)
// ────────────────────────────────────────────────────────────

const GenerateBlockBodySchema = z.object({
  moduleName: z.string().min(1),
  moduleVersion: z.string().optional(),
  context: z
    .object({
      nodeCount: z.number().int().min(0),
      edgeCount: z.number().int().min(0),
    })
    .optional(),
});

const ValidateConnectionBodySchema = z.object({
  sourcePort: z.object({
    label: z.string().min(1),
    dataType: z.string().min(1),
    description: z.string().default(''),
  }),
  targetPort: z.object({
    label: z.string().min(1),
    dataType: z.string().min(1),
    description: z.string().default(''),
  }),
  pipelineContext: z.string().optional(),
});

// ────────────────────────────────────────────────────────────
//  BYOK Key Resolution Helper
// ────────────────────────────────────────────────────────────

const MAX_PROVIDER_CACHE = 50;
const providerCache = new Map<string, ReturnType<typeof createClaudeProvider>>();

const getOrCreateProvider = (apiKey: string) => {
  const cached = providerCache.get(apiKey);
  if (cached) return cached;

  if (providerCache.size >= MAX_PROVIDER_CACHE) {
    const firstKey = providerCache.keys().next().value as string;
    providerCache.delete(firstKey);
  }

  const provider = createClaudeProvider({ apiKey });
  providerCache.set(apiKey, provider);
  return provider;
};

/**
 * Resolves the Claude API key for the current user.
 * 1. User's BYOK key from DB
 * 2. Server-level FLOWCODE_CLAUDE_API_KEY env var
 * 3. Throws if neither available
 */
const resolveApiKey = async (
  prisma: PrismaClient | null,
  userId: string | undefined,
  defaultKey: string | undefined,
): Promise<string> => {
  // Try BYOK first
  if (prisma && userId) {
    try {
      const byokKey = await getByokKey(prisma, userId, 'claude');
      if (byokKey) return byokKey;
    } catch {
      // Fall through to server key
    }
  }

  if (defaultKey) return defaultKey;

  throw new AIServiceError(
    'No API key configured. Add your Claude API key in Settings → API Keys, ' +
      'or set FLOWCODE_CLAUDE_API_KEY on the server.',
  );
};

// ────────────────────────────────────────────────────────────
//  Route Registration
// ────────────────────────────────────────────────────────────

/**
 * Registers AI-related routes.
 *
 * Routes follow backend-api.instructions.md:
 * - Thin handlers: validate → resolve key → call provider → respond
 * - Response format: `{ success: true, data }` or `{ success: false, error }`
 * - Zod validation on all inputs
 * - BYOK: resolves user's own API key, falls back to server-level key
 */
export const registerAiRoutes = (
  app: FastifyInstance,
  opts: {
    aiService: {
      generateBlock: (params: unknown) => Promise<unknown>;
      validateConnection: (params: unknown) => Promise<unknown>;
    };
    prisma?: PrismaClient;
    defaultClaudeKey?: string;
  },
): void => {
  // GET /api/v1/ai/status — Lightweight check: is the server-level key configured?
  // No DB needed, safe to call without a running database.
  app.get('/api/v1/ai/status', async (_request, reply) => {
    const hasServerKey = Boolean(opts.defaultClaudeKey);
    const model = process.env['FLOWCODE_CLAUDE_MODEL'] ?? 'claude-sonnet-4-20250514';
    await reply.status(200).send({
      success: true,
      data: {
        serverKeyConfigured: hasServerKey,
        model: hasServerKey ? model : null,
      },
    });
  });

  // POST /api/v1/ai/generate-block
  app.post('/api/v1/ai/generate-block', async (request, reply) => {
    const parsed = GenerateBlockBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.message },
      });
    }

    try {
      // Resolve BYOK key → create per-request provider if available
      const apiKey = await resolveApiKey(
        opts.prisma ?? null,
        request.user?.id,
        opts.defaultClaudeKey,
      );
      const provider = getOrCreateProvider(apiKey);
      const result = await provider.generateBlock({
        moduleName: parsed.data.moduleName,
        context: { nodes: [], edges: [] } as unknown as Parameters<
          typeof provider.generateBlock
        >[0]['context'],
        language: 'python',
      });
      return await reply.send({ success: true, data: result });
    } catch (error: unknown) {
      if (error instanceof AIServiceError) {
        request.log.error({ err: error }, 'AI generate-block failed');
        return await reply.status(502).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      request.log.error({ err: error }, 'AI generate-block unexpected error');
      throw error;
    }
  });

  // POST /api/v1/ai/validate-connection
  app.post('/api/v1/ai/validate-connection', async (request, reply) => {
    const parsed = ValidateConnectionBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.message },
      });
    }

    try {
      const apiKey = await resolveApiKey(
        opts.prisma ?? null,
        request.user?.id,
        opts.defaultClaudeKey,
      );
      const provider = getOrCreateProvider(apiKey);
      const result = await provider.validateConnection({
        sourcePort: {
          id: 'source-port',
          label: parsed.data.sourcePort.label,
          direction: 'output',
          dataType: parsed.data.sourcePort.dataType as Parameters<
            typeof provider.validateConnection
          >[0]['sourcePort']['dataType'],
          required: true,
          description: parsed.data.sourcePort.description,
        },
        targetPort: {
          id: 'target-port',
          label: parsed.data.targetPort.label,
          direction: 'input',
          dataType: parsed.data.targetPort.dataType as Parameters<
            typeof provider.validateConnection
          >[0]['targetPort']['dataType'],
          required: true,
          description: parsed.data.targetPort.description,
        },
        context: { nodes: [], edges: [] } as unknown as Parameters<
          typeof provider.validateConnection
        >[0]['context'],
      });
      return await reply.send({ success: true, data: result });
    } catch (error: unknown) {
      if (error instanceof AIServiceError) {
        return await reply.status(502).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });
};
