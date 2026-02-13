// packages/types/src/api/auth.ts
import { z } from 'zod';

// ============================================================
//  Auth Const Objects
// ============================================================

export const AUTH_PROVIDER = {
  GITHUB: 'github',
  GOOGLE: 'google',
  EMAIL: 'email',
} as const;

export type AuthProvider = (typeof AUTH_PROVIDER)[keyof typeof AUTH_PROVIDER];

export const USER_ROLE = {
  USER: 'user',
  ADMIN: 'admin',
} as const;

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

// ============================================================
//  User Interface
// ============================================================

export interface FlowCodeUser {
  readonly id: string;
  readonly email: string;
  readonly name: string | null;
  readonly avatarUrl: string | null;
  readonly tier: string; // QuotaTier — free | pro | team | self-hosted
  readonly role: string; // UserRole — user | admin
  readonly createdAt: string;
  readonly updatedAt: string;
}

export const FlowCodeUserSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  name: z.string().nullable(),
  avatarUrl: z.string().url().nullable(),
  tier: z.enum(['free', 'pro', 'team', 'self-hosted']),
  role: z.enum(['user', 'admin']),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

// ============================================================
//  Session Interface
// ============================================================

export interface AuthSession {
  readonly user: FlowCodeUser;
  readonly sessionId: string;
  readonly expiresAt: string;
}

export const AuthSessionSchema = z.object({
  user: FlowCodeUserSchema,
  sessionId: z.string().min(1),
  expiresAt: z.string().datetime(),
});

// ============================================================
//  Client Auth State (for frontend store)
// ============================================================

export interface AuthState {
  readonly user: FlowCodeUser | null;
  readonly isAuthenticated: boolean;
  readonly isLoading: boolean;
}

export const AuthStateSchema = z.object({
  user: FlowCodeUserSchema.nullable(),
  isAuthenticated: z.boolean(),
  isLoading: z.boolean(),
});

// ============================================================
//  API Key Types (for BYOK)
// ============================================================

export const API_KEY_PROVIDER = {
  CLAUDE: 'claude',
  OPENAI: 'openai',
  GEMINI: 'gemini',
} as const;

export type ApiKeyProvider = (typeof API_KEY_PROVIDER)[keyof typeof API_KEY_PROVIDER];

export interface UserApiKeyDisplay {
  readonly id: string;
  readonly provider: ApiKeyProvider;
  readonly keyHint: string; // last 4 chars: "...xK7q"
  readonly createdAt: string;
}

export const UserApiKeyDisplaySchema = z.object({
  id: z.string().min(1),
  provider: z.enum(['claude', 'openai', 'gemini']),
  keyHint: z.string().min(1),
  createdAt: z.string().datetime(),
});

export interface CreateApiKeyRequest {
  readonly provider: ApiKeyProvider;
  readonly apiKey: string;
}

export const CreateApiKeyRequestSchema = z.object({
  provider: z.enum(['claude', 'openai', 'gemini']),
  apiKey: z.string().min(10, 'API key must be at least 10 characters'),
});
