interface ConfidenceBadgeProps {
  score: number;
  className?: string;
}

/**
 * Displays a color-coded confidence score badge.
 * Green >= 80, Yellow 50-79, Red < 50.
 */
export const ConfidenceBadge = ({ score, className = '' }: ConfidenceBadgeProps) => {
  const colorClass =
    score >= 80
      ? 'bg-green-100 text-green-800'
      : score >= 50
        ? 'bg-yellow-100 text-yellow-800'
        : 'bg-red-100 text-red-800';

  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${colorClass} ${className}`}
      title={`Confidence: ${String(score)}%`}
    >
      {String(score)}%
    </span>
  );
};
