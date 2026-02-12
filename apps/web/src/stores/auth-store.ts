// apps/web/src/stores/auth-store.ts
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

import type { FlowCodeUser } from '@flowcode/types';

import { useProjectStore } from './project-store';

// ============================================================
//  State Interface
// ============================================================

interface AuthStoreState {
  readonly user: FlowCodeUser | null;
  readonly isAuthenticated: boolean;
  readonly isLoading: boolean;
}

interface AuthStoreActions {
  readonly setUser: (user: FlowCodeUser | null) => void;
  readonly setLoading: (loading: boolean) => void;
  readonly logout: () => void;
}

type AuthStore = AuthStoreState & AuthStoreActions;

// ============================================================
//  Store
// ============================================================

export const useAuthStore = create<AuthStore>()(
  immer((set) => ({
    // State
    user: null,
    isAuthenticated: false,
    isLoading: true,

    // Actions
    setUser: (user) => {
      set((state) => {
        state.user = user;
        state.isAuthenticated = user !== null;
        state.isLoading = false;
      });
    },

    setLoading: (loading) => {
      set((state) => {
        state.isLoading = loading;
      });
    },

    logout: () => {
      // Clear user-scoped project state before clearing auth
      useProjectStore.getState().clearSession();

      set((state) => {
        state.user = null;
        state.isAuthenticated = false;
        state.isLoading = false;
      });
    },
  })),
);
