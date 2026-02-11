import { useCallback, useState } from 'react';

import { useExecution } from '../../hooks/use-execution';
import { useUndoRedo } from '../../hooks/use-undo-redo';
import { useCanvasStore } from '../../stores/canvas-store';
import type { RunMode } from '../../stores/execution-store';
import { RUN_MODE } from '../../stores/execution-store';
import { useHistoryStore } from '../../stores/history-store';
import { useProjectStore } from '../../stores/project-store';
import { ExportDialog } from '../dialogs/ExportDialog';

import { QuotaBar } from './QuotaBar';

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
  const nodes = useCanvasStore((s) => s.nodes);
  const canUndo = useHistoryStore((s) => s.canUndo);
  const canRedo = useHistoryStore((s) => s.canRedo);
  const isDirty = useProjectStore((s) => s.isDirty);
  const lastSavedAt = useProjectStore((s) => s.lastSavedAt);
  const projectName = useProjectStore((s) => s.projectName);
  const saveToLocal = useProjectStore((s) => s.saveToLocal);
  const { handleUndo, handleRedo } = useUndoRedo();
  const { isRunning, runPipeline, stopPipeline } = useExecution();
  const [runMenuOpen, setRunMenuOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const handleNew = useCallback(() => {
    resetGraph();
  }, [resetGraph]);

  const handleSave = useCallback(() => {
    saveToLocal();
  }, [saveToLocal]);

  const handleRunClick = useCallback(() => {
    if (isRunning) {
      stopPipeline();
    } else {
      runPipeline(RUN_MODE.ALL);
    }
  }, [isRunning, runPipeline, stopPipeline]);

  const handleRunMode = useCallback(
    (mode: RunMode) => {
      setRunMenuOpen(false);
      runPipeline(mode);
    },
    [runPipeline],
  );

  const handleToggleRunMenu = useCallback(() => {
    setRunMenuOpen((prev) => !prev);
  }, []);

  const handleExportOpen = useCallback(() => {
    setExportOpen(true);
  }, []);

  const handleExportClose = useCallback(() => {
    setExportOpen(false);
  }, []);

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

      {/* Right: run button + quota indicator */}
      <div className="flex items-center gap-2">
        {/* Run button with dropdown */}
        <div className="relative">
          <div className="flex items-stretch">
            <button
              type="button"
              onClick={handleRunClick}
              disabled={nodes.length === 0 && !isRunning}
              className={`flex items-center gap-1 rounded-l-md px-3 py-1.5 text-xs font-medium text-white transition-colors disabled:opacity-50 ${
                isRunning ? 'bg-red-600 hover:bg-red-700' : 'bg-green-600 hover:bg-green-700'
              }`}
              title={isRunning ? 'Stop execution' : 'Run All'}
            >
              {isRunning ? (
                <>
                  <svg className="h-3 w-3" viewBox="0 0 24 24" fill="currentColor">
                    <rect x="6" y="6" width="12" height="12" rx="1" />
                  </svg>
                  Stop
                </>
              ) : (
                <>
                  <svg className="h-3 w-3" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                  Run
                </>
              )}
            </button>
            {!isRunning && (
              <button
                type="button"
                onClick={handleToggleRunMenu}
                disabled={nodes.length === 0}
                className="flex items-center rounded-r-md border-l border-green-700 bg-green-600 px-2 text-xs text-white hover:bg-green-700 disabled:opacity-50"
                aria-label="Run mode options"
              >
                <svg className="h-3 w-3" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M7 10l5 5 5-5z" />
                </svg>
              </button>
            )}
          </div>
          {runMenuOpen && !isRunning && (
            <div className="absolute right-0 top-full z-50 mt-1 w-40 rounded-md border border-default bg-surface shadow-lg">
              <button
                type="button"
                onClick={() => {
                  handleRunMode(RUN_MODE.ALL);
                }}
                className="w-full px-3 py-1.5 text-left text-xs text-primary hover:bg-surface-secondary"
              >
                ▶ Run All
              </button>
              <button
                type="button"
                onClick={() => {
                  handleRunMode(RUN_MODE.SELECTED);
                }}
                className="w-full px-3 py-1.5 text-left text-xs text-primary hover:bg-surface-secondary"
              >
                ▶ Run Selected
              </button>
              <button
                type="button"
                onClick={() => {
                  handleRunMode(RUN_MODE.FROM_HERE);
                }}
                className="w-full px-3 py-1.5 text-left text-xs text-primary hover:bg-surface-secondary"
              >
                ▶ Run From Here
              </button>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={handleExportOpen}
          disabled={nodes.length === 0}
          className="rounded-md bg-surface-secondary px-2 py-1 text-xs text-secondary hover:bg-surface-tertiary disabled:opacity-50"
        >
          Export
        </button>
        <QuotaBar />
      </div>

      {/* Export Dialog */}
      <ExportDialog open={exportOpen} onClose={handleExportClose} />
    </div>
  );
};
