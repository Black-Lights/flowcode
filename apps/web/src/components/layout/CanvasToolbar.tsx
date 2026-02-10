import { useCallback } from 'react';

import { useUndoRedo } from '../../hooks/use-undo-redo';
import { useCanvasStore } from '../../stores/canvas-store';
import { useHistoryStore } from '../../stores/history-store';
import { useProjectStore } from '../../stores/project-store';

// ============================================================
//  Props
// ============================================================

interface CanvasToolbarProps {
  className?: string;
}

// ============================================================
//  CanvasToolbar Component
// ============================================================

export const CanvasToolbar = ({ className = '' }: CanvasToolbarProps) => {
  const resetGraph = useCanvasStore((s) => s.resetGraph);
  const canUndo = useHistoryStore((s) => s.canUndo);
  const canRedo = useHistoryStore((s) => s.canRedo);
  const isDirty = useProjectStore((s) => s.isDirty);
  const lastSavedAt = useProjectStore((s) => s.lastSavedAt);
  const projectName = useProjectStore((s) => s.projectName);
  const saveToLocal = useProjectStore((s) => s.saveToLocal);
  const { handleUndo, handleRedo } = useUndoRedo();

  const handleNew = useCallback(() => {
    resetGraph();
  }, [resetGraph]);

  const handleSave = useCallback(() => {
    saveToLocal();
  }, [saveToLocal]);

  return (
    <div
      className={`flex items-center justify-between border-b border-default bg-surface px-4 py-2 ${className}`}
    >
      {/* Left: project-level actions */}
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold text-primary">FlowCode</span>
        <span className="text-xs text-secondary">{projectName}</span>
        <button
          type="button"
          onClick={handleNew}
          className="rounded-md bg-surface-secondary px-2 py-1 text-xs text-secondary hover:bg-surface-tertiary"
        >
          New
        </button>
        <button
          type="button"
          onClick={handleSave}
          className="rounded-md bg-surface-secondary px-2 py-1 text-xs text-secondary hover:bg-surface-tertiary"
        >
          Save
        </button>
        {isDirty && <span className="text-xs text-warning">●</span>}
        {lastSavedAt && (
          <span className="text-xs text-tertiary">
            Saved {new Date(lastSavedAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      {/* Center: undo / redo */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleUndo}
          disabled={!canUndo()}
          className="rounded-md bg-surface-secondary px-2 py-1 text-xs text-secondary hover:bg-surface-tertiary disabled:text-tertiary disabled:opacity-50"
          title="Undo (Ctrl+Z)"
        >
          Undo
        </button>
        <button
          type="button"
          onClick={handleRedo}
          disabled={!canRedo()}
          className="rounded-md bg-surface-secondary px-2 py-1 text-xs text-secondary hover:bg-surface-tertiary disabled:text-tertiary disabled:opacity-50"
          title="Redo (Ctrl+Shift+Z)"
        >
          Redo
        </button>
      </div>

      {/* Right: quota indicator placeholder */}
      <div className="flex items-center gap-2">
        <span className="rounded-md bg-surface-secondary px-2 py-1 text-xs text-tertiary">
          Quota: —
        </span>
      </div>
    </div>
  );
};
