import { createLiftedEdgeId } from '@flowcode/types';
import type {
  CallStats,
  CodeEdge,
  CodeNode,
  LevelBlock,
  LevelCrumb,
  LevelView,
  LiftedEdge,
  NodeDetails,
  NodeLink,
  NodeLinkList,
} from '@flowcode/types';

import { NodeNotFoundError } from '../errors';

import type { GraphIndex } from './query';

const DEFAULT_LINK_LIMIT = 100;

export interface NodeDetailsOptions {
  /** Most links to return per direction. The totals always count every link. */
  limit?: number;
}

/**
 * Builds one level of the canvas: the direct children of a container as blocks, and the
 * graph's edges lifted onto those blocks. An edge from `a.py::f` to `b.py::g` shows as
 * `a.py -> b.py` when the level holds the two files, and as `pkg -> lib` one level up.
 * Edges that stay inside one block are left out; edges with one end outside the container
 * are counted on the block as `external`.
 * @param index - The graph index.
 * @param id - ID of the container node.
 * @returns The level, with no saved positions.
 * @throws NodeNotFoundError when the ID is not in the graph.
 */
export function getLevelView(index: GraphIndex, id: string): LevelView {
  const container = mustGet(index, id);
  const children = index.children.get(container.id) ?? [];

  // Every node below the container, mapped to the block (direct child) that holds it.
  const blockOf = new Map<string, string>();
  const calls = new Map<string, CallStats | null>();
  for (const child of children) {
    calls.set(
      child.id,
      collectSubtree(index, child, (member) => blockOf.set(member, child.id)),
    );
  }

  const lifted = new Map<string, LiftedEdge>();
  const external = new Map<string, { in: number; out: number }>();
  for (const child of children) external.set(child.id, { in: 0, out: 0 });

  for (const [member, block] of blockOf) {
    const counts = external.get(block);
    if (!counts) continue;
    for (const edge of index.outgoing.get(member) ?? []) {
      const targetBlock = blockOf.get(edge.target);
      if (targetBlock === undefined) counts.out += 1;
      else if (targetBlock !== block) addToLifted(lifted, block, targetBlock, edge);
    }
    for (const edge of index.incoming.get(member) ?? []) {
      if (!blockOf.has(edge.source)) counts.in += 1;
    }
  }

  const blocks: LevelBlock[] = children.map((node) => ({
    node,
    calls: calls.get(node.id) ?? null,
    external: external.get(node.id) ?? { in: 0, out: 0 },
  }));

  return {
    container,
    breadcrumbs: getBreadcrumbs(index, container.id),
    blocks,
    edges: [...lifted.values()].map(withSortedKinds).sort((a, b) => compare(a.id, b.id)),
    positions: {},
  };
}

/**
 * The path from the project node down to a node, both included.
 * @throws NodeNotFoundError when the ID is not in the graph.
 */
export function getBreadcrumbs(index: GraphIndex, id: string): LevelCrumb[] {
  const crumbs: LevelCrumb[] = [];
  const seen = new Set<string>();
  let current: CodeNode | undefined = mustGet(index, id);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    crumbs.unshift({ id: current.id, label: current.label, kind: current.kind });
    current = current.parentId === null ? undefined : index.nodes.get(current.parentId);
  }
  return crumbs;
}

/**
 * Call sites of a node and of everything inside it.
 * @returns The sums, or null when neither the node nor anything inside it holds code.
 * @throws NodeNotFoundError when the ID is not in the graph.
 */
export function getSubtreeCallStats(index: GraphIndex, id: string): CallStats | null {
  return collectSubtree(index, mustGet(index, id), () => undefined);
}

/**
 * Details of one node seen as a block: its rolled-up call counts and the edges that cross
 * its boundary, in both directions. Edges between two nodes inside it are left out.
 * @throws NodeNotFoundError when the ID is not in the graph.
 */
export function getNodeDetails(
  index: GraphIndex,
  id: string,
  options: NodeDetailsOptions = {},
): NodeDetails {
  const node = mustGet(index, id);
  const limit = options.limit ?? DEFAULT_LINK_LIMIT;

  const members = new Set<string>();
  const calls = collectSubtree(index, node, (member) => members.add(member));

  const outgoing: NodeLink[] = [];
  const incoming: NodeLink[] = [];
  for (const member of members) {
    for (const edge of index.outgoing.get(member) ?? []) {
      const other = index.nodes.get(edge.target);
      if (other && !members.has(other.id)) outgoing.push(toLink(edge, other, member, node.id));
    }
    for (const edge of index.incoming.get(member) ?? []) {
      const other = index.nodes.get(edge.source);
      if (other && !members.has(other.id)) incoming.push(toLink(edge, other, member, node.id));
    }
  }

  return {
    node,
    breadcrumbs: getBreadcrumbs(index, node.id),
    calls,
    outgoing: cut(outgoing, limit),
    incoming: cut(incoming, limit),
  };
}

/**
 * Visits a node and everything below it, and sums their call stats.
 * @param visit - Called once with the ID of every node of the subtree.
 */
function collectSubtree(
  index: GraphIndex,
  root: CodeNode,
  visit: (id: string) => unknown,
): CallStats | null {
  let sum: CallStats | null = null;
  const stack: CodeNode[] = [root];
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    visit(node.id);
    if (node.callStats) {
      sum ??= { total: 0, resolved: 0, ambiguous: 0, unmatched: 0 };
      sum.total += node.callStats.total;
      sum.resolved += node.callStats.resolved;
      sum.ambiguous += node.callStats.ambiguous;
      sum.unmatched += node.callStats.unmatched;
    }
    for (const child of index.children.get(node.id) ?? []) stack.push(child);
  }
  return sum;
}

function addToLifted(
  lifted: Map<string, LiftedEdge>,
  source: string,
  target: string,
  edge: CodeEdge,
): void {
  const id = createLiftedEdgeId(source, target);
  let entry = lifted.get(id);
  if (!entry) {
    entry = { id, source, target, count: 0, kinds: {}, exact: 0, heuristic: 0 };
    lifted.set(id, entry);
  }
  entry.count += 1;
  entry.kinds[edge.kind] = (entry.kinds[edge.kind] ?? 0) + 1;
  if (edge.confidence === 'exact') entry.exact += 1;
  else entry.heuristic += 1;
}

/** Orders the kind counts by kind name, so the same graph gives the same JSON. */
function withSortedKinds(edge: LiftedEdge): LiftedEdge {
  const kinds = Object.fromEntries(
    Object.entries(edge.kinds).sort(([a], [b]) => compare(a, b)),
  ) as LiftedEdge['kinds'];
  return { ...edge, kinds };
}

function toLink(edge: CodeEdge, other: CodeNode, member: string, anchor: string): NodeLink {
  return {
    node: {
      id: other.id,
      label: other.label,
      kind: other.kind,
      parentId: other.parentId,
      path: other.path,
    },
    kind: edge.kind,
    confidence: edge.confidence,
    lines: edge.lines,
    member: member === anchor ? null : member,
  };
}

function cut(links: NodeLink[], limit: number): NodeLinkList {
  links.sort(
    (a, b) =>
      compare(a.node.id, b.node.id) ||
      compare(a.kind, b.kind) ||
      compare(a.member ?? '', b.member ?? ''),
  );
  return { total: links.length, items: links.slice(0, limit) };
}

function mustGet(index: GraphIndex, id: string): CodeNode {
  const node = index.nodes.get(id);
  if (!node) throw new NodeNotFoundError(id);
  return node;
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
