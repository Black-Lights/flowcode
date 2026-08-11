// apps/web/src/stores/quota-store.ts

import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

import type { QuotaTier } from '@flowcode/types';

// ============================================================
//  State
// ============================================================

interface QuotaState {
  /** Legacy token-based usage. */
  tokensUsed: number;
  tokensLimit: number;
  /** Credit-based usage (Week 17). */
  creditsUsed: number;
  creditsLimit: number;
  tier: QuotaTier;
  periodEnd: string;
  loading: boolean;
  error: string | null;
}

// ============================================================
//  Actions
// ============================================================

interface QuotaActions {
  fetchQuota: () => Promise<void>;
  fetchCredits: () => Promise<void>;
  recordUsage: (tokens: number) => void;
  recordCreditUsage: (credits: number) => void;
  setError: (error: string | null) => void;
}

// ============================================================
//  Store
// ============================================================

export const useQuotaStore = create<QuotaState & QuotaActions>()(
  immer((set) => ({
    tokensUsed: 0,
    tokensLimit: 5_000, // Free tier default
    creditsUsed: 0,
    creditsLimit: 50, // Free tier default
    tier: 'free' as QuotaTier,
    periodEnd: '',
    loading: false,
    error: null,

    fetchQuota: async () => {
      set((state) => {
        state.loading = true;
        state.error = null;
      });
      try {
        const response = await fetch('/api/v1/quota');
        if (!response.ok) throw new Error('Failed to fetch quota');
        const json: unknown = await response.json();
        const body = json as {
          data: {
            tokensUsed: number;
            tokensLimit: number;
            creditsUsed?: number;
            creditsLimit?: number;
            tier: QuotaTier;
            periodEnd: string;
          };
        };
        set((state) => {
          state.tokensUsed = body.data.tokensUsed;
          state.tokensLimit = body.data.tokensLimit;
          if (body.data.creditsUsed !== undefined) {
            state.creditsUsed = body.data.creditsUsed;
          }
          if (body.data.creditsLimit !== undefined) {
            state.creditsLimit = body.data.creditsLimit;
          }
          state.tier = body.data.tier;
          state.periodEnd = body.data.periodEnd;
          state.loading = false;
        });
      } catch (err: unknown) {
        set((state) => {
          state.error = err instanceof Error ? err.message : 'Unknown error';
          state.loading = false;
        });
      }
    },

    fetchCredits: async () => {
      set((state) => {
        state.loading = true;
        state.error = null;
      });
      try {
        const response = await fetch('/api/v1/quota');
        if (!response.ok) throw new Error('Failed to fetch credits');
        const json: unknown = await response.json();
        // Fields are optional here on purpose: this comes off the wire, so the
        // `??` fallbacks below are real defence rather than dead code.
        const body = json as {
          data: { creditsUsed?: number; creditsLimit?: number; tier: QuotaTier };
        };
        set((state) => {
          state.creditsUsed = body.data.creditsUsed ?? 0;
          state.creditsLimit = body.data.creditsLimit ?? 50;
          state.tier = body.data.tier;
          state.loading = false;
        });
      } catch (err: unknown) {
        set((state) => {
          state.error = err instanceof Error ? err.message : 'Unknown error';
          state.loading = false;
        });
      }
    },

    recordUsage: (tokens: number) => {
      set((state) => {
        state.tokensUsed += tokens;
      });
    },

    recordCreditUsage: (credits: number) => {
      set((state) => {
        state.creditsUsed += credits;
      });
    },

    setError: (error: string | null) => {
      set((state) => {
        state.error = error;
      });
    },
  })),
);
