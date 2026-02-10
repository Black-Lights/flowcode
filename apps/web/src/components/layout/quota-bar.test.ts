// apps/web/src/components/layout/quota-bar.test.ts
//
// Smoke tests for QuotaBar — tests the store-driven behavior.

import { afterEach, describe, expect, it, vi } from 'vitest';

import { useQuotaStore } from '../../stores/quota-store';

// ============================================================
//  Helpers
// ============================================================

const resetStore = () => {
  useQuotaStore.setState({
    tokensUsed: 0,
    tokensLimit: 5_000,
    tier: 'free',
    periodEnd: '',
    loading: false,
    error: null,
  });
};

// ============================================================
//  Tests
// ============================================================

describe('QuotaBar (store integration)', () => {
  afterEach(() => {
    resetStore();
    vi.restoreAllMocks();
  });

  it('should start at 0% usage', () => {
    const state = useQuotaStore.getState();
    const percentage = Math.min((state.tokensUsed / state.tokensLimit) * 100, 100);

    expect(percentage).toBe(0);
  });

  it('should compute 50% usage correctly', () => {
    useQuotaStore.setState({ tokensUsed: 2_500, tokensLimit: 5_000 });
    const state = useQuotaStore.getState();
    const percentage = Math.min((state.tokensUsed / state.tokensLimit) * 100, 100);

    expect(percentage).toBe(50);
  });

  it('should cap at 100% when over limit', () => {
    useQuotaStore.setState({ tokensUsed: 6_000, tokensLimit: 5_000 });
    const state = useQuotaStore.getState();
    const percentage = Math.min((state.tokensUsed / state.tokensLimit) * 100, 100);

    expect(percentage).toBe(100);
  });

  it('should classify usage as near limit at 80%', () => {
    useQuotaStore.setState({ tokensUsed: 4_000, tokensLimit: 5_000 });
    const state = useQuotaStore.getState();
    const percentage = (state.tokensUsed / state.tokensLimit) * 100;

    expect(percentage).toBe(80);
    expect(percentage >= 80).toBe(true);
  });

  it('should show error state when fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Offline')));

    await useQuotaStore.getState().fetchQuota();

    expect(useQuotaStore.getState().error).toBe('Offline');
  });

  it('should format token counts for display', () => {
    useQuotaStore.setState({ tokensUsed: 1_234, tokensLimit: 50_000 });
    const state = useQuotaStore.getState();

    expect(state.tokensUsed.toLocaleString()).toBe('1,234');
    expect(state.tokensLimit.toLocaleString()).toBe('50,000');
  });
});
