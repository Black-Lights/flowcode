import { enableMapSet } from 'immer';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

import type { AnyArtifact, ArtifactType } from '@flowcode/types';

// Enable Immer's MapSet plugin for Map/Set support
enableMapSet();

// ============================================================
//  State
// ============================================================

interface ArtifactState {
  artifacts: Map<string, AnyArtifact>;
  selectedArtifactId: string | null;
}

// ============================================================
//  Actions
// ============================================================

interface ArtifactActions {
  createArtifact: (artifact: AnyArtifact) => void;
  removeArtifact: (id: string) => void;
  clearArtifacts: () => void;
  selectArtifact: (id: string | null) => void;
  getArtifactsForNode: (nodeId: string) => AnyArtifact[];
  getArtifactsForEdge: (edgeId: string) => AnyArtifact[];
  getArtifactsByType: (type: ArtifactType) => AnyArtifact[];
}

// ============================================================
//  Store
// ============================================================

export const useArtifactStore = create<ArtifactState & ArtifactActions>()(
  immer((set, get) => ({
    artifacts: new Map(),
    selectedArtifactId: null,

    createArtifact: (artifact) => {
      set((state) => {
        state.artifacts.set(artifact.id, artifact);
      });
    },

    removeArtifact: (id) => {
      set((state) => {
        state.artifacts.delete(id);
        if (state.selectedArtifactId === id) {
          state.selectedArtifactId = null;
        }
      });
    },

    clearArtifacts: () => {
      set((state) => {
        state.artifacts.clear();
        state.selectedArtifactId = null;
      });
    },

    selectArtifact: (id) => {
      set((state) => {
        state.selectedArtifactId = id;
      });
    },

    getArtifactsForNode: (nodeId) => {
      const { artifacts } = get();
      return Array.from(artifacts.values()).filter((a) => a.relatedNodeIds.includes(nodeId));
    },

    getArtifactsForEdge: (edgeId) => {
      const { artifacts } = get();
      return Array.from(artifacts.values()).filter((a) => a.relatedEdgeIds.includes(edgeId));
    },

    getArtifactsByType: (type) => {
      const { artifacts } = get();
      return Array.from(artifacts.values()).filter((a) => a.type === type);
    },
  })),
);
