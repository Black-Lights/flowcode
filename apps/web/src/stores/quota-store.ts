// apps/web/src/stores/quota-store.ts

import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

import type { QuotaTier } from '@flowcode/types';

// ============================================================
//  State
// ============================================================

interface QuotaState {
  tokensUsed: number;
  tokensLimit: number;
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
  recordUsage: (tokens: number) => void;
  setError: (error: string | null) => void;
}

// ============================================================
//  Store
// ============================================================

export const useQuotaStore = create<QuotaState & QuotaActions>()(
  immer((set) => ({
    tokensUsed: 0,
    tokensLimit: 5_000, // Free tier default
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
          data: { tokensUsed: number; tokensLimit: number; tier: QuotaTier; periodEnd: string };
        };
        set((state) => {
          state.tokensUsed = body.data.tokensUsed;
          state.tokensLimit = body.data.tokensLimit;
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

    recordUsage: (tokens: number) => {
      set((state) => {
        state.tokensUsed += tokens;
      });
    },

    setError: (error: string | null) => {
      set((state) => {
        state.error = error;
      });
    },
  })),
);
