// apps/web/src/stores/workspace-store.test.ts

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { StorageUsage, WorkspaceFile } from '@flowcode/types';

import { useWorkspaceStore } from './workspace-store';

// ============================================================
//  Helpers
// ============================================================

const makeFile = (overrides?: Partial<WorkspaceFile>): WorkspaceFile => ({
  id: 'f_1234abcd',
  userId: 'user_01',
  filename: 'data.csv',
  originalName: 'data.csv',
  mimeType: 'text/csv',
  sizeBytes: 1024,
  s3Key: 'user_01/f_1234abcd/data.csv',
  createdAt: '2025-07-01T00:00:00.000Z',
  updatedAt: '2025-07-01T00:00:00.000Z',
  ...overrides,
});

const makeUsage = (overrides?: Partial<StorageUsage>): StorageUsage => ({
  userId: 'user_01',
  bytesUsed: 5000,
  bytesLimit: 100_000_000,
  fileCount: 2,
  ...overrides,
});

const resetStore = () => {
  useWorkspaceStore.setState({
    files: [],
    storageUsage: null,
    isLoading: false,
    uploadProgress: null,
    error: null,
  });
};

// ============================================================
//  Tests
// ============================================================

describe('workspace-store', () => {
  beforeEach(() => {
    resetStore();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    resetStore();
  });

  it('has correct initial state', () => {
    const state = useWorkspaceStore.getState();
    expect(state.files).toEqual([]);
    expect(state.storageUsage).toBeNull();
    expect(state.isLoading).toBe(false);
    expect(state.uploadProgress).toBeNull();
    expect(state.error).toBeNull();
  });

  it('setFiles replaces the file list', () => {
    const files = [makeFile({ id: 'a' }), makeFile({ id: 'b' })];
    useWorkspaceStore.getState().setFiles(files);
    expect(useWorkspaceStore.getState().files).toHaveLength(2);
  });

  it('addFile prepends to the list', () => {
    useWorkspaceStore.getState().setFiles([makeFile({ id: 'old' })]);
    useWorkspaceStore.getState().addFile(makeFile({ id: 'new', filename: 'new.csv' }));

    const files = useWorkspaceStore.getState().files;
    expect(files).toHaveLength(2);
    expect(files[0]?.id).toBe('new');
    expect(files[1]?.id).toBe('old');
  });

  it('removeFile filters by ID', () => {
    useWorkspaceStore.getState().setFiles([makeFile({ id: 'keep' }), makeFile({ id: 'remove' })]);
    useWorkspaceStore.getState().removeFile('remove');

    const files = useWorkspaceStore.getState().files;
    expect(files).toHaveLength(1);
    expect(files[0]?.id).toBe('keep');
  });

  it('setStorageUsage stores usage data', () => {
    const usage = makeUsage();
    useWorkspaceStore.getState().setStorageUsage(usage);
    expect(useWorkspaceStore.getState().storageUsage?.bytesUsed).toBe(5000);
  });

  it('setLoading toggles loading state', () => {
    useWorkspaceStore.getState().setLoading(true);
    expect(useWorkspaceStore.getState().isLoading).toBe(true);
    useWorkspaceStore.getState().setLoading(false);
    expect(useWorkspaceStore.getState().isLoading).toBe(false);
  });

  it('setUploadProgress tracks upload progress', () => {
    useWorkspaceStore.getState().setUploadProgress(50);
    expect(useWorkspaceStore.getState().uploadProgress).toBe(50);
    useWorkspaceStore.getState().setUploadProgress(null);
    expect(useWorkspaceStore.getState().uploadProgress).toBeNull();
  });

  it('setError stores error messages', () => {
    useWorkspaceStore.getState().setError('Upload failed');
    expect(useWorkspaceStore.getState().error).toBe('Upload failed');
    useWorkspaceStore.getState().setError(null);
    expect(useWorkspaceStore.getState().error).toBeNull();
  });

  it('fetchFiles populates files from API', async () => {
    const files = [makeFile({ id: 'f1' }), makeFile({ id: 'f2' })];
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(JSON.stringify({ success: true, data: files })),
      }),
    );

    await useWorkspaceStore.getState().fetchFiles();

    expect(useWorkspaceStore.getState().files).toHaveLength(2);
    expect(useWorkspaceStore.getState().isLoading).toBe(false);
  });

  it('fetchFiles sets error on failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    await useWorkspaceStore.getState().fetchFiles();

    expect(useWorkspaceStore.getState().error).toBe('Network error');
    expect(useWorkspaceStore.getState().isLoading).toBe(false);
  });

  it('fetchStorageUsage populates usage from API', async () => {
    const usage = makeUsage({ bytesUsed: 12345 });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(JSON.stringify({ success: true, data: usage })),
      }),
    );

    await useWorkspaceStore.getState().fetchStorageUsage();
    expect(useWorkspaceStore.getState().storageUsage?.bytesUsed).toBe(12345);
  });

  it('deleteFile removes file and refreshes storage', async () => {
    useWorkspaceStore.getState().setFiles([makeFile({ id: 'keep' }), makeFile({ id: 'del' })]);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        json: () => Promise.resolve({ success: true, data: { deleted: true } }),
      }),
    );

    await useWorkspaceStore.getState().deleteFile('del');
    expect(useWorkspaceStore.getState().files).toHaveLength(1);
    expect(useWorkspaceStore.getState().files[0]?.id).toBe('keep');
  });
});
