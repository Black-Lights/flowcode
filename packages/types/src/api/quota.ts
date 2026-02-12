import { z } from 'zod';

// ============================================================
//  Quota Const Objects
// ============================================================

export const QUOTA_TIER = {
  FREE: 'free',
  PRO: 'pro',
  TEAM: 'team',
  SELF_HOSTED: 'self-hosted',
} as const;

export type QuotaTier = (typeof QUOTA_TIER)[keyof typeof QUOTA_TIER];

// ============================================================
//  Credit Categories (Phase 2A — Week 17)
// ============================================================

export const CREDIT_CATEGORY = {
  LIGHT: 'light', // 1 credit: block generation, validation, simple suggestions
  STANDARD: 'standard', // 3 credits: NL pipeline, code generation, health analysis
  HEAVY: 'heavy', // 10 credits: full multi-step agent operations
} as const;

export type CreditCategory = (typeof CREDIT_CATEGORY)[keyof typeof CREDIT_CATEGORY];

export const CREDIT_WEIGHTS: Readonly<Record<CreditCategory, number>> = {
  light: 1,
  standard: 3,
  heavy: 10,
} as const;

// ============================================================
//  Monthly Credit Limits Per Tier
// ============================================================

export const MONTHLY_CREDIT_LIMITS: Readonly<Record<string, number>> = {
  free: 50,
  pro: 500,
  team: 500, // per user
  'self-hosted': Infinity,
} as const;

// ============================================================
//  Quota Interfaces
// ============================================================

export interface QuotaUsage {
  userId: string;
  tokensUsed: number;
  tokensLimit: number;
  periodStart: string;
  periodEnd: string;
  tier: QuotaTier;
}

export interface CreditUsage {
  userId: string;
  creditsUsed: number;
  creditsLimit: number;
  periodStart: string;
  periodEnd: string;
  tier: QuotaTier;
}

// ============================================================
//  Zod Schemas
// ============================================================

export const QuotaUsageSchema = z.object({
  userId: z.string(),
  tokensUsed: z.number().int().nonnegative(),
  tokensLimit: z.number().int().positive(),
  periodStart: z.string().datetime(),
  periodEnd: z.string().datetime(),
  tier: z.enum(['free', 'pro', 'team', 'self-hosted']),
});

export const CreditUsageSchema = z.object({
  userId: z.string(),
  creditsUsed: z.number().int().nonnegative(),
  creditsLimit: z.number().int().nonnegative(),
  periodStart: z.string().datetime(),
  periodEnd: z.string().datetime(),
  tier: z.enum(['free', 'pro', 'team', 'self-hosted']),
});

export const CreditCategorySchema = z.enum(['light', 'standard', 'heavy']);
