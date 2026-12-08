import type { CodeEdgeKind, CodeNodeKind } from '@flowcode/types';

/** How one kind of node looks. Colours come from the same palette as the theme tokens. */
export interface NodeKindStyle {
  /** Word shown on the block. */
  label: string;
  color: string;
}

export const NODE_KIND_STYLE: Record<CodeNodeKind, NodeKindStyle> = {
  project: { label: 'project', color: '#b4befe' },
  folder: { label: 'folder', color: '#f9e2af' },
  file: { label: 'file', color: '#89b4fa' },
  class: { label: 'class', color: '#cba6f7' },
  function: { label: 'function', color: '#a6e3a1' },
  method: { label: 'method', color: '#94e2d5' },
};

/** Colour of an edge by the kind most of its underlying edges have. */
export const EDGE_KIND_COLOR: Record<CodeEdgeKind, string> = {
  calls: '#89b4fa',
  imports: '#9399b2',
  inherits: '#cba6f7',
  references: '#fab387',
  'loads-script': '#fab387',
  'loads-style': '#fab387',
  'links-to': '#fab387',
};

/** Edge kinds the legend lists: the ones the indexer emits today. */
export const LEGEND_EDGE_KINDS: readonly CodeEdgeKind[] = ['calls', 'imports', 'inherits'];

/** Word for what a node of a kind holds, for "12 files" style counts. */
const CHILD_NOUN: Record<CodeNodeKind, [singular: string, plural: string]> = {
  project: ['item', 'items'],
  folder: ['item', 'items'],
  file: ['definition', 'definitions'],
  class: ['member', 'members'],
  function: ['nested', 'nested'],
  method: ['nested', 'nested'],
};

/**
 * Describes how much a node holds.
 * @returns For example `12 items` or `1 member`; an empty string when it holds nothing.
 */
export function describeChildren(kind: CodeNodeKind, childCount: number): string {
  if (childCount === 0) return '';
  const [singular, plural] = CHILD_NOUN[kind];
  return `${formatCount(childCount)} ${childCount === 1 ? singular : plural}`;
}

/** Formats a count with thousands separators, the same in every locale. */
export function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}
