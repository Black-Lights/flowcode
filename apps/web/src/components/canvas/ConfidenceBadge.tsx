import { getConfidenceBadgeColor } from '../../lib/confidence-colors';

// ============================================================
//  Props
// ============================================================

interface ConfidenceBadgeProps {
  readonly score: number;
  readonly source: 'static' | 'cache' | 'ai-generated';
}

// ============================================================
//  Colour Map
// ============================================================

const BADGE_COLORS = {
  green: 'bg-emerald-500 text-white',
  yellow: 'bg-amber-400 text-gray-900',
  red: 'bg-red-500 text-white',
} as const;

// ============================================================
//  Component
// ============================================================

export const ConfidenceBadge = ({ score, source }: ConfidenceBadgeProps) => {
  const color = getConfidenceBadgeColor(score);

  return (
    <div
      className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${BADGE_COLORS[color]}`}
      title={`AI Confidence: ${String(score)}% (${source})`}
    >
      <span>{score}%</span>
    </div>
  );
};
