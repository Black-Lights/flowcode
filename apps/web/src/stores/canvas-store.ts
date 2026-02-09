import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

import type { FlowEdge, FlowNode } from '@flowcode/types';

// ============================================================
//  State Interface
// ============================================================

interface CanvasState {
  nodes: FlowNode[];
  edges: FlowEdge[];
  selectedNodeIds: string[];
  cachedNodes: FlowNode[];
}

// ============================================================
//  Actions Interface
// ============================================================

interface CanvasActions {
  addNode: (node: FlowNode) => void;
  removeNode: (nodeId: string) => void;
  updateNode: (nodeId: string, patch: Partial<FlowNode>) => void;
  addEdge: (edge: FlowEdge) => void;
  removeEdge: (edgeId: string) => void;
  selectNodes: (nodeIds: string[]) => void;
  clearSelection: () => void;
  cacheNode: (nodeId: string) => void;
  restoreNode: (nodeId: string) => void;
  resetGraph: () => void;
}

// ============================================================
//  Store
// ============================================================

export const useCanvasStore = create<CanvasState & CanvasActions>()(
  immer((set) => ({
    // ----- initial state -----
    nodes: [],
    edges: [],
    selectedNodeIds: [] as string[],
    cachedNodes: [],

    // ----- actions -----
    addNode: (node) => {
      set((draft) => {
        draft.nodes.push(node);
      });
    },

    removeNode: (nodeId) => {
      set((draft) => {
        draft.nodes = draft.nodes.filter((n) => n.id !== nodeId);
        // Also remove edges connected to this node
        draft.edges = draft.edges.filter((e) => e.source !== nodeId && e.target !== nodeId);
        draft.selectedNodeIds = draft.selectedNodeIds.filter((id) => id !== nodeId);
      });
    },

    updateNode: (nodeId, patch) => {
      set((draft) => {
        const node = draft.nodes.find((n) => n.id === nodeId);
        if (node) Object.assign(node, patch);
      });
    },

    addEdge: (edge) => {
      set((draft) => {
        draft.edges.push(edge);
      });
    },

    removeEdge: (edgeId) => {
      set((draft) => {
        draft.edges = draft.edges.filter((e) => e.id !== edgeId);
      });
    },

    selectNodes: (nodeIds) => {
      set((draft) => {
        draft.selectedNodeIds = [...nodeIds];
      });
    },

    clearSelection: () => {
      set((draft) => {
        draft.selectedNodeIds = [];
      });
    },

    cacheNode: (nodeId) => {
      set((draft) => {
        const idx = draft.nodes.findIndex((n) => n.id === nodeId);
        if (idx === -1) return;
        const node = draft.nodes[idx];
        if (!node) return;
        // Mark as cached and move to cache tray
        node.data.cached = true;
        draft.cachedNodes.push(node);
        draft.nodes.splice(idx, 1);
        // Remove connected edges
        draft.edges = draft.edges.filter((e) => e.source !== nodeId && e.target !== nodeId);
        draft.selectedNodeIds = draft.selectedNodeIds.filter((id) => id !== nodeId);
      });
    },

    restoreNode: (nodeId) => {
      set((draft) => {
        const idx = draft.cachedNodes.findIndex((n) => n.id === nodeId);
        if (idx === -1) return;
        const node = draft.cachedNodes[idx];
        if (!node) return;
        node.data.cached = false;
        draft.nodes.push(node);
        draft.cachedNodes.splice(idx, 1);
      });
    },

    resetGraph: () => {
      set((draft) => {
        draft.nodes = [];
        draft.edges = [];
        draft.selectedNodeIds = [];
        draft.cachedNodes = [];
      });
    },
  })),
);
