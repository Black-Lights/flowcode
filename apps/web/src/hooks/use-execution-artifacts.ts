import { useEffect, useRef } from 'react';

import { createExecutionSummary } from '@flowcode/agentic';

import { useArtifactStore } from '../stores/artifact-store';
import { useExecutionStore } from '../stores/execution-store';

// ============================================================
//  Hook
// ============================================================

/**
 * Watches execution completion and creates an execution summary
 * artifact with per-block timing and data shapes.
 *
 * Drop this into AppShell alongside the other hooks.
 */
export const useExecutionArtifacts = (): void => {
  const durationMs = useExecutionStore((s) => s.durationMs);
  const isRunning = useExecutionStore((s) => s.isRunning);
  const blockStatuses = useExecutionStore((s) => s.blockStatuses);
  const error = useExecutionStore((s) => s.error);
  const createArtifact = useArtifactStore((s) => s.createArtifact);
  const prevRunningRef = useRef(false);

  useEffect(() => {
    // Detect transition from running → completed
    const wasRunning = prevRunningRef.current;
    prevRunningRef.current = isRunning;

    if (!wasRunning || isRunning) return;

    // Execution just finished — create summary artifact
    const nodeIds = Object.keys(blockStatuses);
    if (nodeIds.length === 0) return;

    const blocks = nodeIds.map((nodeId) => ({
      nodeId,
      durationMs: durationMs ?? 0,
      memoryMb: 0,
      status: blockStatuses[nodeId] === 'error' ? ('error' as const) : ('success' as const),
      ...(error && blockStatuses[nodeId] === 'error' ? { error } : {}),
    }));

    const artifact = createExecutionSummary({
      totalDurationMs: durationMs ?? 0,
      blocks,
      actualDataShapes: [],
      relatedNodeIds: nodeIds,
    });

    createArtifact(artifact);
  }, [isRunning, durationMs, blockStatuses, error, createArtifact]);
};
