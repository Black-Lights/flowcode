import { useCallback } from 'react';

import type { ConfidenceScoreArtifact } from '@flowcode/types';

import { getConfidenceBadgeColor } from '../../lib/confidence-colors';

// ============================================================
//  Badge Colour Map
// ============================================================

const BADGE_COLORS = {
  green: 'border-l-emerald-500 bg-emerald-500/10',
  yellow: 'border-l-amber-500 bg-amber-500/10',
  red: 'border-l-red-500 bg-red-500/10',
} as const;

const SCORE_LABEL_COLORS = {
  green: 'text-emerald-600',
  yellow: 'text-amber-600',
  red: 'text-red-600',
} as const;

// ============================================================
//  Props
// ============================================================

interface ConfidenceScoreCardProps {
  readonly artifact: ConfidenceScoreArtifact;
  readonly selected: boolean;
  readonly onSelect: (id: string) => void;
}

// ============================================================
//  Component
// ============================================================

export const ConfidenceScoreCard = ({ artifact, selected, onSelect }: ConfidenceScoreCardProps) => {
  const { score, factors } = artifact.data;
  const color = getConfidenceBadgeColor(score);

  const handleClick = useCallback(() => {
    onSelect(artifact.id);
  }, [artifact.id, onSelect]);

  return (
    <button
      type="button"
      className={`w-full rounded-lg border-l-4 p-3 text-left text-sm transition-colors ${BADGE_COLORS[color]} ${
        selected ? 'ring-2 ring-accent-primary' : ''
      }`}
      onClick={handleClick}
    >
      <div className="flex items-center justify-between">
        <span className="font-medium text-primary">Confidence Score</span>
        <span className={`text-lg font-bold ${SCORE_LABEL_COLORS[color]}`}>{String(score)}%</span>
      </div>
      {factors.length > 0 && (
        <ul className="mt-2 space-y-1">
          {factors.map((f) => (
            <li key={f.factor} className="flex items-center gap-1 text-xs text-secondary">
              <span>{f.impact === 'positive' ? '＋' : '−'}</span>
              <span>{f.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </button>
  );
};
