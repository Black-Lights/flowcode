// apps/web/src/components/agent/PipelinePreview.tsx
//
// After the agent finishes building a pipeline, this component
// renders a confirmation bar so the user can finalize, undo, or
// switch to manual editing.

import { useCallback } from 'react';

import { useAgentStore } from '../../stores/agent-store';
import { useCanvasStore } from '../../stores/canvas-store';

// ============================================================
//  Props
// ============================================================

interface PipelinePreviewProps {
  /** IDs of nodes created by the agent during this session. */
  readonly streamedBlocks: readonly string[];
  /** Called after user confirms the pipeline. */
  readonly onConfirm?: () => void;
  /** Called after user undoes all agent changes. */
  readonly onUndoAll?: () => void;
  /** Called after user chooses to manually edit. */
  readonly onMakeChanges?: () => void;
}

// ============================================================
//  Component
// ============================================================

export const PipelinePreview = ({
  streamedBlocks,
  onConfirm,
  onUndoAll,
  onMakeChanges,
}: PipelinePreviewProps) => {
  const executionStatus = useAgentStore((s) => s.executionStatus);
  const reset = useAgentStore((s) => s.reset);
  const removeNode = useCanvasStore((s) => s.removeNode);
  const removeEdge = useCanvasStore((s) => s.removeEdge);
  const edges = useCanvasStore((s) => s.edges);

  const isCompleted = executionStatus === 'completed';

  // ─── Handlers ─────────────────────────────────────────────

  /** Confirm: finalize the pipeline (remove preview state, reset agent). */
  const handleConfirm = useCallback(() => {
    reset();
    onConfirm?.();
  }, [reset, onConfirm]);

  /** Undo All: remove every edge/node the agent created, then reset session. */
  const handleUndoAll = useCallback(() => {
    // Remove edges first (connected to streamed blocks)
    const agentNodeIds = new Set(streamedBlocks);
    for (const edge of edges) {
      if (agentNodeIds.has(edge.source) || agentNodeIds.has(edge.target)) {
        removeEdge(edge.id);
      }
    }

    // Then remove the nodes themselves
    for (const nodeId of streamedBlocks) {
      removeNode(nodeId);
    }

    reset();
    onUndoAll?.();
  }, [streamedBlocks, edges, removeEdge, removeNode, reset, onUndoAll]);

  /** Make Changes: keep blocks on canvas, allow manual editing. */
  const handleMakeChanges = useCallback(() => {
    reset();
    onMakeChanges?.();
  }, [reset, onMakeChanges]);

  if (!isCompleted || streamedBlocks.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2"
      data-testid="pipeline-preview"
    >
      <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-default bg-surface px-5 py-3 shadow-xl">
        <span className="text-sm text-secondary" data-testid="preview-info">
          Pipeline ready — {String(streamedBlocks.length)} block
          {streamedBlocks.length !== 1 ? 's' : ''} created
        </span>

        <button
          className="rounded-md bg-accent-primary px-4 py-1.5 text-sm font-medium text-on-accent transition-colors hover:opacity-90"
          data-testid="preview-confirm-btn"
          onClick={handleConfirm}
          type="button"
        >
          Confirm Pipeline
        </button>

        <button
          className="rounded-md border border-danger bg-transparent px-4 py-1.5 text-sm font-medium text-danger transition-colors hover:bg-danger hover:text-on-accent"
          data-testid="preview-undo-btn"
          onClick={handleUndoAll}
          type="button"
        >
          Undo All
        </button>

        <button
          className="rounded-md border border-default bg-transparent px-4 py-1.5 text-sm font-medium text-primary transition-colors hover:bg-surface-secondary"
          data-testid="preview-make-changes-btn"
          onClick={handleMakeChanges}
          type="button"
        >
          Make Changes
        </button>
      </div>
    </div>
  );
};
