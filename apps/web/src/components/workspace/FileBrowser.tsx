import { useCallback, useEffect, useState } from 'react';
import { useDropzone } from 'react-dropzone';

import type { FilePreview, WorkspaceFile } from '@flowcode/types';

import { MODULE_INDEX } from '../../data/module-index';
import { useWorkspaceStore } from '../../stores/workspace-store';

// ============================================================
//  Helpers
// ============================================================

const formatBytes = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'] as const;
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** i;
  const unit = units[i] ?? 'B';
  return `${value.toFixed(i === 0 ? 0 : 1)} ${unit}`;
};

const formatDate = (iso: string): string => {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

const extensionIcon = (filename: string): string => {
  const ext = filename.slice(filename.lastIndexOf('.')).toLowerCase();
  switch (ext) {
    case '.csv':
      return '📊';
    case '.json':
      return '📋';
    case '.py':
      return '🐍';
    case '.parquet':
      return '🗂️';
    case '.xlsx':
      return '📑';
    case '.txt':
      return '📄';
    case '.pkl':
      return '📦';
    case '.h5':
      return '💾';
    default:
      return '📎';
  }
};

// ============================================================
//  Sub-components
// ============================================================

interface FileRowProps {
  file: WorkspaceFile;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, newName: string) => void;
  onCopy: (id: string) => void;
  onDownload: (id: string) => void;
}

const FileRow = ({
  file,
  isSelected,
  onSelect,
  onDelete,
  onRename,
  onCopy,
  onDownload,
}: FileRowProps) => {
  const [showConfirm, setShowConfirm] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(file.originalName);

  const handleClick = useCallback(() => {
    onSelect(file.id);
  }, [file.id, onSelect]);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY });
  }, []);

  const handleCloseContext = useCallback(() => {
    setContextMenu(null);
  }, []);

  const handleRenameStart = useCallback(() => {
    setRenameDraft(file.originalName);
    setIsRenaming(true);
    setContextMenu(null);
  }, [file.originalName]);

  const handleRenameCommit = useCallback(() => {
    const trimmed = renameDraft.trim();
    if (trimmed && trimmed !== file.originalName) {
      onRename(file.id, trimmed);
    }
    setIsRenaming(false);
  }, [renameDraft, file.id, file.originalName, onRename]);

  const handleRenameKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') handleRenameCommit();
      if (e.key === 'Escape') setIsRenaming(false);
    },
    [handleRenameCommit],
  );

  const handleCopy = useCallback(() => {
    onCopy(file.id);
    setContextMenu(null);
  }, [file.id, onCopy]);

  const handleDownload = useCallback(() => {
    onDownload(file.id);
    setContextMenu(null);
  }, [file.id, onDownload]);

  const handleContextDelete = useCallback(() => {
    setContextMenu(null);
    setShowConfirm(true);
  }, []);

  const handleDragStart = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      // Set file data for canvas drop handler
      event.dataTransfer.setData(
        'application/flowcode-file',
        JSON.stringify({
          fileId: file.id,
          fileName: file.originalName,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
        }),
      );

      // Map extension → known module from the index
      const ext = file.originalName.slice(file.originalName.lastIndexOf('.')).toLowerCase();
      const moduleMap: Record<string, string> = {
        '.csv': 'pandas-read-csv',
        '.xlsx': 'pandas-read-excel',
        '.json': 'pandas-read-json',
        '.parquet': 'pandas-read-parquet',
        '.txt': 'builtin-open',
        '.pkl': 'pickle-load',
        '.h5': 'h5py-file',
        '.npy': 'numpy-load',
        '.npz': 'numpy-load',
      };
      const moduleId = moduleMap[ext];
      const moduleDef = moduleId ? MODULE_INDEX.find((m) => m.id === moduleId) : undefined;
      const filePath = `/workspace/data/${file.originalName}`;

      if (moduleDef) {
        // Use the real module definition with file path pre-filled
        const enriched = {
          ...moduleDef,
          displayName: `${moduleDef.displayName}: ${file.originalName}`,
          description: `${moduleDef.description} (${file.originalName})`,
          defaultParameters: (moduleDef.defaultParameters ?? []).map((p) =>
            p.id === 'filepath' ? { ...p, value: filePath } : p,
          ),
        };
        event.dataTransfer.setData('application/flowcode-module', JSON.stringify(enriched));
      } else {
        // Fallback: generic data source block
        const loader =
          ext === '.csv'
            ? 'pandas.read_csv'
            : ext === '.json'
              ? 'pandas.read_json'
              : ext === '.xlsx'
                ? 'pandas.read_excel'
                : 'open';
        event.dataTransfer.setData(
          'application/flowcode-module',
          JSON.stringify({
            name: `data-source-${file.originalName}`,
            displayName: `Load: ${file.originalName}`,
            description: `Load workspace file ${file.originalName} using ${loader}`,
            category: 'data-io',
            defaultPorts: [
              {
                id: 'data_out',
                label: 'Data',
                direction: 'output',
                dataType: 'any',
                required: false,
                description: `Data loaded from ${file.originalName}`,
              },
            ],
            defaultParameters: [
              {
                id: 'file_path',
                name: 'file_path',
                type: 'string',
                value: filePath,
                description: 'Path to the workspace file',
                required: true,
              },
              {
                id: 'loader',
                name: 'loader',
                type: 'string',
                value: loader,
                description: 'Python function to load the file',
                required: true,
              },
            ],
          }),
        );
      }
      event.dataTransfer.effectAllowed = 'move';
    },
    [file],
  );

  const handleDeleteClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (showConfirm) {
        onDelete(file.id);
        setShowConfirm(false);
      } else {
        setShowConfirm(true);
      }
    },
    [file.id, onDelete, showConfirm],
  );

  const handleCancelDelete = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setShowConfirm(false);
  }, []);

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        draggable={!isRenaming}
        onClick={handleClick}
        onContextMenu={handleContextMenu}
        onDragStart={handleDragStart}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') handleClick();
        }}
        className={`group flex items-center gap-2 rounded px-2 py-1.5 text-sm cursor-grab transition-colors active:cursor-grabbing ${
          isSelected
            ? 'bg-accent-primary/10 text-primary'
            : 'text-secondary hover:bg-surface-secondary'
        }`}
      >
        <span className="shrink-0 text-base">{extensionIcon(file.originalName)}</span>

        <div className="flex min-w-0 flex-1 flex-col">
          {isRenaming ? (
            <input
              autoFocus
              type="text"
              value={renameDraft}
              onChange={(e) => {
                setRenameDraft(e.target.value);
              }}
              onBlur={handleRenameCommit}
              onKeyDown={handleRenameKeyDown}
              onClick={(e) => {
                e.stopPropagation();
              }}
              className="rounded border border-accent bg-surface px-1 text-sm text-primary outline-none"
            />
          ) : (
            <span className="truncate text-sm font-medium">{file.originalName}</span>
          )}
          <span className="text-xs text-tertiary">
            {formatBytes(file.sizeBytes)} · {formatDate(file.createdAt)}
          </span>
        </div>

        {showConfirm ? (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={handleDeleteClick}
              className="rounded bg-red-500/20 px-1.5 py-0.5 text-xs text-red-400 hover:bg-red-500/30"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={handleCancelDelete}
              className="rounded px-1.5 py-0.5 text-xs text-tertiary hover:bg-surface-secondary"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleDeleteClick}
            className="shrink-0 rounded px-1 py-0.5 text-xs text-tertiary opacity-0 hover:bg-red-500/20 hover:text-red-400 group-hover:opacity-100"
            aria-label={`Delete ${file.originalName}`}
          >
            ✕
          </button>
        )}
      </div>

      {/* Context menu */}
      {contextMenu && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={handleCloseContext}
            onKeyDown={() => {}}
            role="presentation"
          />
          <div
            className="fixed z-50 min-w-36 rounded-md border border-default bg-surface py-1 shadow-lg"
            style={{ left: contextMenu.x, top: contextMenu.y }}
          >
            <button
              type="button"
              onClick={handleRenameStart}
              className="w-full px-3 py-1.5 text-left text-xs text-primary hover:bg-surface-secondary"
            >
              📝 Rename
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="w-full px-3 py-1.5 text-left text-xs text-primary hover:bg-surface-secondary"
            >
              📋 Duplicate
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="w-full px-3 py-1.5 text-left text-xs text-primary hover:bg-surface-secondary"
            >
              ⬇️ Download
            </button>
            <div className="my-1 border-t border-default" />
            <button
              type="button"
              onClick={handleContextDelete}
              className="w-full px-3 py-1.5 text-left text-xs text-red-400 hover:bg-red-500/10"
            >
              🗑️ Delete
            </button>
          </div>
        </>
      )}
    </>
  );
};

// ============================================================
//  Storage indicator
// ============================================================

interface StorageIndicatorProps {
  bytesUsed: number;
  bytesLimit: number;
  fileCount: number;
}

const StorageIndicator = ({ bytesUsed, bytesLimit, fileCount }: StorageIndicatorProps) => {
  const percentage = Math.min((bytesUsed / bytesLimit) * 100, 100);
  const isNearLimit = percentage >= 80;

  return (
    <div className="border-t border-default px-3 py-2">
      <div className="mb-1 flex items-center justify-between text-xs text-tertiary">
        <span>{String(fileCount)} files</span>
        <span>
          {formatBytes(bytesUsed)} / {formatBytes(bytesLimit)}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-tertiary">
        <div
          className={`h-full rounded-full transition-all ${
            isNearLimit ? 'bg-red-400' : 'bg-accent-primary'
          }`}
          style={{ width: `${String(percentage)}%` }}
        />
      </div>
    </div>
  );
};

// ============================================================
//  Preview panel
// ============================================================

interface FilePreviewPanelProps {
  preview: FilePreview | null;
  isLoading: boolean;
  onClose: () => void;
}

const FilePreviewPanel = ({ preview, isLoading, onClose }: FilePreviewPanelProps) => {
  if (isLoading) {
    return (
      <div className="border-t border-default p-3">
        <span className="text-xs text-tertiary animate-pulse">Loading preview…</span>
      </div>
    );
  }

  if (!preview) return null;

  return (
    <div className="flex flex-col border-t border-default">
      <div className="flex items-center justify-between px-3 py-1">
        <span className="text-xs font-medium text-secondary">
          Preview ({preview.previewType.toUpperCase()}){preview.truncated && ' — truncated'}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-tertiary hover:text-primary"
        >
          ✕
        </button>
      </div>
      <pre className="max-h-48 overflow-auto p-3 font-mono text-xs text-primary">
        {preview.content}
      </pre>
    </div>
  );
};

// ============================================================
//  Props
// ============================================================

interface FileBrowserProps {
  className?: string;
}

// ============================================================
//  FileBrowser Component
// ============================================================

export const FileBrowser = ({ className = '' }: FileBrowserProps) => {
  // Store state
  const files = useWorkspaceStore((s) => s.files);
  const storageUsage = useWorkspaceStore((s) => s.storageUsage);
  const isLoading = useWorkspaceStore((s) => s.isLoading);
  const uploadProgress = useWorkspaceStore((s) => s.uploadProgress);
  const error = useWorkspaceStore((s) => s.error);
  const fetchFiles = useWorkspaceStore((s) => s.fetchFiles);
  const fetchStorageUsage = useWorkspaceStore((s) => s.fetchStorageUsage);
  const uploadFile = useWorkspaceStore((s) => s.uploadFile);
  const deleteFile = useWorkspaceStore((s) => s.deleteFile);
  const renameFile = useWorkspaceStore((s) => s.renameFile);
  const copyFile = useWorkspaceStore((s) => s.copyFile);
  const downloadFile = useWorkspaceStore((s) => s.downloadFile);
  const setError = useWorkspaceStore((s) => s.setError);

  // Local state
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [preview, setPreview] = useState<FilePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Fetch files on mount
  useEffect(() => {
    void fetchFiles();
    void fetchStorageUsage();
  }, [fetchFiles, fetchStorageUsage]);

  // Dropzone
  const handleDrop = useCallback(
    (accepted: File[]) => {
      const file = accepted[0];
      if (file) {
        void uploadFile(file);
      }
    },
    [uploadFile],
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: handleDrop,
    multiple: false,
    noClick: true,
    noKeyboard: true,
  });

  // Select + preview
  const handleSelectFile = useCallback(
    (fileId: string) => {
      setSelectedFileId((prev) => (prev === fileId ? null : fileId));

      if (selectedFileId === fileId) {
        setPreview(null);
        return;
      }

      setPreviewLoading(true);
      void fetch(`/api/v1/files/${fileId}/preview`)
        .then(async (res) => {
          const body = (await res.json()) as { success: boolean; data: FilePreview };
          if (body.success) {
            setPreview(body.data);
          }
        })
        .catch(() => {
          // Preview is non-critical
        })
        .finally(() => {
          setPreviewLoading(false);
        });
    },
    [selectedFileId],
  );

  const handleDelete = useCallback(
    (fileId: string) => {
      void deleteFile(fileId);
      if (selectedFileId === fileId) {
        setSelectedFileId(null);
        setPreview(null);
      }
    },
    [deleteFile, selectedFileId],
  );

  const handleRename = useCallback(
    (fileId: string, newName: string) => {
      void renameFile(fileId, newName);
    },
    [renameFile],
  );

  const handleCopy = useCallback(
    (fileId: string) => {
      void copyFile(fileId);
    },
    [copyFile],
  );

  const handleDownload = useCallback(
    (fileId: string) => {
      downloadFile(fileId);
    },
    [downloadFile],
  );

  const handleBulkDownload = useCallback(() => {
    for (const file of files) {
      downloadFile(file.id);
    }
  }, [files, downloadFile]);

  const handleClosePreview = useCallback(() => {
    setPreview(null);
  }, []);

  const handleDismissError = useCallback(() => {
    setError(null);
  }, [setError]);

  // Upload via button click
  const handleUploadClick = useCallback(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) {
        void uploadFile(file);
      }
    };
    input.click();
  }, [uploadFile]);

  return (
    <div {...getRootProps()} className={`flex flex-col bg-surface ${className}`}>
      <input {...getInputProps()} />

      {/* Header — Upload + Bulk Download actions */}
      <div className="flex items-center justify-end gap-1 border-b border-default px-3 py-1.5">
        {files.length > 0 && (
          <button
            type="button"
            onClick={handleBulkDownload}
            className="rounded bg-accent-primary px-2 py-0.5 text-xs font-medium text-on-accent hover:bg-accent-primary/90"
            title="Download all files"
          >
            ↓ All
          </button>
        )}
        <button
          type="button"
          onClick={handleUploadClick}
          className="rounded bg-accent-primary px-2 py-0.5 text-xs font-medium text-on-accent hover:bg-accent-primary/90"
        >
          + Upload
        </button>
      </div>

      {/* Error banner */}
      {error && (
        <div className="flex items-center justify-between bg-red-500/10 px-3 py-1.5">
          <span className="text-xs text-red-400">{error}</span>
          <button
            type="button"
            onClick={handleDismissError}
            className="text-xs text-red-400 hover:text-red-300"
          >
            ✕
          </button>
        </div>
      )}

      {/* Upload progress */}
      {uploadProgress !== null && (
        <div className="px-3 py-1.5">
          <div className="flex items-center gap-2">
            <span className="text-xs text-tertiary animate-pulse">Uploading…</span>
          </div>
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-surface-tertiary">
            <div
              className="h-full rounded-full bg-accent-primary transition-all"
              style={{ width: `${String(uploadProgress)}%` }}
            />
          </div>
        </div>
      )}

      {/* Drag overlay */}
      {isDragActive && (
        <div className="flex items-center justify-center border-2 border-dashed border-accent-primary bg-accent-primary/5 p-6">
          <span className="text-sm text-accent-primary">Drop file to upload</span>
        </div>
      )}

      {/* File list */}
      <div className="flex-1 overflow-y-auto px-1 py-1">
        {isLoading && files.length === 0 && (
          <div className="p-3 text-center text-xs text-tertiary animate-pulse">Loading files…</div>
        )}

        {!isLoading && files.length === 0 && (
          <div className="p-3 text-center text-xs text-tertiary">
            No files yet. Upload or drag a file here.
          </div>
        )}

        {files.map((file) => (
          <FileRow
            key={file.id}
            file={file}
            isSelected={selectedFileId === file.id}
            onSelect={handleSelectFile}
            onDelete={handleDelete}
            onRename={handleRename}
            onCopy={handleCopy}
            onDownload={handleDownload}
          />
        ))}
      </div>

      {/* Preview */}
      <FilePreviewPanel preview={preview} isLoading={previewLoading} onClose={handleClosePreview} />

      {/* Storage usage */}
      {storageUsage && (
        <StorageIndicator
          bytesUsed={storageUsage.bytesUsed}
          bytesLimit={storageUsage.bytesLimit}
          fileCount={storageUsage.fileCount}
        />
      )}
    </div>
  );
};
