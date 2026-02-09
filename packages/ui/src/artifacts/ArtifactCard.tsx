import { useState, useCallback, type ReactNode } from 'react';

import type { ArtifactType } from '@flowcode/types';

const TYPE_LABELS: Record<ArtifactType, string> = {
  plan: 'Plan',
  'validation-report': 'Validation',
  'data-shape': 'Data Shape',
  'code-preview': 'Code Preview',
  'execution-summary': 'Execution',
  'confidence-score': 'Confidence',
};

interface ArtifactCardProps {
  type: ArtifactType;
  timestamp: string;
  children: ReactNode;
  defaultExpanded?: boolean;
  className?: string;
}

export const ArtifactCard = ({
  type,
  timestamp,
  children,
  defaultExpanded = false,
  className = '',
}: ArtifactCardProps) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const handleToggle = useCallback(() => {
    setExpanded((prev) => !prev);
  }, []);

  const formattedTime = new Date(timestamp).toLocaleTimeString();

  return (
    <div
      className={`rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] ${className}`}
    >
      <button
        type="button"
        className="flex w-full items-center justify-between px-3 py-2 text-left text-sm"
        onClick={handleToggle}
      >
        <span className="font-medium text-[var(--color-text-primary)]">{TYPE_LABELS[type]}</span>
        <span className="text-xs text-[var(--color-text-muted)]">
          {formattedTime} {expanded ? '▲' : '▼'}
        </span>
      </button>
      {expanded ? (
        <div className="border-t border-[var(--color-border-default)] px-3 py-2">{children}</div>
      ) : null}
    </div>
  );
};
