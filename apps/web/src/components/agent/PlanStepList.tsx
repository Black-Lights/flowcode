// apps/web/src/components/agent/PlanStepList.tsx

import { useCallback } from 'react';

import type { AgentPlanStep } from '../../stores/agent-store';

// ============================================================
//  Step status icon mapping
// ============================================================

const STEP_ICON: Record<string, string> = {
  pending: '○',
  'in-progress': '◉',
  completed: '✓',
  failed: '✗',
};

const STEP_STATUS_CLASS: Record<string, string> = {
  pending: 'text-tertiary',
  'in-progress': 'text-accent-primary animate-pulse',
  completed: 'text-success',
  failed: 'text-danger',
};

// ============================================================
//  Props
// ============================================================

interface PlanStepListProps {
  readonly steps: readonly AgentPlanStep[];
  readonly completedStepIds: readonly string[];
  readonly currentStepId: string | null;
}

// ============================================================
//  Component
// ============================================================

export const PlanStepList = ({ steps, completedStepIds, currentStepId }: PlanStepListProps) => {
  const getStepStatus = useCallback(
    (step: AgentPlanStep): string => {
      if (completedStepIds.includes(step.id)) return 'completed';
      if (currentStepId === step.id) return 'in-progress';
      return 'pending';
    },
    [completedStepIds, currentStepId],
  );

  return (
    <ol className="space-y-1.5" data-testid="plan-step-list">
      {steps.map((step) => {
        const status = getStepStatus(step);
        const icon = STEP_ICON[status] ?? '○';
        const statusClass = STEP_STATUS_CLASS[status] ?? 'text-tertiary';

        return (
          <li
            key={step.id}
            className="flex items-start gap-2 text-sm"
            data-testid={`plan-step-${step.id}`}
            data-status={status}
          >
            <span className={`mt-0.5 flex-shrink-0 font-mono ${statusClass}`}>{icon}</span>
            <span className="text-primary">
              <span className="text-secondary">{step.order}.</span> {step.description}
              <span className="ml-1.5 text-xs text-tertiary">({step.toolName})</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
};
