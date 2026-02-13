import { useCallback, useEffect } from 'react';

import { useQuotaStore } from '../../stores/quota-store';

// ============================================================
//  Constants
// ============================================================

const REFRESH_INTERVAL_MS = 60_000;
const NEAR_LIMIT_THRESHOLD = 80;
const OVER_LIMIT_THRESHOLD = 100;

// ============================================================
//  Props
// ============================================================

interface QuotaBarProps {
  readonly className?: string;
}

// ============================================================
//  QuotaBar Component
// ============================================================

export const QuotaBar = ({ className = '' }: QuotaBarProps) => {
  const creditsUsed = useQuotaStore((s) => s.creditsUsed);
  const creditsLimit = useQuotaStore((s) => s.creditsLimit);
  const tier = useQuotaStore((s) => s.tier);
  const error = useQuotaStore((s) => s.error);
  const fetchCredits = useQuotaStore((s) => s.fetchCredits);

  const handleRetry = useCallback(() => {
    void fetchCredits();
  }, [fetchCredits]);

  useEffect(() => {
    void fetchCredits();
    const interval = setInterval(() => {
      void fetchCredits();
    }, REFRESH_INTERVAL_MS);
    return () => {
      clearInterval(interval);
    };
  }, [fetchCredits]);

  // Error state — show retry button
  if (error) {
    return (
      <div className={`flex items-center gap-1 text-xs ${className}`}>
        <span className="text-red-400">Quota unavailable</span>
        <button type="button" onClick={handleRetry} className="text-accent-primary hover:underline">
          Retry
        </button>
      </div>
    );
  }

  const percentage = creditsLimit > 0 ? Math.min((creditsUsed / creditsLimit) * 100, 100) : 0;
  const isNearLimit = percentage >= NEAR_LIMIT_THRESHOLD;
  const isOverLimit = percentage >= OVER_LIMIT_THRESHOLD;

  const barColor = isOverLimit ? 'bg-red-500' : isNearLimit ? 'bg-amber-400' : 'bg-emerald-500';

  const tierLabel = tier.charAt(0).toUpperCase() + tier.slice(1);

  return (
    <div className={`flex items-center gap-2 text-xs ${className}`} title={`${tierLabel} tier`}>
      <span className="text-secondary">
        {creditsUsed} / {creditsLimit} credits used ({tierLabel})
      </span>
      <div className="h-1.5 w-20 rounded-full bg-surface-secondary">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${String(percentage)}%` }}
        />
      </div>
      {isNearLimit && !isOverLimit && (
        <a href="/settings" className="text-accent-primary hover:underline">
          Upgrade →
        </a>
      )}
      {isOverLimit && (
        <a href="/settings" className="text-red-400 hover:underline">
          Upgrade →
        </a>
      )}
    </div>
  );
};
