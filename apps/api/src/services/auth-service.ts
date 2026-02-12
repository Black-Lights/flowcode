// apps/api/src/services/auth-service.ts
// Better Auth server instance — configured once, used everywhere

import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { nanoid } from 'nanoid';

import type { PrismaClient } from '../generated/prisma/client';

// ============================================================
//  Auth Instance Factory
// ============================================================

/**
 * Creates the Better Auth server instance.
 *
 * @param prisma - Prisma client instance
 * @returns Configured Better Auth instance
 */
export const createAuthInstance = (prisma: PrismaClient) => {
  const trustedOrigins = (process.env['FLOWCODE_TRUSTED_ORIGINS'] ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim());

  return betterAuth({
    database: prismaAdapter(prisma, { provider: 'postgresql' }),

    // Custom ID generation — nanoid(10) per ADR-008
    advanced: {
      database: {
        generateId: () => nanoid(10),
      },
    },

    // Session config
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // Refresh every 1 day
      cookieCache: {
        enabled: true,
        maxAge: 5 * 60, // 5 minute cookie cache
      },
    },

    // OAuth providers
    socialProviders: {
      github: {
        clientId: process.env['FLOWCODE_GITHUB_CLIENT_ID'] ?? '',
        clientSecret: process.env['FLOWCODE_GITHUB_CLIENT_SECRET'] ?? '',
        mapProfileToUser: (profile) => ({
          name: profile.name ?? profile.login,
          image: profile.avatar_url,
        }),
      },
      google: {
        clientId: process.env['FLOWCODE_GOOGLE_CLIENT_ID'] ?? '',
        clientSecret: process.env['FLOWCODE_GOOGLE_CLIENT_SECRET'] ?? '',
        mapProfileToUser: (profile) => ({
          name: profile.name ?? profile.given_name,
          image: profile.picture,
        }),
      },
    },

    // Custom user fields
    user: {
      additionalFields: {
        tier: {
          type: 'string',
          required: false,
          defaultValue: 'free',
          input: false, // Cannot be set by user during signup
        },
        role: {
          type: 'string',
          required: false,
          defaultValue: 'user',
          input: false,
        },
      },
    },

    // Base URL for auth endpoints
    baseURL: process.env['FLOWCODE_BETTER_AUTH_URL'] ?? 'http://localhost:3001',
    basePath: '/api/auth',
    secret: process.env['FLOWCODE_BETTER_AUTH_SECRET'],
    trustedOrigins,
  });
};

export type AuthInstance = ReturnType<typeof createAuthInstance>;
