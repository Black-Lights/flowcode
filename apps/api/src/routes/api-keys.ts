// apps/api/src/routes/api-keys.ts
// CRUD routes for BYOK API key management

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { nanoid } from 'nanoid';
import { z } from 'zod';

import { AuthorizationError } from '@flowcode/types';

import type { PrismaClient } from '../generated/prisma/client';
import { decryptApiKey, encryptApiKey, getKeyHint } from '../services/encryption-service';

// ============================================================
//  Validation Schemas
// ============================================================

const _AI_PROVIDER = {
  CLAUDE: 'claude',
  OPENAI: 'openai',
  GEMINI: 'gemini',
} as const;

type AiProvider = (typeof _AI_PROVIDER)[keyof typeof _AI_PROVIDER];

const AddKeySchema = z.object({
  provider: z.enum(['claude', 'openai', 'gemini']),
  apiKey: z.string().min(10, 'API key must be at least 10 characters'),
});

// ============================================================
//  Key Validation (verify key works with provider)
// ============================================================

const PROVIDER_VALIDATION_URLS: Readonly<Record<AiProvider, string>> = {
  claude: 'https://api.anthropic.com/v1/messages',
  openai: 'https://api.openai.com/v1/models',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/models',
};

/**
 * Validates an API key by making a lightweight call to the provider.
 * Returns true if the key is valid, false if 401/403.
 * @param provider - The AI provider name
 * @param apiKey - The plaintext API key
 * @returns Whether the key is valid
 */
const validateProviderKey = async (provider: AiProvider, apiKey: string): Promise<boolean> => {
  try {
    const url = PROVIDER_VALIDATION_URLS[provider];
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };

    if (provider === 'claude') {
      headers['x-api-key'] = apiKey;
      headers['anthropic-version'] = '2023-06-01';
      // POST a minimal request — will fail with 400 (not 401) if key is valid
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 1,
          messages: [{ role: 'user', content: 'test' }],
        }),
      });
      // 401 = bad key. Anything else (200, 400, 429) = key works
      return response.status !== 401;
    }

    if (provider === 'openai') {
      headers['Authorization'] = `Bearer ${apiKey}`;
      const response = await fetch(url, { method: 'GET', headers });
      return response.status !== 401;
    }

    // provider === 'gemini'
    const response = await fetch(`${url}?key=${apiKey}`, { method: 'GET' });
    return response.status !== 400 && response.status !== 403;
  } catch {
    // Network error — can't validate, allow optimistically
    return true;
  }
};

// ============================================================
//  Route Registration
// ============================================================

/**
 * Registers BYOK API key management routes.
 * @param app - Fastify instance
 * @param prisma - Prisma client for DB access
 */
export const registerApiKeyRoutes = (app: FastifyInstance, prisma: PrismaClient): void => {
  // ── POST /api/v1/user/api-keys — Add a new API key ──
  app.post('/api/v1/user/api-keys', async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user?.id) {
      throw new AuthorizationError('Authentication required');
    }

    const parsed = AddKeySchema.safeParse(request.body);
    if (!parsed.success) {
      await reply.status(400).send({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid input',
        },
      });
      return;
    }

    const { provider, apiKey } = parsed.data;
    const userId = request.user.id;

    // Validate key with provider
    const isValid = await validateProviderKey(provider, apiKey);
    if (!isValid) {
      await reply.status(400).send({
        success: false,
        error: {
          code: 'INVALID_API_KEY',
          message: `The ${provider} API key is invalid or unauthorized`,
        },
      });
      return;
    }

    // Encrypt the key
    const { encrypted, iv, authTag } = encryptApiKey(apiKey);
    const hint = getKeyHint(apiKey);

    // Upsert (one key per provider per user)
    const existing = await prisma.userApiKey.findUnique({
      where: { userId_provider: { userId, provider } },
    });

    if (existing) {
      await prisma.userApiKey.update({
        where: { id: existing.id },
        data: { encryptedKey: encrypted, iv, authTag, keyHint: hint },
      });

      await reply.status(200).send({
        success: true,
        data: {
          id: existing.id,
          provider,
          keyHint: hint,
          createdAt: existing.createdAt.toISOString(),
        },
      });
      return;
    }

    const record = await prisma.userApiKey.create({
      data: {
        id: nanoid(10),
        userId,
        provider,
        encryptedKey: encrypted,
        iv,
        authTag,
        keyHint: hint,
      },
    });

    await reply.status(201).send({
      success: true,
      data: { id: record.id, provider, keyHint: hint, createdAt: record.createdAt.toISOString() },
    });
  });

  // ── GET /api/v1/user/api-keys — List user's API keys ──
  app.get('/api/v1/user/api-keys', async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user?.id) {
      throw new AuthorizationError('Authentication required');
    }

    try {
      const keys = await prisma.userApiKey.findMany({
        where: { userId: request.user.id },
        orderBy: { createdAt: 'desc' },
        select: { id: true, provider: true, keyHint: true, createdAt: true },
      });

      await reply.status(200).send({
        success: true,
        data: keys.map((k) => ({
          id: k.id,
          provider: k.provider,
          keyHint: k.keyHint,
          createdAt: k.createdAt.toISOString(),
        })),
      });
    } catch {
      // Database unavailable (e.g. no FLOWCODE_DATABASE_URL configured).
      // Return empty array so the UI degrades gracefully.
      await reply.status(200).send({ success: true, data: [] });
    }
  });

  // ── DELETE /api/v1/user/api-keys/:id — Delete an API key ──
  app.delete('/api/v1/user/api-keys/:id', async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user?.id) {
      throw new AuthorizationError('Authentication required');
    }

    const { id } = request.params as { id: string };

    const key = await prisma.userApiKey.findUnique({ where: { id } });

    if (!key) {
      await reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'API key not found' },
      });
      return;
    }

    if (key.userId !== request.user.id) {
      throw new AuthorizationError("Cannot delete another user's API key");
    }

    await prisma.userApiKey.delete({ where: { id } });

    await reply.status(200).send({ success: true, data: { deleted: true } });
  });

  // ── Internal helper: Get decrypted BYOK key for a user+provider ──
  // This is NOT a route — it's used by the rate limiter BYOK check
};

/**
 * Retrieves a decrypted BYOK API key for a user and provider.
 * Used internally by the rate limiter to bypass quota for BYOK users.
 * @param prisma - Prisma client
 * @param userId - The user ID
 * @param provider - The AI provider
 * @returns Decrypted API key or null
 */
export const getByokKey = async (
  prisma: PrismaClient,
  userId: string,
  provider: string,
): Promise<string | null> => {
  const record = await prisma.userApiKey.findUnique({
    where: { userId_provider: { userId, provider } },
  });

  if (!record) return null;

  return decryptApiKey(record.encryptedKey, record.iv, record.authTag);
};
