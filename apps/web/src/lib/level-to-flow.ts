import type { Edge, Node } from '@xyflow/react';

import { isHeuristicLiftedEdge } from '@flowcode/types';
import type {
  CodeEdgeKind,
  LevelBlock,
  LevelPosition,
  LevelView,
  LiftedEdge,
} from '@flowcode/types';

import type { LevelFilter } from './block-filter';
import { EDGE_KIND_HEAD, formatCount, isReferenceWire } from './code-node-style';
import type { EdgeHead } from './code-node-style';
import { BLOCK_HEIGHT, BLOCK_WIDTH, wiresToDraw } from './level-layout';

// ============================================================
//  Types
// ============================================================

export const CODE_BLOCK_NODE_TYPE = 'code-block';
export const LIFTED_EDGE_TYPE = 'lifted';

export interface CodeBlockData extends Record<string, unknown> {
  block: LevelBlock;
  /** True when a filter is on and this block does not match it. */
  dimmed: boolean;
  /** For a group under a filter: how many of its blocks match, e.g. `3 of 40 match`. */
  matchNote: string;
}

export interface LiftedEdgeData extends Record<string, unknown> {
  edge: LiftedEdge;
  /** True when no underlying edge is exact: drawn dashed, in pencil. */
  heuristic: boolean;
  /** True when every underlying edge is a use, not a call: drawn as a chain line. */
  reference: boolean;
  /** Arrowhead shape, from the kind most of the underlying edges have. */
  head: EdgeHead;
  strokeWidth: number;
  /** Short text on the edge; empty for a single exact edge. */
  label: string;
  /** One sentence with the full breakdown. */
  title: string;
  /** Corner points from the layout, or null to draw the edge from block to block. */
  route: LevelPosition[] | null;
  /** Position of the edge in the level's list; spreads the labels of neighbouring wires. */
  slot: number;
  /** True when a filter is on and one end of the edge does not match it. */
  dimmed: boolean;
}

export type CodeBlockFlowNode = Node<CodeBlockData, typeof CODE_BLOCK_NODE_TYPE>;
export type LiftedFlowEdge = Edge<LiftedEdgeData, typeof LIFTED_EDGE_TYPE>;

// ============================================================
//  Blocks
// ============================================================

/**
 * Turns the blocks of a level into React Flow nodes.
 * @param view - The level.
 * @param positions - Where each block goes; a block with no position goes to the origin.
 * @param selectedId - ID of the selected block, or null.
 * @param filter - The level's filter, or null when nothing is filtered.
 */
export function toFlowNodes(
  view: LevelView,
  positions: Record<string, LevelPosition>,
  selectedId: string | null,
  filter: LevelFilter | null = null,
): CodeBlockFlowNode[] {
  return view.blocks.map((block) => ({
    id: block.node.id,
    type: CODE_BLOCK_NODE_TYPE,
    position: positions[block.node.id] ?? { x: 0, y: 0 },
    data: {
      block,
      dimmed: filter !== null && !filter.matched.has(block.node.id),
      matchNote: describeMatches(block, filter),
    },
    selected: block.node.id === selectedId,
    width: BLOCK_WIDTH,
    height: BLOCK_HEIGHT,
    // Every block has this size, so React Flow is told instead of left to measure. It
    // only measures blocks that are on screen, and a level cannot be fitted into view
    // until all its blocks have a size.
    measured: { width: BLOCK_WIDTH, height: BLOCK_HEIGHT },
    // Blocks are moved, never wired by hand: edges come from the code.
    connectable: false,
    deletable: false,
  }));
}

/**
 * The count a block shows as unresolved: calls where the project defines the name but
 * the target could not be chosen, so no edge was drawn. Calls to builtins and third-party
 * code are left out, because they could never have an edge.
 */
export function unresolvedCalls(block: LevelBlock): number {
  return block.calls?.ambiguous ?? 0;
}

/** The full split of a block's call sites, as one sentence. */
export function describeCalls(block: LevelBlock): string {
  const calls = block.calls;
  if (!calls || calls.total === 0) return 'No call sites';
  return (
    `${formatCount(calls.total)} call sites: ${formatCount(calls.resolved)} with an edge, ` +
    `${formatCount(calls.ambiguous)} ambiguous (project name, no edge drawn), ` +
    `${formatCount(calls.unmatched)} to builtins, third-party code or parameters`
  );
}

/** For a group under a filter, how many of the blocks it stands for match. */
export function describeMatches(block: LevelBlock, filter: LevelFilter | null): string {
  const count = filter?.members.get(block.node.id);
  if (count === undefined || block.members === undefined) return '';
  return `${formatCount(count)} of ${formatCount(block.members.length)} match`;
}

/** What crosses the edge of the level at a block, as written on the block. */
export function describeOutside(block: LevelBlock): string {
  const { in: incoming, out: outgoing } = block.external;
  if (incoming + outgoing === 0) return '';
  return `${formatCount(incoming)} in, ${formatCount(outgoing)} out`;
}

// ============================================================
//  Edges
// ============================================================

/** The kind most of the underlying edges have; ties go to the kind that sorts first. */
export function dominantKind(edge: LiftedEdge): CodeEdgeKind {
  let best: CodeEdgeKind = 'calls';
  let bestCount = -1;
  for (const [kind, count] of Object.entries(edge.kinds) as [CodeEdgeKind, number][]) {
    if (count > bestCount) {
      best = kind;
      bestCount = count;
    }
  }
  return best;
}

/** Stroke width grows with the logarithm of the count: 1 edge is thin, 1,000 are not 1,000 times thicker. */
export function edgeStrokeWidth(count: number): number {
  return Math.min(3.5, 1.25 + Math.log2(Math.max(1, count)) * 0.25);
}

/** The text on an edge and the sentence that explains it. */
export function describeEdge(edge: LiftedEdge): { label: string; title: string } {
  const kinds = (Object.entries(edge.kinds) as [CodeEdgeKind, number][])
    .map(([kind, count]) => `${formatCount(count)} ${kind}`)
    .join(', ');

  let label = edge.count > 1 ? formatCount(edge.count) : '';
  let confidence = 'All exact.';
  if (isHeuristicLiftedEdge(edge)) {
    confidence =
      edge.count === 1 ? 'A name match, may be wrong.' : 'All name matches, may be wrong.';
    // One guessed edge needs no text: the dashed pencil line already says it.
    label = edge.count > 1 ? `${formatCount(edge.count)} guessed` : '';
  } else if (edge.heuristic > 0) {
    confidence = `${formatCount(edge.heuristic)} of them are name matches.`;
    label = `${formatCount(edge.count)}, ${formatCount(edge.heuristic)} guessed`;
  }
  return { label, title: `${kinds}. ${confidence}` };
}

/**
 * Turns the lifted edges of a level into React Flow edges. An edge whose underlying edges
 * are all heuristic is dashed; any exact edge behind it makes it solid. A dense level
 * shows its heavier edges only (`wiresToDraw`).
 * @param view - The level.
 * @param routes - Corner points per edge ID from the layout. An edge with none is drawn
 *   from block to block.
 * @param filter - The level's filter, or null when nothing is filtered.
 */
export function toFlowEdges(
  view: LevelView,
  routes: Record<string, LevelPosition[]> = {},
  filter: LevelFilter | null = null,
): LiftedFlowEdge[] {
  return wiresToDraw(view).edges.map((edge, slot) => ({
    id: edge.id,
    type: LIFTED_EDGE_TYPE,
    source: edge.source,
    target: edge.target,
    data: {
      edge,
      heuristic: isHeuristicLiftedEdge(edge),
      reference: isReferenceWire(edge.kinds),
      head: EDGE_KIND_HEAD[dominantKind(edge)],
      strokeWidth: edgeStrokeWidth(edge.count),
      ...describeEdge(edge),
      route: routes[edge.id] ?? null,
      slot,
      dimmed:
        filter !== null && !(filter.matched.has(edge.source) && filter.matched.has(edge.target)),
    },
    selectable: false,
    deletable: false,
  }));
}
