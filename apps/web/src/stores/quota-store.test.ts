// apps/web/src/stores/quota-store.test.ts

import { afterEach, describe, expect, it, vi } from 'vitest';

import { useQuotaStore } from './quota-store';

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

describe('useQuotaStore', () => {
  afterEach(() => {
    resetStore();
    vi.restoreAllMocks();
  });

  it('should have correct initial state', () => {
    const state = useQuotaStore.getState();

    expect(state.tokensUsed).toBe(0);
    expect(state.tokensLimit).toBe(5_000);
    expect(state.tier).toBe('free');
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
  });

  it('should record usage optimistically', () => {
    useQuotaStore.getState().recordUsage(250);

    expect(useQuotaStore.getState().tokensUsed).toBe(250);
  });

  it('should accumulate multiple usage recordings', () => {
    useQuotaStore.getState().recordUsage(100);
    useQuotaStore.getState().recordUsage(200);

    expect(useQuotaStore.getState().tokensUsed).toBe(300);
  });

  it('should set error state', () => {
    useQuotaStore.getState().setError('Network failure');

    expect(useQuotaStore.getState().error).toBe('Network failure');
  });

  it('should clear error state', () => {
    useQuotaStore.getState().setError('Some error');
    useQuotaStore.getState().setError(null);

    expect(useQuotaStore.getState().error).toBeNull();
  });

  it('should set loading during fetchQuota', () => {
    // Mock fetch to hang
    const fetchMock = vi.fn().mockReturnValue(new Promise(() => {}));
    vi.stubGlobal('fetch', fetchMock);

    // Fire and don't await — we only want to check intermediate state
    void useQuotaStore.getState().fetchQuota();

    // loading should be true while request is pending
    expect(useQuotaStore.getState().loading).toBe(true);
    expect(useQuotaStore.getState().error).toBeNull();
  });

  it('should update state on successful fetchQuota', async () => {
    const mockData = {
      tokensUsed: 1_500,
      tokensLimit: 50_000,
      tier: 'pro',
      periodEnd: '2026-02-11T00:00:00.000Z',
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: mockData }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await useQuotaStore.getState().fetchQuota();

    const state = useQuotaStore.getState();
    expect(state.tokensUsed).toBe(1_500);
    expect(state.tokensLimit).toBe(50_000);
    expect(state.tier).toBe('pro');
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
  });

  it('should set error on failed fetchQuota', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({}),
    });
    vi.stubGlobal('fetch', fetchMock);

    await useQuotaStore.getState().fetchQuota();

    const state = useQuotaStore.getState();
    expect(state.loading).toBe(false);
    expect(state.error).toBe('Failed to fetch quota');
  });

  it('should set error on network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    await useQuotaStore.getState().fetchQuota();

    expect(useQuotaStore.getState().error).toBe('Network error');
    expect(useQuotaStore.getState().loading).toBe(false);
  });
});
