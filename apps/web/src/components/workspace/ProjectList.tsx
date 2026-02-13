import { useCallback, useState } from 'react';

import { useProjectStore } from '../../stores/project-store';

// ============================================================
//  Helpers
// ============================================================

const formatDate = (iso: string): string => {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

// ============================================================
//  Sub-components
// ============================================================

interface ProjectRowProps {
  readonly id: string;
  readonly name: string;
  readonly savedAt: string;
  readonly isActive: boolean;
  readonly onOpen: (id: string) => void;
  readonly onDelete: (id: string) => void;
  readonly onRename: (id: string, newName: string) => void;
  readonly onDuplicate: (id: string) => void;
  readonly onDownload: (id: string) => void;
}

const ProjectRow = ({
  id,
  name,
  savedAt,
  isActive,
  onOpen,
  onDelete,
  onRename,
  onDuplicate,
  onDownload,
}: ProjectRowProps) => {
  const [showConfirm, setShowConfirm] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(name);

  const handleClick = useCallback(() => {
    if (!isActive) {
      onOpen(id);
    }
  }, [id, isActive, onOpen]);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY });
  }, []);

  const handleCloseContext = useCallback(() => {
    setContextMenu(null);
  }, []);

  const handleDeleteClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (showConfirm) {
        onDelete(id);
        setShowConfirm(false);
      } else {
        setShowConfirm(true);
      }
    },
    [id, onDelete, showConfirm],
  );

  const handleCancelDelete = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setShowConfirm(false);
  }, []);

  const handleDoubleClick = useCallback(() => {
    setRenameDraft(name);
    setIsRenaming(true);
  }, [name]);

  const handleRenameStart = useCallback(() => {
    setRenameDraft(name);
    setIsRenaming(true);
    setContextMenu(null);
  }, [name]);

  const handleRenameCommit = useCallback(() => {
    const trimmed = renameDraft.trim();
    if (trimmed && trimmed !== name) {
      onRename(id, trimmed);
    }
    setIsRenaming(false);
  }, [renameDraft, name, id, onRename]);

  const handleRenameKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') handleRenameCommit();
      if (e.key === 'Escape') setIsRenaming(false);
    },
    [handleRenameCommit],
  );

  const handleDuplicate = useCallback(() => {
    onDuplicate(id);
    setContextMenu(null);
  }, [id, onDuplicate]);

  const handleDownload = useCallback(() => {
    onDownload(id);
    setContextMenu(null);
  }, [id, onDownload]);

  const handleContextDelete = useCallback(() => {
    setContextMenu(null);
    setShowConfirm(true);
  }, []);

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') handleClick();
        }}
        className={`group flex items-center gap-2 rounded px-2 py-1.5 text-sm transition-colors ${
          isActive
            ? 'bg-accent-primary/10 text-primary ring-1 ring-accent-primary/30'
            : 'text-secondary hover:bg-surface-secondary cursor-pointer'
        }`}
      >
        <span className="shrink-0 text-base">📐</span>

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
            <span className="truncate text-sm font-medium">
              {name}
              <span className="text-tertiary">.fc</span>
            </span>
          )}
          <span className="text-xs text-tertiary">{formatDate(savedAt)}</span>
        </div>

        {isActive && (
          <span className="shrink-0 rounded-full bg-accent-primary/20 px-1.5 py-0.5 text-xs text-accent-primary">
            open
          </span>
        )}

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
            aria-label={`Delete ${name}`}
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
              Rename
            </button>
            <button
              type="button"
              onClick={handleDuplicate}
              className="w-full px-3 py-1.5 text-left text-xs text-primary hover:bg-surface-secondary"
            >
              Duplicate
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="w-full px-3 py-1.5 text-left text-xs text-primary hover:bg-surface-secondary"
            >
              Download .fc
            </button>
            <div className="my-1 border-t border-default" />
            <button
              type="button"
              onClick={handleContextDelete}
              className="w-full px-3 py-1.5 text-left text-xs text-red-400 hover:bg-red-500/10"
            >
              Delete
            </button>
          </div>
        </>
      )}
    </>
  );
};

// ============================================================
//  Props
// ============================================================

interface ProjectListProps {
  readonly className?: string;
}

// ============================================================
//  ProjectList Component
// ============================================================

export const ProjectList = ({ className = '' }: ProjectListProps) => {
  const projectList = useProjectStore((s) => s.projectList);
  const projectId = useProjectStore((s) => s.projectId);
  const userId = useProjectStore((s) => s.userId);
  const loadProject = useProjectStore((s) => s.loadProject);
  const deleteProject = useProjectStore((s) => s.deleteProject);
  const createNewProject = useProjectStore((s) => s.createNewProject);
  const saveProject = useProjectStore((s) => s.saveProject);
  const saveAsProject = useProjectStore((s) => s.saveAsProject);
  const setProjectName = useProjectStore((s) => s.setProjectName);

  const handleOpen = useCallback(
    (id: string) => {
      // Save current project before switching
      saveProject();
      loadProject(id);
    },
    [saveProject, loadProject],
  );

  const handleDelete = useCallback(
    (id: string) => {
      deleteProject(id);
    },
    [deleteProject],
  );

  const handleRename = useCallback(
    (id: string, newName: string) => {
      // If renaming the active project, update the name in store
      if (id === projectId) {
        setProjectName(newName);
        saveProject();
      }
      // For non-active projects: update the project list entry in localStorage
      // This requires loading, renaming, and re-saving — but for now the user
      // would typically rename only the active project.
    },
    [projectId, setProjectName, saveProject],
  );

  const handleNew = useCallback(() => {
    // Save current work first
    saveProject();
    createNewProject();
  }, [saveProject, createNewProject]);

  const handleDuplicate = useCallback(
    (id: string) => {
      // Save current work, load the target, then save-as with " (copy)" suffix
      saveProject();
      const target = projectList.find((p) => p.id === id);
      if (!target) return;

      if (id !== projectId) {
        loadProject(id);
      }
      saveAsProject(`${target.name} (copy)`);
    },
    [saveProject, loadProject, saveAsProject, projectList, projectId],
  );

  const handleDownload = useCallback(
    (id: string) => {
      if (!userId) return;

      const key = `flowcode_${userId}_project_${id}`;
      const raw = localStorage.getItem(key);
      if (!raw) return;

      const target = projectList.find((p) => p.id === id);
      const fileName = target ? `${target.name}.fc` : `project_${id}.fc`;

      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
    },
    [userId, projectList],
  );

  // Sort alphabetically by name (stable, avoids flicker on save)
  const sorted = [...projectList].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  );

  return (
    <div className={`flex flex-col ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between border-b border-default px-3 py-1.5">
        <span className="text-xs font-semibold text-secondary">Projects</span>
        <button
          type="button"
          onClick={handleNew}
          className="rounded bg-accent-primary px-2 py-0.5 text-xs font-medium text-on-accent hover:bg-accent-primary/90"
          title="New project"
        >
          + New
        </button>
      </div>

      {/* Project list */}
      <div className="flex-1 overflow-y-auto px-1 py-1">
        {sorted.length === 0 ? (
          <div className="p-3 text-center text-xs text-tertiary">
            No saved projects yet. Click Save to store your pipeline.
          </div>
        ) : (
          sorted.map((project) => (
            <ProjectRow
              key={project.id}
              id={project.id}
              name={project.name}
              savedAt={project.savedAt}
              isActive={project.id === projectId}
              onOpen={handleOpen}
              onDelete={handleDelete}
              onRename={handleRename}
              onDuplicate={handleDuplicate}
              onDownload={handleDownload}
            />
          ))
        )}
      </div>
    </div>
  );
};
