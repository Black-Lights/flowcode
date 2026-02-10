import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

import type { FlowEdge, FlowNode, FlowNodeData } from '@flowcode/types';
import { createNodeId } from '@flowcode/types';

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
  updateNodeData: (nodeId: string, dataPatch: Partial<FlowNodeData>) => void;
  addEdge: (edge: FlowEdge) => void;
  removeEdge: (edgeId: string) => void;
  updateEdge: (edgeId: string, patch: Partial<FlowEdge>) => void;
  selectNodes: (nodeIds: string[]) => void;
  clearSelection: () => void;
  cacheNode: (nodeId: string) => void;
  restoreNode: (nodeId: string) => void;
  clearCache: () => void;
  duplicateNode: (nodeId: string) => void;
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

    updateNodeData: (nodeId, dataPatch) => {
      set((draft) => {
        const node = draft.nodes.find((n) => n.id === nodeId);
        if (node) Object.assign(node.data, dataPatch);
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

    updateEdge: (edgeId, patch) => {
      set((draft) => {
        const edge = draft.edges.find((e) => e.id === edgeId);
        if (edge) Object.assign(edge, patch);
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

    clearCache: () => {
      set((draft) => {
        draft.cachedNodes = [];
      });
    },

    duplicateNode: (nodeId) => {
      set((draft) => {
        const source = draft.nodes.find((n) => n.id === nodeId);
        if (!source) return;

        const newNode: FlowNode = {
          id: createNodeId(),
          type: source.type,
          position: { x: source.position.x + 50, y: source.position.y + 50 },
          data: {
            moduleName: source.data.moduleName,
            label: source.data.label,
            description: source.data.description,
            category: source.data.category,
            ports: source.data.ports.map((p) => ({ ...p })),
            parameters: source.data.parameters.map((p) => ({ ...p })),
            aiGenerated: source.data.aiGenerated,
            cached: false,
          },
        };

        draft.nodes.push(newNode);
        draft.selectedNodeIds = [newNode.id];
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
