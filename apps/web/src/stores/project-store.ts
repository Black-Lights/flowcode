import { nanoid } from 'nanoid';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

import type { AnyArtifact } from '@flowcode/types';

import { useArtifactStore } from './artifact-store';
import { useCanvasStore } from './canvas-store';
import { useExecutionStore } from './execution-store';

// ============================================================
//  localStorage keys — ALL scoped by userId for user isolation
// ============================================================

const storagePrefix = (userId: string): string => `flowcode_${userId}_`;
const projectDataKey = (userId: string, projectId: string): string =>
  `${storagePrefix(userId)}project_${projectId}`;
const lastProjectIdKey = (userId: string): string => `${storagePrefix(userId)}last_project_id`;
const projectListStorageKey = (userId: string): string => `${storagePrefix(userId)}project_list`;

// ============================================================
//  Types
// ============================================================

interface ProjectMeta {
  readonly id: string;
  readonly name: string;
  readonly savedAt: string;
}

// ============================================================
//  State interface
// ============================================================

interface ProjectState {
  /** Current authenticated user ID. Set after login, cleared on logout. */
  userId: string | null;
  projectId: string;
  projectName: string;
  lastSavedAt: string | undefined;
  isDirty: boolean;
  autoSaveEnabled: boolean;
  /** Saved projects for the current user. */
  projectList: readonly ProjectMeta[];
}

// ============================================================
//  Actions interface
// ============================================================

interface ProjectActions {
  /** Set the authenticated user and load their last project. */
  setUserId: (userId: string) => void;
  /** Clear all in-memory state on logout. Does NOT erase localStorage. */
  clearSession: () => void;

  setProjectName: (name: string) => void;
  markDirty: () => void;
  markSaved: () => void;
  toggleAutoSave: () => void;

  /** Create a brand-new blank project (New button). */
  createNewProject: () => void;
  /** Save current project to localStorage (Ctrl+S / Save button). */
  saveProject: () => void;
  /** Save a copy of the current project with a new name (Save As). */
  saveAsProject: (newName: string) => void;
  /** Load a specific saved project by its ID (Open). */
  loadProject: (projectId: string) => boolean;
  /** Delete a saved project from localStorage. */
  deleteProject: (projectId: string) => void;
  /** Load the last-opened project for the current user. */
  loadLastProject: () => boolean;
  /** Re-read the project list from localStorage. */
  refreshProjectList: () => void;

  // ── Backward-compat aliases (used by auto-save hook) ────
  /** @deprecated Use saveProject. */
  saveToLocal: () => void;
  /** @deprecated Use loadLastProject. */
  loadFromLocal: () => boolean;
}

// ============================================================
//  Store
// ============================================================

export const useProjectStore = create<ProjectState & ProjectActions>()(
  immer((set, get) => ({
    // ── Initial state ─────────────────────────────────────
    userId: null,
    projectId: nanoid(10),
    projectName: 'Untitled Pipeline',
    lastSavedAt: undefined,
    isDirty: false,
    autoSaveEnabled: true,
    projectList: [],

    // ── Auth lifecycle ────────────────────────────────────

    setUserId: (userId) => {
      set((draft) => {
        draft.userId = userId;
      });
      // Load the user's project list + their last project
      get().refreshProjectList();
      get().loadLastProject();
    },

    clearSession: () => {
      // Reset canvas, execution, and artifacts to blank
      useCanvasStore.getState().resetGraph();
      useExecutionStore.getState().clearOutput();
      useArtifactStore.getState().clearArtifacts();

      set((draft) => {
        draft.userId = null;
        draft.projectId = nanoid(10);
        draft.projectName = 'Untitled Pipeline';
        draft.lastSavedAt = undefined;
        draft.isDirty = false;
        draft.projectList = [];
      });
    },

    // ── Project metadata ──────────────────────────────────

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

    // ── Project lifecycle ─────────────────────────────────

    createNewProject: () => {
      // Reset canvas to blank
      useCanvasStore.getState().resetGraph();
      // Clear execution output and artifacts for fresh project
      useExecutionStore.getState().clearOutput();
      useArtifactStore.getState().clearArtifacts();

      set((draft) => {
        draft.projectId = nanoid(10);
        draft.projectName = 'Untitled Pipeline';
        draft.lastSavedAt = undefined;
        draft.isDirty = false;
      });
    },

    saveProject: () => {
      const { userId, projectId, projectName } = get();
      if (!userId) return;

      const { nodes, edges, cachedNodes } = useCanvasStore.getState();
      const { output, error: execError, durationMs, blockStatuses } = useExecutionStore.getState();
      const artifactMap = useArtifactStore.getState().artifacts;
      const savedAt = new Date().toISOString();

      const payload = {
        projectId,
        projectName,
        nodes,
        edges,
        cachedNodes,
        savedAt,
        execution: {
          output: [...output],
          error: execError,
          durationMs,
          blockStatuses: { ...blockStatuses },
        },
        artifacts: Array.from(artifactMap.values()),
      };

      try {
        localStorage.setItem(projectDataKey(userId, projectId), JSON.stringify(payload));
        localStorage.setItem(lastProjectIdKey(userId), projectId);

        // Maintain the project list
        const listRaw = localStorage.getItem(projectListStorageKey(userId));
        const list: ProjectMeta[] = listRaw ? (JSON.parse(listRaw) as ProjectMeta[]) : [];
        const idx = list.findIndex((p) => p.id === projectId);
        const meta: ProjectMeta = { id: projectId, name: projectName, savedAt };
        if (idx >= 0) {
          list[idx] = meta;
        } else {
          list.push(meta);
        }
        localStorage.setItem(projectListStorageKey(userId), JSON.stringify(list));

        set((draft) => {
          draft.isDirty = false;
          draft.lastSavedAt = savedAt;
          draft.projectList = list;
        });
      } catch {
        // localStorage quota exceeded
      }
    },

    saveAsProject: (newName) => {
      const { userId } = get();
      if (!userId) return;

      // Create a new project ID, copy current canvas data under the new name
      const newId = nanoid(10);
      set((draft) => {
        draft.projectId = newId;
        draft.projectName = newName;
        draft.isDirty = true;
      });

      // Now save with the new identity
      get().saveProject();
    },

    loadProject: (targetProjectId) => {
      const { userId } = get();
      if (!userId) return false;

      const raw = localStorage.getItem(projectDataKey(userId, targetProjectId));
      if (!raw) return false;

      try {
        const parsed = JSON.parse(raw) as {
          projectName: string;
          nodes: ReturnType<typeof useCanvasStore.getState>['nodes'];
          edges: ReturnType<typeof useCanvasStore.getState>['edges'];
          cachedNodes?: ReturnType<typeof useCanvasStore.getState>['cachedNodes'];
          savedAt: string;
          execution?: {
            output: ReturnType<typeof useExecutionStore.getState>['output'];
            error: string | null;
            durationMs: number | null;
            blockStatuses: ReturnType<typeof useExecutionStore.getState>['blockStatuses'];
          };
          artifacts?: AnyArtifact[];
        };

        useCanvasStore.setState({
          nodes: parsed.nodes,
          edges: parsed.edges,
          cachedNodes: parsed.cachedNodes ?? [],
        });

        // Restore execution state (console output, block statuses)
        if (parsed.execution) {
          useExecutionStore.setState({
            output: parsed.execution.output,
            error: parsed.execution.error,
            durationMs: parsed.execution.durationMs,
            blockStatuses: parsed.execution.blockStatuses,
            isRunning: false,
            executionId: null,
          });
        } else {
          useExecutionStore.getState().clearOutput();
        }

        // Restore artifacts
        if (parsed.artifacts && parsed.artifacts.length > 0) {
          const artifactMap = new Map<string, AnyArtifact>();
          for (const a of parsed.artifacts) {
            artifactMap.set(a.id, a);
          }
          useArtifactStore.setState({ artifacts: artifactMap, selectedArtifactId: null });
        } else {
          useArtifactStore.getState().clearArtifacts();
        }

        localStorage.setItem(lastProjectIdKey(userId), targetProjectId);

        set((draft) => {
          draft.projectId = targetProjectId;
          draft.projectName = parsed.projectName;
          draft.lastSavedAt = parsed.savedAt;
          draft.isDirty = false;
        });

        return true;
      } catch {
        return false;
      }
    },

    deleteProject: (targetProjectId) => {
      const { userId, projectId } = get();
      if (!userId) return;

      localStorage.removeItem(projectDataKey(userId, targetProjectId));

      const listRaw = localStorage.getItem(projectListStorageKey(userId));
      if (listRaw) {
        const list = (JSON.parse(listRaw) as ProjectMeta[]).filter((p) => p.id !== targetProjectId);
        localStorage.setItem(projectListStorageKey(userId), JSON.stringify(list));
        set((draft) => {
          draft.projectList = list;
        });
      }

      // If we deleted the active project, start fresh
      if (targetProjectId === projectId) {
        get().createNewProject();
      }
    },

    loadLastProject: () => {
      const { userId } = get();
      if (!userId) return false;

      const lastId = localStorage.getItem(lastProjectIdKey(userId));
      if (!lastId) return false;

      return get().loadProject(lastId);
    },

    refreshProjectList: () => {
      const { userId } = get();
      if (!userId) return;

      const listRaw = localStorage.getItem(projectListStorageKey(userId));
      const list: ProjectMeta[] = listRaw ? (JSON.parse(listRaw) as ProjectMeta[]) : [];
      set((draft) => {
        draft.projectList = list;
      });
    },

    // ── Backward-compat aliases ───────────────────────────
    saveToLocal: () => {
      get().saveProject();
    },
    loadFromLocal: () => get().loadLastProject(),
  })),
);
