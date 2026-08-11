// apps/web/src/components/agent/AgentProgressOverlay.tsx
//
// Overlay that shows during agent execution — current step,
// completion percentage, and a live status indicator.

import { useCallback, useMemo } from 'react';

import type { AgentPlanStep } from '../../stores/agent-store';
import { useAgentStore } from '../../stores/agent-store';

// ============================================================
//  Props
// ============================================================

interface AgentProgressOverlayProps {
  readonly steps: readonly AgentPlanStep[];
  readonly completedStepIds: readonly string[];
  readonly currentStepId: string | null;
  readonly onCancel?: () => void;
}

// ============================================================
//  Component
// ============================================================

export const AgentProgressOverlay = ({
  steps,
  completedStepIds,
  currentStepId,
  onCancel,
}: AgentProgressOverlayProps) => {
  const executionStatus = useAgentStore((s) => s.executionStatus);
  const isRunning = executionStatus === 'running';
  const isFailed = executionStatus === 'failed';
  const isCompleted = executionStatus === 'completed';

  const totalSteps = steps.length;
  const completedCount = completedStepIds.length;

  const progressPercent = useMemo(
    () => (totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0),
    [completedCount, totalSteps],
  );

  const currentStep = useMemo(
    () => steps.find((s) => s.id === currentStepId) ?? null,
    [steps, currentStepId],
  );

  const handleCancel = useCallback(() => {
    onCancel?.();
  }, [onCancel]);

  if (!isRunning && !isFailed && !isCompleted) return null;

  return (
    <div
      className="fixed bottom-6 left-1/2 z-40 -translate-x-1/2"
      data-testid="agent-progress-overlay"
    >
      <div className="pointer-events-auto rounded-lg border border-default bg-surface px-5 py-3 shadow-xl">
        {/* Status line */}
        <div className="flex items-center gap-3">
          {isRunning && (
            <div
              className="h-2.5 w-2.5 animate-pulse rounded-full bg-accent-primary"
              data-testid="progress-running-indicator"
            />
          )}
          {isCompleted && (
            <div
              className="h-2.5 w-2.5 rounded-full bg-success"
              data-testid="progress-completed-indicator"
            />
          )}
          {isFailed && (
            <div
              className="h-2.5 w-2.5 rounded-full bg-danger"
              data-testid="progress-failed-indicator"
            />
          )}

          <span className="text-sm font-medium text-primary" data-testid="progress-status-text">
            {isRunning && `Building pipeline... ${String(progressPercent)}%`}
            {isCompleted && 'Pipeline complete'}
            {isFailed && 'Pipeline failed'}
          </span>
        </div>

        {/* Current step */}
        {isRunning && currentStep && (
          <p className="mt-1 text-xs text-secondary" data-testid="progress-current-step">
            Step {completedCount + 1}/{totalSteps}: {currentStep.description}
          </p>
        )}

        {/* Mini progress bar + stop button */}
        {isRunning && (
          <div className="mt-2 flex items-center gap-3">
            <div className="h-1 w-48 overflow-hidden rounded-full bg-surface-tertiary">
              <div
                className="h-full rounded-full bg-accent-primary transition-all duration-300"
                data-testid="progress-bar-fill"
                style={{ width: `${String(progressPercent)}%` }}
              />
            </div>
            {onCancel && (
              <button
                type="button"
                className="shrink-0 rounded-md border border-danger/30 bg-danger/10 px-2 py-0.5 text-xs font-medium text-danger transition-colors hover:bg-danger/20"
                data-testid="progress-stop-btn"
                onClick={handleCancel}
              >
                Stop
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
