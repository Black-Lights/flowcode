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
