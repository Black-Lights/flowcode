import type { PlanStep } from '@flowcode/types';

const STATUS_ICONS: Record<PlanStep['status'], string> = {
  pending: '○',
  'in-progress': '◑',
  completed: '●',
  failed: '✕',
};

const STATUS_CLASSES: Record<PlanStep['status'], string> = {
  pending: 'text-[var(--color-text-muted)]',
  'in-progress': 'text-[var(--color-accent-blue)]',
  completed: 'text-[var(--color-accent-green)]',
  failed: 'text-[var(--color-accent-red)]',
};

interface PlanViewerProps {
  steps: PlanStep[];
  reasoning?: string;
  className?: string;
}

export const PlanViewer = ({ steps, reasoning, className = '' }: PlanViewerProps) => {
  const completedCount = steps.filter((s) => s.status === 'completed').length;

  return (
    <div className={`space-y-2 ${className}`}>
      {reasoning ? (
        <p className="text-xs text-[var(--color-text-secondary)] italic">{reasoning}</p>
      ) : null}

      <div className="text-xs text-[var(--color-text-muted)]">
        {completedCount}/{steps.length} steps completed
      </div>

      <ol className="space-y-1">
        {steps.map((step) => (
          <li key={step.stepNumber} className="flex items-start gap-2 text-sm">
            <span className={`mt-0.5 ${STATUS_CLASSES[step.status]}`}>
              {STATUS_ICONS[step.status]}
            </span>
            <div className="flex-1">
              <span className="text-[var(--color-text-primary)]">{step.description}</span>
              <span className="ml-1 text-xs text-[var(--color-text-muted)]">({step.toolName})</span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
};
