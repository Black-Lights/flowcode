import { useCallback, useEffect, useRef, useState } from 'react';

import { useExecution } from '../../hooks/use-execution';
import { useUndoRedo } from '../../hooks/use-undo-redo';
import { isLocalMode } from '../../lib/local-mode';
import { useCanvasStore } from '../../stores/canvas-store';
import { RUN_MODE } from '../../stores/execution-store';
import { useHistoryStore } from '../../stores/history-store';
import { useProjectStore } from '../../stores/project-store';
import { AgentButton } from '../agent/AgentButton';
import { ExportDialog } from '../dialogs/ExportDialog';

import { QuotaBar } from './QuotaBar';
import { SaveToProject } from './SaveToProject';

// ============================================================
//  Props
// ============================================================

interface CanvasToolbarProps {
  className?: string;
  onOpenSettings?: () => void;
}

// ============================================================
//  CanvasToolbar Component
// ============================================================

export const CanvasToolbar = ({ className = '', onOpenSettings }: CanvasToolbarProps) => {
  const nodes = useCanvasStore((s) => s.nodes);
  const canUndo = useHistoryStore((s) => s.canUndo);
  const canRedo = useHistoryStore((s) => s.canRedo);
  const isDirty = useProjectStore((s) => s.isDirty);
  const lastSavedAt = useProjectStore((s) => s.lastSavedAt);
  const projectName = useProjectStore((s) => s.projectName);
  const setProjectName = useProjectStore((s) => s.setProjectName);
  const saveProject = useProjectStore((s) => s.saveProject);
  const saveAsProject = useProjectStore((s) => s.saveAsProject);
  const { handleUndo, handleRedo } = useUndoRedo();
  const { isRunning, runPipeline, stopPipeline } = useExecution();
  const [exportOpen, setExportOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(projectName);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const handleNameClick = useCallback(() => {
    setNameDraft(projectName);
    setEditingName(true);
  }, [projectName]);

  const handleNameCommit = useCallback(() => {
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== projectName) {
      setProjectName(trimmed);
    }
    setEditingName(false);
  }, [nameDraft, projectName, setProjectName]);

  const handleNameKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        handleNameCommit();
      } else if (e.key === 'Escape') {
        setEditingName(false);
      }
    },
    [handleNameCommit],
  );

  useEffect(() => {
    if (editingName && nameInputRef.current) {
      nameInputRef.current.focus();
      nameInputRef.current.select();
    }
  }, [editingName]);

  const createNewProject = useProjectStore((s) => s.createNewProject);

  const handleNew = useCallback(() => {
    // Auto-save current work before creating new
    saveProject();
    createNewProject();
  }, [saveProject, createNewProject]);

  const handleSave = useCallback(() => {
    saveProject();
  }, [saveProject]);

  const handleSaveAs = useCallback(() => {
    const newName = window.prompt('Save project as:', `${projectName} (copy)`);
    if (newName?.trim()) {
      saveAsProject(newName.trim());
    }
  }, [projectName, saveAsProject]);

  const handleRunClick = useCallback(() => {
    if (isRunning) {
      stopPipeline();
    } else {
      runPipeline(RUN_MODE.ALL);
    }
  }, [isRunning, runPipeline, stopPipeline]);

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
        {editingName ? (
          <input
            ref={nameInputRef}
            type="text"
            value={nameDraft}
            onChange={(e) => {
              setNameDraft(e.target.value);
            }}
            onBlur={handleNameCommit}
            onKeyDown={handleNameKeyDown}
            className="rounded border border-accent bg-surface px-1 text-xs text-primary outline-none"
            style={{ width: `${String(Math.max(nameDraft.length, 8))}ch` }}
          />
        ) : (
          <button
            type="button"
            onClick={handleNameClick}
            className="cursor-text rounded px-1 text-xs text-secondary hover:bg-surface-secondary hover:text-primary"
            title="Click to rename pipeline"
          >
            {projectName}
          </button>
        )}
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
        <button
          type="button"
          onClick={handleSaveAs}
          className="rounded-md bg-surface-secondary px-2 py-1 text-xs text-secondary hover:bg-surface-tertiary"
          title="Save a copy with a new name"
        >
          Save As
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
              className={`flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium text-white transition-colors disabled:opacity-50 ${
                isRunning ? 'bg-red-600 hover:bg-red-700' : 'bg-green-600 hover:bg-green-700'
              }`}
              title={isRunning ? 'Stop execution' : 'Run pipeline'}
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
          </div>
        </div>
        <button
          type="button"
          onClick={handleExportOpen}
          disabled={nodes.length === 0}
          className="rounded-md bg-surface-secondary px-2 py-1 text-xs text-secondary hover:bg-surface-tertiary disabled:opacity-50"
        >
          Export
        </button>
        {/* Local mode: the server serves an open project folder, and the pipeline can be
            saved into it. The code canvas of that project is one link away. */}
        {isLocalMode() && (
          <>
            <SaveToProject />
            <a
              href="#/code/project%3A."
              className="rounded-md bg-surface-secondary px-2 py-1 text-xs text-secondary hover:bg-surface-tertiary"
              title="Back to the code of the open project"
            >
              Code canvas
            </a>
          </>
        )}
        <AgentButton />
        <QuotaBar />
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="rounded-md bg-surface-secondary p-1.5 text-secondary hover:bg-surface-tertiary hover:text-primary"
            title="Settings"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </button>
        )}
      </div>

      {/* Export Dialog */}
      <ExportDialog open={exportOpen} onClose={handleExportClose} />
    </div>
  );
};
