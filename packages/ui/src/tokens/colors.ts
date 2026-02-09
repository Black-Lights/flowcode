/**
 * Semantic color tokens for the FlowCode design system.
 * Maps semantic names to CSS custom properties.
 * Actual values defined in Tailwind config.
 */
export const SEMANTIC_COLORS = {
  PRIMARY: 'var(--color-primary)',
  SECONDARY: 'var(--color-secondary)',
  SURFACE: 'var(--color-surface)',
  SURFACE_ELEVATED: 'var(--color-surface-elevated)',
  BORDER: 'var(--color-border)',
  TEXT_PRIMARY: 'var(--color-text-primary)',
  TEXT_SECONDARY: 'var(--color-text-secondary)',
  TEXT_MUTED: 'var(--color-text-muted)',
  SUCCESS: 'var(--color-success)',
  WARNING: 'var(--color-warning)',
  ERROR: 'var(--color-error)',
  INFO: 'var(--color-info)',
} as const;

export type SemanticColor = (typeof SEMANTIC_COLORS)[keyof typeof SEMANTIC_COLORS];
