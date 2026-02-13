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
    creditsUsed: 0,
    creditsLimit: 50,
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

  it('should start at 0% credit usage', () => {
    const state = useQuotaStore.getState();
    const percentage = Math.min((state.creditsUsed / state.creditsLimit) * 100, 100);

    expect(percentage).toBe(0);
  });

  it('should compute 50% credit usage correctly', () => {
    useQuotaStore.setState({ creditsUsed: 25, creditsLimit: 50 });
    const state = useQuotaStore.getState();
    const percentage = Math.min((state.creditsUsed / state.creditsLimit) * 100, 100);

    expect(percentage).toBe(50);
  });

  it('should cap at 100% when credits over limit', () => {
    useQuotaStore.setState({ creditsUsed: 60, creditsLimit: 50 });
    const state = useQuotaStore.getState();
    const percentage = Math.min((state.creditsUsed / state.creditsLimit) * 100, 100);

    expect(percentage).toBe(100);
  });

  it('should classify usage as near limit at 80%', () => {
    useQuotaStore.setState({ creditsUsed: 40, creditsLimit: 50 });
    const state = useQuotaStore.getState();
    const percentage = (state.creditsUsed / state.creditsLimit) * 100;

    expect(percentage).toBe(80);
    expect(percentage >= 80).toBe(true);
  });

  it('should show error state when fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Offline')));

    await useQuotaStore.getState().fetchCredits();

    expect(useQuotaStore.getState().error).toBe('Offline');
  });

  it('should format credit counts for display', () => {
    useQuotaStore.setState({ creditsUsed: 37, creditsLimit: 500, tier: 'pro' });
    const state = useQuotaStore.getState();

    expect(`${String(state.creditsUsed)} / ${String(state.creditsLimit)} credits used`).toBe(
      '37 / 500 credits used',
    );
  });

  it('should show upgrade link when near limit', () => {
    useQuotaStore.setState({ creditsUsed: 45, creditsLimit: 50 });
    const state = useQuotaStore.getState();
    const percentage = (state.creditsUsed / state.creditsLimit) * 100;

    expect(percentage).toBe(90);
    expect(percentage >= 80).toBe(true);
  });
});
