// apps/web/src/components/workspace/file-browser.test.ts
//
// Store-driven tests for the FileBrowser component.
// Tests verify the workspace-store state that drives FileBrowser rendering.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { StorageUsage, WorkspaceFile } from '@flowcode/types';

import { useWorkspaceStore } from '../../stores/workspace-store';

// ============================================================
//  Helpers
// ============================================================

const makeFile = (overrides: Partial<WorkspaceFile> = {}): WorkspaceFile => ({
  id: 'f1',
  userId: 'u1',
  filename: 'abc123.csv',
  originalName: 'sales.csv',
  mimeType: 'text/csv',
  sizeBytes: 1024,
  s3Key: 'u1/abc123.csv',
  createdAt: '2026-02-01T00:00:00.000Z',
  updatedAt: '2026-02-01T00:00:00.000Z',
  ...overrides,
});

const makeUsage = (overrides: Partial<StorageUsage> = {}): StorageUsage => ({
  userId: 'u1',
  bytesUsed: 5_000_000,
  bytesLimit: 104_857_600,
  fileCount: 3,
  ...overrides,
});

const resetStore = (): void => {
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

describe('FileBrowser (store-driven)', () => {
  beforeEach(() => {
    resetStore();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ---- File list rendering data ----

  it('shows empty state when no files loaded', () => {
    const { files, isLoading } = useWorkspaceStore.getState();
    expect(files).toHaveLength(0);
    expect(isLoading).toBe(false);
  });

  it('populates file list after fetchFiles succeeds', async () => {
    const mockFiles = [makeFile({ id: 'f1' }), makeFile({ id: 'f2', originalName: 'data.json' })];

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(JSON.stringify({ success: true, data: mockFiles })),
      }),
    );

    await useWorkspaceStore.getState().fetchFiles();

    const { files, isLoading } = useWorkspaceStore.getState();
    expect(files).toHaveLength(2);
    expect(files[0]?.id).toBe('f1');
    expect(files[1]?.originalName).toBe('data.json');
    expect(isLoading).toBe(false);
  });

  it('shows loading state while fetching files', async () => {
    let resolveJson!: (v: unknown) => void;
    const jsonPromise = new Promise((r) => {
      resolveJson = r;
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        json: () => jsonPromise,
      }),
    );

    const fetchPromise = useWorkspaceStore.getState().fetchFiles();
    // isLoading should be true during fetch
    expect(useWorkspaceStore.getState().isLoading).toBe(true);

    resolveJson({ success: true, data: [] });
    await fetchPromise;
    expect(useWorkspaceStore.getState().isLoading).toBe(false);
  });

  it('shows error when fetchFiles fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    await useWorkspaceStore.getState().fetchFiles();

    const { error, isLoading } = useWorkspaceStore.getState();
    expect(error).toBe('Network error');
    expect(isLoading).toBe(false);
  });

  // ---- Upload ----

  it('adds file to list after successful upload', async () => {
    const uploaded = makeFile({ id: 'f-new', originalName: 'uploaded.csv' });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        json: () => Promise.resolve({ success: true, data: uploaded }),
      }),
    );

    await useWorkspaceStore.getState().uploadFile(new File(['data'], 'uploaded.csv'));

    const { files, uploadProgress } = useWorkspaceStore.getState();
    expect(files).toHaveLength(1);
    expect(files[0]?.originalName).toBe('uploaded.csv');
    // uploadProgress is cleared after completion
    expect(uploadProgress).toBeNull();
  });

  it('shows upload error on failed upload', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        json: () => Promise.resolve({ success: false, error: { message: 'Quota exceeded' } }),
      }),
    );

    await useWorkspaceStore.getState().uploadFile(new File(['data'], 'big.csv'));

    expect(useWorkspaceStore.getState().error).toBe('Quota exceeded');
  });

  // ---- Delete ----

  it('removes file from list after deletion', async () => {
    useWorkspaceStore.setState({
      files: [makeFile({ id: 'f1' }), makeFile({ id: 'f2' })],
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        json: () => Promise.resolve({ success: true }),
      }),
    );

    await useWorkspaceStore.getState().deleteFile('f1');

    const { files } = useWorkspaceStore.getState();
    expect(files).toHaveLength(1);
    expect(files[0]?.id).toBe('f2');
  });

  // ---- Storage usage ----

  it('displays storage usage after fetch', async () => {
    const usage = makeUsage({ bytesUsed: 50_000_000, bytesLimit: 104_857_600, fileCount: 12 });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(JSON.stringify({ success: true, data: usage })),
      }),
    );

    await useWorkspaceStore.getState().fetchStorageUsage();

    const { storageUsage } = useWorkspaceStore.getState();
    expect(storageUsage).not.toBeNull();
    expect(storageUsage?.bytesUsed).toBe(50_000_000);
    expect(storageUsage?.fileCount).toBe(12);
  });

  it('computes near-limit state when usage exceeds 80%', () => {
    const usage = makeUsage({ bytesUsed: 90_000_000, bytesLimit: 100_000_000 });
    useWorkspaceStore.setState({ storageUsage: usage });

    const su = useWorkspaceStore.getState().storageUsage;
    const percentage = su ? Math.min((su.bytesUsed / su.bytesLimit) * 100, 100) : 0;

    expect(percentage).toBe(90);
    expect(percentage >= 80).toBe(true);
  });

  // ---- Error dismissal ----

  it('clears error when dismissed', () => {
    useWorkspaceStore.setState({ error: 'Something went wrong' });
    expect(useWorkspaceStore.getState().error).toBe('Something went wrong');

    useWorkspaceStore.getState().setError(null);
    expect(useWorkspaceStore.getState().error).toBeNull();
  });
});
