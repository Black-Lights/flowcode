// apps/web/src/stores/workspace-store.ts
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

import type { StorageUsage, WorkspaceFile } from '@flowcode/types';

// ============================================================
//  State Interface
// ============================================================

interface WorkspaceStoreState {
  readonly files: readonly WorkspaceFile[];
  readonly storageUsage: StorageUsage | null;
  readonly isLoading: boolean;
  readonly uploadProgress: number | null;
  readonly error: string | null;
}

// ============================================================
//  Actions Interface
// ============================================================

interface WorkspaceStoreActions {
  readonly setFiles: (files: readonly WorkspaceFile[]) => void;
  readonly addFile: (file: WorkspaceFile) => void;
  readonly removeFile: (fileId: string) => void;
  readonly updateFile: (file: WorkspaceFile) => void;
  readonly setStorageUsage: (usage: StorageUsage) => void;
  readonly setLoading: (loading: boolean) => void;
  readonly setUploadProgress: (progress: number | null) => void;
  readonly setError: (error: string | null) => void;
  readonly fetchFiles: () => Promise<void>;
  readonly fetchStorageUsage: () => Promise<void>;
  readonly uploadFile: (file: File) => Promise<void>;
  readonly deleteFile: (fileId: string) => Promise<void>;
  readonly renameFile: (fileId: string, newName: string) => Promise<void>;
  readonly copyFile: (fileId: string) => Promise<void>;
  readonly downloadFile: (fileId: string) => void;
}

type WorkspaceStore = WorkspaceStoreState & WorkspaceStoreActions;

// ============================================================
//  Store
// ============================================================

export const useWorkspaceStore = create<WorkspaceStore>()(
  immer((set, get) => ({
    // State
    files: [],
    storageUsage: null,
    isLoading: false,
    uploadProgress: null,
    error: null,

    // Setters
    setFiles: (files) => {
      set((state) => {
        state.files = [...files];
      });
    },

    addFile: (file) => {
      set((state) => {
        state.files = [file, ...state.files];
      });
    },

    removeFile: (fileId) => {
      set((state) => {
        state.files = state.files.filter((f) => f.id !== fileId);
      });
    },

    updateFile: (file) => {
      set((state) => {
        state.files = state.files.map((f) => (f.id === file.id ? file : f));
      });
    },

    setStorageUsage: (usage) => {
      set((state) => {
        state.storageUsage = usage;
      });
    },

    setLoading: (loading) => {
      set((state) => {
        state.isLoading = loading;
      });
    },

    setUploadProgress: (progress) => {
      set((state) => {
        state.uploadProgress = progress;
      });
    },

    setError: (error) => {
      set((state) => {
        state.error = error;
      });
    },

    // Async actions
    fetchFiles: async () => {
      set((state) => {
        state.isLoading = true;
        state.error = null;
      });
      try {
        const res = await fetch('/api/v1/files', { credentials: 'include' });
        if (!res.ok) throw new Error(`HTTP ${String(res.status)}`);
        const text = await res.text();
        if (!text) throw new Error('Empty response');
        const body = JSON.parse(text) as { success: boolean; data: WorkspaceFile[] };
        if (body.success) {
          set((state) => {
            state.files = body.data;
          });
        }
      } catch (err: unknown) {
        set((state) => {
          state.error = err instanceof Error ? err.message : 'Failed to fetch files';
        });
      } finally {
        set((state) => {
          state.isLoading = false;
        });
      }
    },

    fetchStorageUsage: async () => {
      try {
        const res = await fetch('/api/v1/files/storage', { credentials: 'include' });
        if (!res.ok) return;
        const text = await res.text();
        if (!text) return;
        const body = JSON.parse(text) as { success: boolean; data: StorageUsage };
        if (body.success) {
          set((state) => {
            state.storageUsage = body.data;
          });
        }
      } catch {
        // Non-critical — silently ignore
      }
    },

    uploadFile: async (file) => {
      set((state) => {
        state.uploadProgress = 0;
        state.error = null;
      });
      try {
        const formData = new FormData();
        formData.append('file', file);

        const res = await fetch('/api/v1/files/upload', {
          method: 'POST',
          body: formData,
        });

        const body = (await res.json()) as {
          success: boolean;
          data: WorkspaceFile;
          error?: { message: string };
        };

        if (body.success) {
          get().addFile(body.data);
          void get().fetchStorageUsage();
        } else {
          set((state) => {
            state.error = body.error?.message ?? 'Upload failed';
          });
        }
      } catch (err: unknown) {
        set((state) => {
          state.error = err instanceof Error ? err.message : 'Upload failed';
        });
      } finally {
        set((state) => {
          state.uploadProgress = null;
        });
      }
    },

    deleteFile: async (fileId) => {
      try {
        const res = await fetch(`/api/v1/files/${fileId}`, { method: 'DELETE' });
        const body = (await res.json()) as { success: boolean };
        if (body.success) {
          get().removeFile(fileId);
          void get().fetchStorageUsage();
        }
      } catch (err: unknown) {
        set((state) => {
          state.error = err instanceof Error ? err.message : 'Delete failed';
        });
      }
    },

    renameFile: async (fileId, newName) => {
      try {
        const res = await fetch(`/api/v1/files/${fileId}/rename`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: newName }),
        });
        const body = (await res.json()) as { success: boolean; data: WorkspaceFile; error?: { message: string } };
        if (body.success) {
          get().updateFile(body.data);
        } else {
          set((state) => { state.error = body.error?.message ?? 'Rename failed'; });
        }
      } catch (err: unknown) {
        set((state) => { state.error = err instanceof Error ? err.message : 'Rename failed'; });
      }
    },

    copyFile: async (fileId) => {
      try {
        const res = await fetch(`/api/v1/files/${fileId}/copy`, { method: 'POST' });
        const body = (await res.json()) as { success: boolean; data: WorkspaceFile; error?: { message: string } };
        if (body.success) {
          get().addFile(body.data);
          void get().fetchStorageUsage();
        } else {
          set((state) => { state.error = body.error?.message ?? 'Copy failed'; });
        }
      } catch (err: unknown) {
        set((state) => { state.error = err instanceof Error ? err.message : 'Copy failed'; });
      }
    },

    downloadFile: (fileId) => {
      const file = get().files.find((f) => f.id === fileId);
      const filename = file?.originalName ?? 'download';
      const a = document.createElement('a');
      a.href = `/api/v1/files/${fileId}`;
      a.download = filename;
      a.click();
    },
  })),
);
