import type { ValidationLevel } from '@flowcode/types';

const LEVEL_STYLES: Record<ValidationLevel, { icon: string; colorClass: string }> = {
  ok: { icon: '✓', colorClass: 'text-[var(--color-accent-green)]' },
  warning: { icon: '⚠', colorClass: 'text-[var(--color-accent-orange)]' },
  error: { icon: '✕', colorClass: 'text-[var(--color-accent-red)]' },
};

interface ValidationReportProps {
  level: ValidationLevel;
  message: string;
  reasoning?: string;
  suggestedFix?: string;
  onFix?: () => void;
  className?: string;
}

export const ValidationReport = ({
  level,
  message,
  reasoning,
  suggestedFix,
  onFix,
  className = '',
}: ValidationReportProps) => {
  const style = LEVEL_STYLES[level];

  return (
    <div
      className={`rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3 ${className}`}
    >
      <div className="flex items-center gap-2">
        <span className={`text-lg ${style.colorClass}`}>{style.icon}</span>
        <span className="text-sm font-medium text-[var(--color-text-primary)]">{message}</span>
      </div>

      {reasoning ? (
        <p className="mt-1 text-xs text-[var(--color-text-secondary)]">{reasoning}</p>
      ) : null}

      {suggestedFix ? (
        <div className="mt-2 flex items-center justify-between rounded bg-[var(--color-bg-elevated)] px-2 py-1">
          <span className="text-xs text-[var(--color-text-secondary)]">{suggestedFix}</span>
          {onFix ? (
            <button
              type="button"
              className="ml-2 rounded px-2 py-0.5 text-xs font-medium text-[var(--color-accent-blue)] hover:bg-[var(--color-bg-surface)]"
              onClick={onFix}
            >
              Fix it
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
