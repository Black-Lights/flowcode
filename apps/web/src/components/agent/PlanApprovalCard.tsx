// apps/web/src/components/agent/PlanApprovalCard.tsx

import { useCallback, useMemo } from 'react';

import type { AgentPlan, AutonomyLevel } from '../../stores/agent-store';
import { AUTONOMY_LEVEL, useAgentStore } from '../../stores/agent-store';

import { PlanStepList } from './PlanStepList';

// ============================================================
//  Props
// ============================================================

interface PlanApprovalCardProps {
  readonly plan: AgentPlan;
  readonly autonomyLevel: AutonomyLevel;
  readonly completedStepIds: readonly string[];
  readonly currentStepId: string | null;
  readonly onApprove: () => void;
  readonly onModify: () => void;
  readonly onCancel: () => void;
}

// ============================================================
//  Component
// ============================================================

export const PlanApprovalCard = ({
  plan,
  autonomyLevel,
  completedStepIds,
  currentStepId,
  onApprove,
  onModify,
  onCancel,
}: PlanApprovalCardProps) => {
  // ── Derived state ────────────────────────────────────────
  const planStatus = useAgentStore((s) => s.planStatus);
  const executionStatus = useAgentStore((s) => s.executionStatus);

  const isPendingApproval = planStatus === 'pending-approval';
  const isExecuting = executionStatus === 'running';
  const isCompleted = executionStatus === 'completed';

  const showActions = isPendingApproval && autonomyLevel !== AUTONOMY_LEVEL.FULL_AUTO;

  const completedCount = completedStepIds.length;
  const totalSteps = plan.steps.length;

  const progressPercent = useMemo(
    () => (totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0),
    [completedCount, totalSteps],
  );

  // ── Callbacks ────────────────────────────────────────────
  const handleApprove = useCallback(() => {
    onApprove();
  }, [onApprove]);

  const handleModify = useCallback(() => {
    onModify();
  }, [onModify]);

  const handleCancel = useCallback(() => {
    onCancel();
  }, [onCancel]);

  // ── Render ───────────────────────────────────────────────
  return (
    <div
      className="rounded-lg border border-default bg-surface p-4 shadow-lg"
      data-testid="plan-approval-card"
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-primary">PLAN: {plan.goal}</h3>
        {isExecuting && (
          <span className="text-xs font-medium text-accent-primary" data-testid="plan-progress">
            {progressPercent}%
          </span>
        )}
        {isCompleted && (
          <span className="text-xs font-medium text-success" data-testid="plan-completed-badge">
            Completed
          </span>
        )}
      </div>

      {/* Reasoning */}
      {plan.reasoning && (
        <p className="mb-3 text-xs text-secondary" data-testid="plan-reasoning">
          {plan.reasoning}
        </p>
      )}

      {/* Step list */}
      <div className="mb-3">
        <PlanStepList
          steps={plan.steps}
          completedStepIds={completedStepIds}
          currentStepId={currentStepId}
        />
      </div>

      {/* Estimates */}
      <div className="mb-3 flex gap-4 border-t border-default pt-2 text-xs text-secondary">
        <span data-testid="plan-estimated-blocks">{plan.estimatedBlocks} blocks</span>
        <span data-testid="plan-estimated-connections">
          {plan.estimatedConnections} connections
        </span>
        <span data-testid="plan-estimated-credits">{plan.estimatedCredits} credits</span>
      </div>

      {/* Progress bar (visible during execution) */}
      {isExecuting && (
        <div className="mb-3" data-testid="plan-progress-bar">
          <div className="h-1 w-full overflow-hidden rounded-full bg-surface-tertiary">
            <div
              className="h-full rounded-full bg-accent-primary transition-all duration-300"
              style={{ width: `${String(progressPercent)}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-secondary">
            Step {completedCount}/{totalSteps} — {currentStepId ? 'Executing...' : 'Waiting...'}
          </p>
        </div>
      )}

      {/* Action buttons */}
      {showActions && (
        <div className="flex gap-2 border-t border-default pt-3" data-testid="plan-actions">
          <button
            type="button"
            className="rounded-md bg-accent-primary px-3 py-1.5 text-xs font-medium text-on-accent transition-colors hover:opacity-90"
            data-testid="plan-approve-btn"
            onClick={handleApprove}
          >
            Approve &amp; Build
          </button>
          <button
            type="button"
            className="rounded-md border border-default bg-surface-secondary px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-surface-tertiary"
            data-testid="plan-modify-btn"
            onClick={handleModify}
          >
            Modify Plan
          </button>
          <button
            type="button"
            className="rounded-md border border-default bg-surface-secondary px-3 py-1.5 text-xs font-medium text-danger transition-colors hover:bg-surface-tertiary"
            data-testid="plan-cancel-btn"
            onClick={handleCancel}
          >
            Cancel
          </button>
        </div>
      )}

      {/* Autonomy note */}
      {autonomyLevel === AUTONOMY_LEVEL.FULL_AUTO && isPendingApproval && (
        <p className="mt-2 text-xs text-tertiary" data-testid="plan-auto-note">
          Auto-executing (Full Auto mode)
        </p>
      )}

      {autonomyLevel === AUTONOMY_LEVEL.MANUAL_WITH_SUGGESTIONS && (
        <p className="mt-2 text-xs text-tertiary" data-testid="plan-manual-note">
          Suggestion only — build manually using the steps above.
        </p>
      )}
    </div>
  );
};
