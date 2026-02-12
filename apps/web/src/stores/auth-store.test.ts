// apps/web/src/stores/auth-store.test.ts

import { afterEach, describe, expect, it } from 'vitest';

import type { FlowCodeUser } from '@flowcode/types';

import { useAuthStore } from './auth-store';

// ============================================================
//  Helpers
// ============================================================

const createTestUser = (overrides: Partial<FlowCodeUser> = {}): FlowCodeUser => ({
  id: 'user_0001',
  email: 'test@example.com',
  name: 'Test User',
  avatarUrl: 'https://example.com/avatar.png',
  tier: 'free',
  role: 'user',
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
  ...overrides,
});

// ============================================================
//  Tests
// ============================================================

describe('useAuthStore', () => {
  afterEach(() => {
    // Reset store between tests
    useAuthStore.getState().logout();
  });

  it('should start with null user and loading true', () => {
    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.isAuthenticated).toBe(false);
    expect(state.isLoading).toBe(true);
  });

  it('should set user and mark authenticated', () => {
    const user = createTestUser();
    useAuthStore.getState().setUser(user);

    const state = useAuthStore.getState();
    expect(state.user).toEqual(user);
    expect(state.isAuthenticated).toBe(true);
    expect(state.isLoading).toBe(false);
  });

  it('should clear user when setUser is called with null', () => {
    useAuthStore.getState().setUser(createTestUser());
    useAuthStore.getState().setUser(null);

    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.isAuthenticated).toBe(false);
  });

  it('should toggle loading state', () => {
    useAuthStore.getState().setLoading(true);
    expect(useAuthStore.getState().isLoading).toBe(true);

    useAuthStore.getState().setLoading(false);
    expect(useAuthStore.getState().isLoading).toBe(false);
  });

  it('should clear everything on logout', () => {
    useAuthStore.getState().setUser(createTestUser());
    useAuthStore.getState().logout();

    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.isAuthenticated).toBe(false);
    expect(state.isLoading).toBe(false);
  });

  it('should preserve user fields correctly', () => {
    const user = createTestUser({
      tier: 'pro',
      role: 'admin',
      name: 'Pro Admin',
    });
    useAuthStore.getState().setUser(user);

    const stored = useAuthStore.getState().user;
    expect(stored?.tier).toBe('pro');
    expect(stored?.role).toBe('admin');
    expect(stored?.name).toBe('Pro Admin');
  });

  it('should handle user with null name and avatarUrl', () => {
    const user = createTestUser({ name: null, avatarUrl: null });
    useAuthStore.getState().setUser(user);

    const stored = useAuthStore.getState().user;
    expect(stored?.name).toBeNull();
    expect(stored?.avatarUrl).toBeNull();
  });

  it('should set isLoading to false when setUser is called', () => {
    useAuthStore.getState().setLoading(true);
    useAuthStore.getState().setUser(createTestUser());
    expect(useAuthStore.getState().isLoading).toBe(false);
  });
});
