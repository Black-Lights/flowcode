// apps/web/src/lib/port-colors.ts
//
// Shared port data-type → CSS colour mapping.
// Extracted from BlockNode.tsx and CustomEdge.tsx to eliminate duplication.

/** Maps port data-type names to hex colour strings. */
export const PORT_COLOR: Record<string, string> = {
  dataframe: '#3b82f6',
  series: '#8b5cf6',
  string: '#10b981',
  number: '#f59e0b',
  boolean: '#ef4444',
  image: '#ec4899',
  model: '#6366f1',
  array: '#06b6d4',
  file: '#78716c',
  dict: '#14b8a6',
  any: '#9ca3af',
};

/** Fallback colour when port type is unknown. */
export const PORT_COLOR_FALLBACK = '#9ca3af';
