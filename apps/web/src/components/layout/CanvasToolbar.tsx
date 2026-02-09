import { useCallback } from 'react';

import { useCanvasStore } from '../../stores/canvas-store';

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

  const handleNew = useCallback(() => {
    resetGraph();
  }, [resetGraph]);

  return (
    <div
      className={`flex items-center justify-between border-b border-default bg-surface px-4 py-2 ${className}`}
    >
      {/* Left: project-level actions */}
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold text-primary">FlowCode</span>
        <button
          type="button"
          onClick={handleNew}
          className="rounded-md bg-surface-secondary px-2 py-1 text-xs text-secondary hover:bg-surface-tertiary"
        >
          New
        </button>
      </div>

      {/* Center: placeholder zoom controls (React Flow also provides its own) */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="rounded-md bg-surface-secondary px-2 py-1 text-xs text-tertiary"
          disabled
          title="Undo — Phase 1"
        >
          Undo
        </button>
        <button
          type="button"
          className="rounded-md bg-surface-secondary px-2 py-1 text-xs text-tertiary"
          disabled
          title="Redo — Phase 1"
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
