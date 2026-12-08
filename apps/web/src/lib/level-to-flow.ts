import { MarkerType } from '@xyflow/react';
import type { Edge, Node } from '@xyflow/react';

import { isHeuristicLiftedEdge } from '@flowcode/types';
import type {
  CodeEdgeKind,
  LevelBlock,
  LevelPosition,
  LevelView,
  LiftedEdge,
} from '@flowcode/types';

import { EDGE_KIND_COLOR, formatCount } from './code-node-style';
import { BLOCK_HEIGHT, BLOCK_WIDTH } from './level-layout';

// ============================================================
//  Types
// ============================================================

export const CODE_BLOCK_NODE_TYPE = 'code-block';
export const LIFTED_EDGE_TYPE = 'lifted';

export interface CodeBlockData extends Record<string, unknown> {
  block: LevelBlock;
}

export interface LiftedEdgeData extends Record<string, unknown> {
  edge: LiftedEdge;
  /** True when no underlying edge is exact: drawn dashed. */
  heuristic: boolean;
  color: string;
  strokeWidth: number;
  /** Short text on the edge; empty for a single exact edge. */
  label: string;
  /** Full breakdown, shown on hover. */
  title: string;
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
 */
export function toFlowNodes(
  view: LevelView,
  positions: Record<string, LevelPosition>,
  selectedId: string | null,
): CodeBlockFlowNode[] {
  return view.blocks.map((block) => ({
    id: block.node.id,
    type: CODE_BLOCK_NODE_TYPE,
    position: positions[block.node.id] ?? { x: 0, y: 0 },
    data: { block },
    selected: block.node.id === selectedId,
    width: BLOCK_WIDTH,
    height: BLOCK_HEIGHT,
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

/** The full split of a block's call sites, for a tooltip. */
export function describeCalls(block: LevelBlock): string {
  const calls = block.calls;
  if (!calls || calls.total === 0) return 'No call sites';
  return (
    `${formatCount(calls.total)} call sites: ${formatCount(calls.resolved)} with an edge, ` +
    `${formatCount(calls.ambiguous)} ambiguous (project name, no edge drawn), ` +
    `${formatCount(calls.unmatched)} to builtins, third-party code or parameters`
  );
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
  return Math.min(6, 1.25 + Math.log2(Math.max(1, count)) * 0.5);
}

/** The text on an edge and its hover text. */
export function describeEdge(edge: LiftedEdge): { label: string; title: string } {
  const kinds = (Object.entries(edge.kinds) as [CodeEdgeKind, number][])
    .map(([kind, count]) => `${formatCount(count)} ${kind}`)
    .join(', ');

  let label = edge.count > 1 ? formatCount(edge.count) : '';
  let confidence = 'all exact';
  if (isHeuristicLiftedEdge(edge)) {
    confidence = edge.count === 1 ? 'a name match, may be wrong' : 'all name matches, may be wrong';
    label = edge.count > 1 ? `${formatCount(edge.count)} guessed` : 'guessed';
  } else if (edge.heuristic > 0) {
    confidence = `${formatCount(edge.heuristic)} of them name matches`;
    label = `${formatCount(edge.count)} · ${formatCount(edge.heuristic)} guessed`;
  }
  return { label, title: `${kinds} (${confidence})` };
}

/**
 * Turns the lifted edges of a level into React Flow edges. An edge whose underlying edges
 * are all heuristic is dashed; any exact edge behind it makes it solid.
 */
export function toFlowEdges(view: LevelView): LiftedFlowEdge[] {
  return view.edges.map((edge) => {
    const heuristic = isHeuristicLiftedEdge(edge);
    const color = EDGE_KIND_COLOR[dominantKind(edge)];
    const strokeWidth = edgeStrokeWidth(edge.count);
    return {
      id: edge.id,
      type: LIFTED_EDGE_TYPE,
      source: edge.source,
      target: edge.target,
      data: { edge, heuristic, color, strokeWidth, ...describeEdge(edge) },
      // A fixed-size arrowhead: by default it would grow with the stroke width.
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color,
        width: 14,
        height: 14,
        markerUnits: 'userSpaceOnUse',
      },
      selectable: false,
      deletable: false,
    };
  });
}
