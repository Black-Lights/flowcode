import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

import type { FlowEdge, FlowNode } from '@flowcode/types';

// ============================================================
//  Snapshot shape
// ============================================================

interface HistoryEntry {
  nodes: FlowNode[];
  edges: FlowEdge[];
  cachedNodes: FlowNode[];
  timestamp: number;
}

// ============================================================
//  State interface
// ============================================================

interface HistoryState {
  past: HistoryEntry[];
  future: HistoryEntry[];
  maxHistory: number;
}

// ============================================================
//  Actions interface
// ============================================================

interface HistoryActions {
  /** Save current canvas state before a mutation. */
  pushSnapshot: (entry: HistoryEntry) => void;

  /** Undo: pop from past, return it so caller can apply. Pushes current to future. */
  undo: (current: HistoryEntry) => HistoryEntry | undefined;

  /** Redo: pop from future, return it so caller can apply. Pushes current to past. */
  redo: (current: HistoryEntry) => HistoryEntry | undefined;

  /** Whether undo is available. */
  canUndo: () => boolean;

  /** Whether redo is available. */
  canRedo: () => boolean;

  /** Clear all history (on project load / new). */
  clearHistory: () => void;
}

// ============================================================
//  Store
// ============================================================

export const useHistoryStore = create<HistoryState & HistoryActions>()(
  immer((set, get) => ({
    past: [],
    future: [],
    maxHistory: 50,

    pushSnapshot: (entry) => {
      set((draft) => {
        draft.past.push(entry);
        if (draft.past.length > draft.maxHistory) {
          draft.past.shift();
        }
        // New action invalidates redo stack
        draft.future = [];
      });
    },

    undo: (current) => {
      const { past } = get();
      if (past.length === 0) return undefined;

      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- checked length > 0
      const previous = past[past.length - 1]!;

      set((draft) => {
        draft.past.pop();
        draft.future.push(current);
      });

      return structuredClone(previous);
    },

    redo: (current) => {
      const { future } = get();
      if (future.length === 0) return undefined;

      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- checked length > 0
      const next = future[future.length - 1]!;

      set((draft) => {
        draft.future.pop();
        draft.past.push(current);
      });

      return structuredClone(next);
    },

    canUndo: () => get().past.length > 0,

    canRedo: () => get().future.length > 0,

    clearHistory: () => {
      set((draft) => {
        draft.past = [];
        draft.future = [];
      });
    },
  })),
);
