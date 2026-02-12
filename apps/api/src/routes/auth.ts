// apps/api/src/routes/auth.ts
// Better Auth catch-all handler — delegates all auth requests to Better Auth

import type { FastifyInstance } from 'fastify';

import type { AuthInstance } from '../services/auth-service';

/**
 * Registers Better Auth handler under /api/auth/*.
 * This single route handles ALL auth operations (login, signup, OAuth, session).
 */
export const registerAuthRoutes = (app: FastifyInstance, auth: AuthInstance): void => {
  app.route({
    method: ['GET', 'POST'],
    url: '/api/auth/*',
    async handler(request, reply) {
      try {
        // Construct request URL for Better Auth
        const url = new URL(request.url, `http://${String(request.headers.host)}`);

        // Convert Fastify headers to standard Headers
        const headers = new Headers();
        for (const [key, value] of Object.entries(request.headers)) {
          if (value) {
            headers.append(key, Array.isArray(value) ? value.join(', ') : String(value));
          }
        }

        // Create Fetch API-compatible request
        const req = new Request(url.toString(), {
          method: request.method,
          headers,
          ...(request.body ? { body: JSON.stringify(request.body) } : {}),
        });

        // Process through Better Auth
        const response = await auth.handler(req);

        // Forward response to Fastify
        await reply.status(response.status);
        response.headers.forEach((value, key) => {
          void reply.header(key, value);
        });
        await reply.send(response.body ? await response.text() : null);
      } catch (error: unknown) {
        request.log.error(error, 'Auth handler error');
        await reply.status(500).send({
          success: false,
          error: {
            code: 'AUTH_FAILURE',
            message: 'Internal authentication error',
          },
        });
      }
    },
  });
};
