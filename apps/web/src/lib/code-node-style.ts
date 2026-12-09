import type { CodeEdgeKind, LevelNodeKind } from '@flowcode/types';

/**
 * How kinds are told apart on the code canvas. A kind is never a colour: a block's kind
 * is its outline (see `BlockShape`) together with its word, and an edge's kind is the
 * shape of its arrowhead. The reasons are in `docs/CODE_CANVAS_DESIGN.md`.
 */

/** The word for each kind of node, as written on a block and in the side panel. */
export const NODE_KIND_WORD: Record<LevelNodeKind, string> = {
  project: 'project',
  folder: 'folder',
  file: 'file',
  class: 'class',
  function: 'function',
  method: 'method',
  variable: 'variable',
  group: 'group',
};

/** Arrowhead shapes. They follow UML: a filled head for a call, an open head for a
 * dependency (an import), a hollow triangle for inheritance. */
export const EDGE_HEAD = {
  FILLED: 'filled',
  OPEN: 'open',
  HOLLOW: 'hollow',
} as const;

export type EdgeHead = (typeof EDGE_HEAD)[keyof typeof EDGE_HEAD];

export const EDGE_KIND_HEAD: Record<CodeEdgeKind, EdgeHead> = {
  calls: EDGE_HEAD.FILLED,
  imports: EDGE_HEAD.OPEN,
  inherits: EDGE_HEAD.HOLLOW,
  references: EDGE_HEAD.OPEN,
  'loads-script': EDGE_HEAD.OPEN,
  'loads-style': EDGE_HEAD.OPEN,
  'links-to': EDGE_HEAD.OPEN,
};

/** Edge kinds the legend lists: the ones the indexer emits today. */
export const LEGEND_EDGE_KINDS: readonly CodeEdgeKind[] = [
  'calls',
  'imports',
  'inherits',
  'references',
  'loads-script',
];

/** What the legend says about an edge kind, when the kind's own word is not enough. */
export const EDGE_KIND_NOTE: Partial<Record<CodeEdgeKind, string>> = {
  references: 'references: used as a value, not called',
  // The three edges of an HTML file share one arrowhead and one legend entry.
  'loads-script': 'a page loads a script or a stylesheet, or links to a page',
};

/**
 * Whether a wire stands for uses only: every edge behind it is a `references` edge. Such
 * a wire is drawn as a chain line (long dash, dot), the line a drawing uses for a
 * reference line, so that "is used by" is not read as "is called by".
 */
export function isReferenceWire(kinds: Partial<Record<CodeEdgeKind, number>>): boolean {
  const present = (Object.entries(kinds) as [CodeEdgeKind, number][]).filter(
    ([, count]) => count > 0,
  );
  return present.length > 0 && present.every(([kind]) => kind === 'references');
}

/** Kinds that can appear as a block, in the order the legend lists them. */
export const LEGEND_NODE_KINDS: readonly LevelNodeKind[] = [
  'folder',
  'file',
  'class',
  'function',
  'variable',
  'group',
];

/** Word for what a node of a kind holds, for "12 items" style counts. */
const CHILD_NOUN: Record<LevelNodeKind, [singular: string, plural: string]> = {
  project: ['item', 'items'],
  folder: ['item', 'items'],
  file: ['definition', 'definitions'],
  class: ['member', 'members'],
  function: ['nested definition', 'nested definitions'],
  method: ['nested definition', 'nested definitions'],
  variable: ['item', 'items'],
  group: ['block', 'blocks'],
};

/**
 * Describes how much a node holds.
 * @returns For example `12 items` or `1 member`; an empty string when it holds nothing.
 */
export function describeChildren(kind: LevelNodeKind, childCount: number): string {
  if (childCount === 0) return '';
  const [singular, plural] = CHILD_NOUN[kind];
  return `${formatCount(childCount)} ${childCount === 1 ? singular : plural}`;
}

/** Formats a count with thousands separators, the same in every locale. */
export function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

/**
 * Writes a place in a file the way compilers and editors do: `path:line`, or
 * `path:first-last` for a range.
 */
export function formatLocation(path: string, startLine?: number, endLine?: number): string {
  const shown = path === '' ? '.' : path;
  if (startLine === undefined) return shown;
  if (endLine === undefined || endLine === startLine) return `${shown}:${String(startLine)}`;
  return `${shown}:${String(startLine)}-${String(endLine)}`;
}
