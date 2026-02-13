// apps/web/src/hooks/use-pipeline-refinement.ts
//
// Hook for sending follow-up refinement commands that modify
// an existing pipeline in-place instead of rebuilding it.

import { useCallback, useState } from 'react';

import type { RefinementPlan } from '@flowcode/agentic';

import { useAgentStore } from '../stores/agent-store';
import { useCanvasStore } from '../stores/canvas-store';

// ============================================================
//  Types
// ============================================================

interface UsePipelineRefinementResult {
  /** Send a refinement command to the agent backend. */
  readonly refine: (command: string) => void;
  /** Whether a refinement request is currently in progress. */
  readonly isRefining: boolean;
  /** The latest refinement plan received (null if none). */
  readonly refinementPlan: RefinementPlan | null;
  /** Error message from the last refinement attempt (null if none). */
  readonly error: string | null;
}

// ============================================================
//  Constants
// ============================================================

const API_BASE = '/api/v1';

// ============================================================
//  Hook
// ============================================================

/**
 * Provides a `refine()` callback that sends a follow-up NL command
 * to the agent backend. The backend creates a refinement plan
 * (patch operations) that modifies the pipeline in-place.
 *
 * Uses the existing agent session when available, otherwise starts a
 * new session with the refinement goal.
 */
export const usePipelineRefinement = (): UsePipelineRefinementResult => {
  const [isRefining, setIsRefining] = useState(false);
  const [refinementPlan, setRefinementPlan] = useState<RefinementPlan | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Store selectors
  const goal = useAgentStore((s) => s.goal);
  const sessionId = useAgentStore((s) => s.sessionId);
  const startSession = useAgentStore((s) => s.startSession);
  const setPlanStatus = useAgentStore((s) => s.setPlanStatus);
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);

  const refine = useCallback(
    (command: string) => {
      const trimmed = command.trim();
      if (trimmed.length === 0) {
        setError('Refinement command cannot be empty');
        return;
      }

      setIsRefining(true);
      setError(null);
      setRefinementPlan(null);

      // Start a new agent session for the refinement if none is active
      if (!sessionId) {
        startSession(trimmed);
      }

      setPlanStatus('generating');

      // POST to the agent refine endpoint
      fetch(`${API_BASE}/agent/refine`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          nodes,
          edges,
          originalGoal: goal,
          refinementGoal: trimmed,
        }),
      })
        .then(async (res) => {
          if (!res.ok) {
            const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
            const errorObj =
              typeof body.error === 'object' && body.error !== null
                ? (body.error as Record<string, unknown>)
                : null;
            const message =
              errorObj && typeof errorObj.message === 'string'
                ? errorObj.message
                : 'Refinement failed';
            throw new Error(message);
          }
          return res.json() as Promise<{ success: boolean; data: RefinementPlan }>;
        })
        .then((result) => {
          setRefinementPlan(result.data);
          setPlanStatus('pending-approval');
        })
        .catch((err: unknown) => {
          const message = err instanceof Error ? err.message : 'Unknown refinement error';
          setError(message);
          setPlanStatus('none');
        })
        .finally(() => {
          setIsRefining(false);
        });
    },
    [sessionId, nodes, edges, goal, startSession, setPlanStatus],
  );

  return { refine, isRefining, refinementPlan, error };
};
