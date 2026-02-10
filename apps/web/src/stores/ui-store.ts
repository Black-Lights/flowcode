import { nanoid } from 'nanoid';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

// ============================================================
//  Toast Types
// ============================================================

type ToastType = 'info' | 'success' | 'warning' | 'error';

interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
  durationMs: number;
}

// ============================================================
//  State Interface
// ============================================================

interface UiState {
  toasts: ToastItem[];
  canvasLocked: boolean;
}

// ============================================================
//  Actions Interface
// ============================================================

interface UiActions {
  addToast: (toast: Omit<ToastItem, 'id'>) => void;
  removeToast: (id: string) => void;
  toggleCanvasLock: () => void;
}

// ============================================================
//  Store
// ============================================================

export const useUiStore = create<UiState & UiActions>()(
  immer((set) => ({
    // ----- initial state -----
    toasts: [],
    canvasLocked: false,

    // ----- actions -----
    addToast: (toast) => {
      set((draft) => {
        draft.toasts.push({ ...toast, id: nanoid(10) });
      });
    },

    removeToast: (id) => {
      set((draft) => {
        draft.toasts = draft.toasts.filter((t) => t.id !== id);
      });
    },

    toggleCanvasLock: () => {
      set((draft) => {
        draft.canvasLocked = !draft.canvasLocked;
      });
    },
  })),
);

// Re-export types for consumers
export type { ToastItem, ToastType };
