import { nanoid } from 'nanoid';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

import { useCanvasStore } from './canvas-store';

// ============================================================
//  localStorage key
// ============================================================

const STORAGE_KEY_PREFIX = 'flowcode_project_';

// ============================================================
//  State interface
// ============================================================

interface ProjectState {
  projectId: string;
  projectName: string;
  lastSavedAt: string | undefined;
  isDirty: boolean;
  autoSaveEnabled: boolean;
}

// ============================================================
//  Actions interface
// ============================================================

interface ProjectActions {
  setProjectName: (name: string) => void;
  markDirty: () => void;
  markSaved: () => void;
  toggleAutoSave: () => void;
  saveToLocal: () => void;
  loadFromLocal: () => boolean;
}

// ============================================================
//  Store
// ============================================================

export const useProjectStore = create<ProjectState & ProjectActions>()(
  immer((set, get) => ({
    projectId: nanoid(10),
    projectName: 'Untitled Pipeline',
    lastSavedAt: undefined,
    isDirty: false,
    autoSaveEnabled: true,

    setProjectName: (name) => {
      set((draft) => {
        draft.projectName = name;
        draft.isDirty = true;
      });
    },

    markDirty: () => {
      set((draft) => {
        draft.isDirty = true;
      });
    },

    markSaved: () => {
      set((draft) => {
        draft.isDirty = false;
        draft.lastSavedAt = new Date().toISOString();
      });
    },

    toggleAutoSave: () => {
      set((draft) => {
        draft.autoSaveEnabled = !draft.autoSaveEnabled;
      });
    },

    saveToLocal: () => {
      const { projectId, projectName } = get();
      const { nodes, edges, cachedNodes } = useCanvasStore.getState();

      const payload = {
        projectId,
        projectName,
        nodes,
        edges,
        cachedNodes,
        savedAt: new Date().toISOString(),
      };

      try {
        localStorage.setItem(`${STORAGE_KEY_PREFIX}${projectId}`, JSON.stringify(payload));
        set((draft) => {
          draft.isDirty = false;
          draft.lastSavedAt = payload.savedAt;
        });
      } catch {
        // localStorage quota exceeded — silently fail for now
      }
    },

    loadFromLocal: () => {
      const { projectId } = get();
      const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${projectId}`);
      if (!raw) return false;

      try {
        const parsed = JSON.parse(raw) as {
          projectName: string;
          nodes: ReturnType<typeof useCanvasStore.getState>['nodes'];
          edges: ReturnType<typeof useCanvasStore.getState>['edges'];
          cachedNodes: ReturnType<typeof useCanvasStore.getState>['cachedNodes'];
          savedAt: string;
        };

        useCanvasStore.setState({
          nodes: parsed.nodes,
          edges: parsed.edges,
          cachedNodes: parsed.cachedNodes,
        });

        set((draft) => {
          draft.projectName = parsed.projectName;
          draft.lastSavedAt = parsed.savedAt;
          draft.isDirty = false;
        });

        return true;
      } catch {
        return false;
      }
    },
  })),
);
