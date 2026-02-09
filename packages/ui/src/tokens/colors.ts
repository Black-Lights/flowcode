/**
 * Semantic color tokens for the FlowCode design system.
 * Maps semantic names to CSS custom properties.
 * Actual values defined in theme.css.
 */
export const SEMANTIC_COLORS = {
  BG_PRIMARY: 'var(--color-bg-primary)',
  BG_SURFACE: 'var(--color-bg-surface)',
  BG_ELEVATED: 'var(--color-bg-elevated)',

  TEXT_PRIMARY: 'var(--color-text-primary)',
  TEXT_SECONDARY: 'var(--color-text-secondary)',
  TEXT_MUTED: 'var(--color-text-muted)',

  BORDER_DEFAULT: 'var(--color-border-default)',
  BORDER_FOCUS: 'var(--color-border-focus)',

  ACCENT_BLUE: 'var(--color-accent-blue)',
  ACCENT_GREEN: 'var(--color-accent-green)',
  ACCENT_ORANGE: 'var(--color-accent-orange)',
  ACCENT_RED: 'var(--color-accent-red)',
} as const;

export type SemanticColor = (typeof SEMANTIC_COLORS)[keyof typeof SEMANTIC_COLORS];

/**
 * Port data type color mapping.
 * Used for color-coding port handles on block nodes.
 */
export const PORT_TYPE_COLORS = {
  dataframe: '#3182CE',
  series: '#2B6CB0',
  string: '#38A169',
  number: '#DD6B20',
  boolean: '#805AD5',
  image: '#D53F8C',
  model: '#E53E3E',
  array: '#319795',
  file: '#718096',
  dict: '#B7791F',
  any: '#A0AEC0',
} as const;

export type PortTypeColor = (typeof PORT_TYPE_COLORS)[keyof typeof PORT_TYPE_COLORS];
