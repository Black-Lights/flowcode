import { useCallback } from 'react';

import type { ValidationReportArtifact } from '@flowcode/types';

// ============================================================
//  Level Style Maps
// ============================================================

const LEVEL_STYLES = {
  ok: 'border-l-emerald-500 bg-emerald-500/10',
  warning: 'border-l-amber-500 bg-amber-500/10',
  error: 'border-l-red-500 bg-red-500/10',
} as const;

const LEVEL_ICONS = {
  ok: '✓',
  warning: '⚠',
  error: '✕',
} as const;

// ============================================================
//  Props
// ============================================================

interface ValidationReportCardProps {
  readonly artifact: ValidationReportArtifact;
  readonly selected: boolean;
  readonly onSelect: (id: string) => void;
}

// ============================================================
//  Component
// ============================================================

export const ValidationReportCard = ({
  artifact,
  selected,
  onSelect,
}: ValidationReportCardProps) => {
  const { level, message, suggestedFix } = artifact.data;

  const handleClick = useCallback(() => {
    onSelect(artifact.id);
  }, [artifact.id, onSelect]);

  return (
    <button
      type="button"
      className={`w-full rounded-lg border-l-4 p-3 text-left text-sm transition-colors ${LEVEL_STYLES[level]} ${
        selected ? 'ring-2 ring-accent-primary' : ''
      }`}
      onClick={handleClick}
    >
      <div className="flex items-center gap-2 font-medium text-primary">
        <span>{LEVEL_ICONS[level]}</span>
        <span>Connection Validation</span>
      </div>
      <p className="mt-1 text-secondary">{message}</p>
      {suggestedFix && (
        <p className="mt-2 text-xs text-accent-primary">Suggested fix: {suggestedFix}</p>
      )}
    </button>
  );
};
