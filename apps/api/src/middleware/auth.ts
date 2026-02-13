// apps/api/src/middleware/auth.ts
// Validates Better Auth session and attaches user to request

import type { FastifyReply, FastifyRequest } from 'fastify';

import { AuthenticationError } from '@flowcode/types';

import type { AuthInstance } from '../services/auth-service';

// ============================================================
//  Augment Fastify Request with User
// ============================================================

declare module 'fastify' {
  interface FastifyRequest {
    user?: {
      id: string;
      email: string;
      name: string | null;
      tier: string;
      role: string;
    };
  }
}

// ============================================================
//  Auth Middleware — pre-handler hook
// ============================================================

/**
 * Creates a Fastify preHandler that validates the Better Auth session
 * and attaches user info to the request.
 *
 * @param auth - Better Auth instance
 * @returns Fastify preHandler hook
 */
export const createAuthMiddleware = (auth: AuthInstance) => {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    try {
      // Construct a standard Headers object from Fastify headers
      const headers = new Headers();
      for (const [key, value] of Object.entries(request.headers)) {
        if (value) {
          headers.append(key, Array.isArray(value) ? value.join(', ') : value);
        }
      }

      // Use Better Auth's getSession API
      const session = await auth.api.getSession({ headers });

      if (!session?.user) {
        throw new AuthenticationError('No valid session found');
      }

      // Attach user to request for downstream handlers
      const raw = session.user as unknown as Record<string, unknown>;
      request.user = {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name || null,
        tier: typeof raw['tier'] === 'string' ? raw['tier'] : 'free',
        role: typeof raw['role'] === 'string' ? raw['role'] : 'user',
      };
    } catch (error: unknown) {
      if (error instanceof AuthenticationError) {
        await reply.status(401).send({
          success: false,
          error: {
            code: 'AUTHENTICATION_ERROR',
            message: error.message,
          },
        });
        return;
      }

      // Better Auth may throw its own errors
      await reply.status(401).send({
        success: false,
        error: {
          code: 'AUTHENTICATION_ERROR',
          message: 'Authentication required',
        },
      });
    }
  };
};

// ============================================================
//  Optional Auth — same as above but doesn't reject
// ============================================================

/**
 * Creates a middleware that extracts user info if available
 * but does NOT reject unauthenticated requests. Useful for
 * routes like health check that work for everyone.
 *
 * @param auth - Better Auth instance
 * @returns Fastify preHandler hook
 */
export const createOptionalAuthMiddleware = (auth: AuthInstance) => {
  return async (request: FastifyRequest): Promise<void> => {
    try {
      const headers = new Headers();
      for (const [key, value] of Object.entries(request.headers)) {
        if (value) {
          headers.append(key, Array.isArray(value) ? value.join(', ') : value);
        }
      }

      const session = await auth.api.getSession({ headers });

      if (session?.user) {
        const raw = session.user as unknown as Record<string, unknown>;
        request.user = {
          id: session.user.id,
          email: session.user.email,
          name: session.user.name || null,
          tier: typeof raw['tier'] === 'string' ? raw['tier'] : 'free',
          role: typeof raw['role'] === 'string' ? raw['role'] : 'user',
        };
      }
    } catch {
      // Silent — unauthenticated is allowed
    }
  };
};
