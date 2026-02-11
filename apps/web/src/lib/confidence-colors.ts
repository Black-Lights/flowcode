// ============================================================
//  Confidence badge colour helper (browser-safe copy)
// ============================================================
//
//  Mirrored from @flowcode/agentic/src/artifacts/confidence-score.ts
//  so browser code never imports the server-side agentic barrel.

type BadgeColor = 'green' | 'yellow' | 'red';

/**
 * Returns the badge colour for a confidence score.
 * - >= 80 → green  (high confidence)
 * - >= 50 → yellow (medium)
 * - <  50 → red    (low — prompt user to verify)
 */
export const getConfidenceBadgeColor = (score: number): BadgeColor => {
  if (score >= 80) return 'green';
  if (score >= 50) return 'yellow';
  return 'red';
};
