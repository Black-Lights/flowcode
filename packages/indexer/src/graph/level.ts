import {
  GROUP_KIND,
  LARGE_LEVEL_BLOCKS,
  MAX_PINS_PER_SIDE,
  PIN_SIDE,
  createLiftedEdgeId,
  createPinId,
  emptyBoundary,
  parseGroupId,
} from '@flowcode/types';
import type {
  CallStats,
  CodeEdge,
  CodeNode,
  LevelBlock,
  LevelBoundary,
  LevelCrumb,
  LevelGrouping,
  LevelNode,
  LevelPin,
  LevelView,
  LiftedEdge,
  NodeDetails,
  NodeLink,
  NodeLinkList,
  PinSide,
} from '@flowcode/types';

import { NodeNotFoundError } from '../errors';

import { groupLevel } from './groups';
import type { VirtualGroup, VirtualGrouping } from './groups';
import type { GraphIndex } from './query';

const DEFAULT_LINK_LIMIT = 100;

export interface NodeDetailsOptions {
  /** Most links to return per direction. The totals always count every link. */
  limit?: number;
}

export interface LevelViewOptions {
  /**
   * Show a large level as its virtual groups, one block per group, instead of all its
   * blocks. Ignored for a level that has no groups.
   */
  groups?: boolean;
}

/**
 * Builds one level of the canvas: the direct children of a container as blocks, and the
 * graph's edges lifted onto those blocks. An edge from `a.py::f` to `b.py::g` shows as
 * `a.py -> b.py` when the level holds the two files, and as `pkg -> lib` one level up.
 * Edges that stay inside one block are left out; edges with one end outside the level
 * are counted on the block as `external` and gathered at the level's `boundary`, on one
 * pin per outside block.
 *
 * A large level is also divided into virtual groups (`groupLevel`). Each of its blocks
 * then names its group, `options.groups` shows the groups themselves as the blocks, and
 * a group's ID opens the level of that group alone. Groups are made here, in the view:
 * the graph is not changed.
 *
 * @param index - The graph index.
 * @param id - ID of the container node, or of a virtual group of a container's level.
 * @param options - Whether to show a large level in its groups.
 * @returns The level, with no saved positions.
 * @throws NodeNotFoundError when the ID names neither a node nor a group.
 */
export function getLevelView(
  index: GraphIndex,
  id: string,
  options: LevelViewOptions = {},
): LevelView {
  const place = resolveLevel(index, id);
  const base = buildLevel(index, place.container);
  const grouping = groupingOf(index, base);
  if (place.groupKey !== null) {
    const group = grouping?.groups.find((entry) => entry.key === place.groupKey);
    if (!group) throw new NodeNotFoundError(id);
    return groupView(base, group);
  }
  if (!grouping) return base;

  const groupOf = new Map<string, string>();
  for (const group of grouping.groups) {
    for (const member of group.memberIds) groupOf.set(member, group.id);
  }
  const summary: LevelGrouping = {
    method: grouping.method,
    groups: grouping.groups.map((group) => ({
      id: group.id,
      label: group.label,
      size: group.memberIds.length,
    })),
  };
  if (options.groups === true) return groupsView(base, grouping, groupOf, summary);
  return {
    ...base,
    blocks: base.blocks.map((block) => {
      const group = groupOf.get(block.node.id);
      return group === undefined ? block : { ...block, group };
    }),
    grouping: summary,
  };
}

/**
 * The virtual groups of a container's level, with what each grouping method gave.
 * @returns Null when the level is not large or cannot be divided.
 * @throws NodeNotFoundError when the ID is not in the graph.
 */
export function getLevelGroups(index: GraphIndex, id: string): VirtualGrouping | null {
  const container = mustGet(index, id);
  // Most levels are small: say so without building the level.
  if ((index.children.get(container.id)?.length ?? 0) <= LARGE_LEVEL_BLOCKS) return null;
  return groupingOf(index, buildLevel(index, container));
}

/**
 * IDs of the blocks of a level, as `getLevelView` gives them without `groups`: the direct
 * children of a node, or the members of a virtual group.
 * @throws NodeNotFoundError when the ID names neither a node nor a group.
 */
export function getLevelBlockIds(index: GraphIndex, id: string): string[] {
  const place = resolveLevel(index, id);
  if (place.groupKey === null) {
    return (index.children.get(place.container.id) ?? []).map((child) => child.id);
  }
  const grouping = groupingOf(index, buildLevel(index, place.container));
  const group = grouping?.groups.find((entry) => entry.key === place.groupKey);
  if (!group) throw new NodeNotFoundError(id);
  return [...group.memberIds];
}

/** The level of a node of the graph: every direct child as a block. */
function buildLevel(index: GraphIndex, container: CodeNode): LevelView {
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
  const pins = new PinCollector(index, container);

  for (const [member, block] of blockOf) {
    const counts = external.get(block);
    if (!counts) continue;
    for (const edge of index.outgoing.get(member) ?? []) {
      const targetBlock = blockOf.get(edge.target);
      if (targetBlock === undefined) {
        counts.out += 1;
        pins.add(PIN_SIDE.OUT, edge.target, block, edge);
      } else if (targetBlock !== block) addToLifted(lifted, block, targetBlock, edge);
    }
    for (const edge of index.incoming.get(member) ?? []) {
      if (blockOf.has(edge.source)) continue;
      counts.in += 1;
      pins.add(PIN_SIDE.IN, edge.source, block, edge);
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
    grouping: null,
    boundary: pins.finish(),
  };
}

// ============================================================
//  Boundary pins
// ============================================================

/**
 * Gathers the edges that leave a level onto pins. The pin of an outside node is the
 * block that would stand for it on the nearest level the two share: the child of the
 * nearest common ancestor on the way to the outside node.
 */
class PinCollector {
  /** The container and everything above it. */
  private readonly above = new Set<string>();
  /** Outside node to the node its pin stands for, or null when it gets no pin. */
  private readonly standIn = new Map<string, CodeNode | null>();
  private readonly pins = new Map<string, LevelPin>();
  private readonly edges = new Map<string, LiftedEdge>();

  constructor(
    private readonly index: GraphIndex,
    container: CodeNode,
  ) {
    for (let node: CodeNode | undefined = container; node; node = this.parentOf(node)) {
      this.above.add(node.id);
    }
  }

  /**
   * @param outside - The end of the edge that is not in the level.
   * @param block - The block of the level that holds the other end.
   */
  add(side: PinSide, outside: string, block: string, edge: CodeEdge): void {
    const node = this.standInOf(outside);
    if (!node) return;
    const id = createPinId(side, node.id);
    const pin = this.pins.get(id);
    if (pin) pin.count += 1;
    else this.pins.set(id, { id, side, node, count: 1 });
    if (side === PIN_SIDE.IN) addToLifted(this.edges, id, block, edge);
    else addToLifted(this.edges, block, id, edge);
  }

  finish(): LevelBoundary {
    const boundary = emptyBoundary();
    const kept = new Set<string>();
    for (const side of [PIN_SIDE.IN, PIN_SIDE.OUT]) {
      const onSide = [...this.pins.values()]
        .filter((pin) => pin.side === side)
        .sort((a, b) => b.count - a.count || compare(a.node.id, b.node.id));
      for (const [position, pin] of onSide.entries()) {
        if (position < MAX_PINS_PER_SIDE) {
          boundary.pins.push(pin);
          kept.add(pin.id);
        } else {
          boundary.hidden[side].pins += 1;
          boundary.hidden[side].edges += pin.count;
        }
      }
    }
    boundary.edges = [...this.edges.values()]
      .filter((edge) => kept.has(edge.source) || kept.has(edge.target))
      .map(withSortedKinds)
      .sort((a, b) => compare(a.id, b.id));
    return boundary;
  }

  private standInOf(outside: string): CodeNode | null {
    const known = this.standIn.get(outside);
    if (known !== undefined) return known;
    let node = this.index.nodes.get(outside);
    // An edge to something the level is inside of has no place on the level's edge.
    let found: CodeNode | null = null;
    if (node && !this.above.has(node.id)) {
      for (let parent = this.parentOf(node); parent; parent = this.parentOf(node)) {
        if (this.above.has(parent.id)) {
          found = node;
          break;
        }
        node = parent;
      }
    }
    this.standIn.set(outside, found);
    return found;
  }

  private parentOf(node: CodeNode): CodeNode | undefined {
    return node.parentId === null ? undefined : this.index.nodes.get(node.parentId);
  }
}

/**
 * The boundary of a view whose blocks stand for the blocks of another: pin edges are
 * moved onto the new blocks, and a pin none of them reaches is dropped.
 * @param blockOf - The new block of an old one, or undefined when the view leaves it out.
 */
function remapBoundary(
  boundary: LevelBoundary,
  blockOf: (block: string) => string | undefined,
): LevelBoundary {
  const pinIds = new Set(boundary.pins.map((pin) => pin.id));
  const edges = new Map<string, LiftedEdge>();
  const counts = new Map<string, number>();
  for (const edge of boundary.edges) {
    const incoming = pinIds.has(edge.source);
    const pin = incoming ? edge.source : edge.target;
    const block = blockOf(incoming ? edge.target : edge.source);
    if (block === undefined) continue;
    mergeLifted(edges, incoming ? pin : block, incoming ? block : pin, edge);
    counts.set(pin, (counts.get(pin) ?? 0) + edge.count);
  }
  return {
    pins: boundary.pins.flatMap((pin) => {
      const count = counts.get(pin.id);
      return count === undefined ? [] : [{ ...pin, count }];
    }),
    edges: [...edges.values()].map(withSortedKinds).sort((a, b) => compare(a.id, b.id)),
    hidden: boundary.hidden,
  };
}

// ============================================================
//  Virtual groups
// ============================================================

const GROUPINGS = new WeakMap<GraphIndex, Map<string, VirtualGrouping | null>>();

/** The groups of a level, worked out once per graph and container. */
function groupingOf(index: GraphIndex, base: LevelView): VirtualGrouping | null {
  let known = GROUPINGS.get(index);
  if (!known) {
    known = new Map();
    GROUPINGS.set(index, known);
  }
  let grouping = known.get(base.container.id);
  if (grouping === undefined) {
    grouping = groupLevel(base);
    known.set(base.container.id, grouping);
  }
  return grouping;
}

/** Which container an ID opens, and which of its groups when the ID is a group ID. */
function resolveLevel(
  index: GraphIndex,
  id: string,
): { container: CodeNode; groupKey: string | null } {
  const node = index.nodes.get(id);
  if (node) return { container: node, groupKey: null };
  const parsed = parseGroupId(id);
  const container = parsed ? index.nodes.get(parsed.containerId) : undefined;
  if (!parsed || !container) throw new NodeNotFoundError(id);
  return { container, groupKey: parsed.key };
}

/** The stand-in node of a group: it has the container's place and no code of its own. */
function groupNode(container: LevelNode, group: VirtualGroup): LevelNode {
  return {
    id: group.id,
    kind: GROUP_KIND,
    parentId: container.id,
    label: group.label,
    language: container.language,
    path: container.path,
    range: null,
    childCount: group.memberIds.length,
    hash: null,
    callStats: null,
  };
}

/** A large level drawn as its groups: one block per group, edges lifted between groups. */
function groupsView(
  base: LevelView,
  grouping: VirtualGrouping,
  groupOf: ReadonlyMap<string, string>,
  summary: LevelGrouping,
): LevelView {
  const byId = new Map(base.blocks.map((block) => [block.node.id, block]));
  const blocks: LevelBlock[] = grouping.groups.map((group) => {
    let calls: CallStats | null = null;
    const external = { in: 0, out: 0 };
    const members: string[] = [];
    for (const memberId of group.memberIds) {
      const member = byId.get(memberId);
      if (!member) continue;
      members.push(member.node.label);
      external.in += member.external.in;
      external.out += member.external.out;
      if (member.calls) calls = addCalls(calls, member.calls);
    }
    return { node: groupNode(base.container, group), calls, external, members };
  });

  const lifted = new Map<string, LiftedEdge>();
  for (const edge of base.edges) {
    const source = groupOf.get(edge.source);
    const target = groupOf.get(edge.target);
    if (source === undefined || target === undefined || source === target) continue;
    mergeLifted(lifted, source, target, edge);
  }
  return {
    ...base,
    blocks,
    edges: [...lifted.values()].map(withSortedKinds).sort((a, b) => compare(a.id, b.id)),
    grouping: summary,
    boundary: remapBoundary(base.boundary, (block) => groupOf.get(block)),
  };
}

/**
 * The level of one group: its blocks and the edges among them. Edges to blocks of the
 * same container that are in other groups leave this level, so they are counted on the
 * block with the edges that leave the container.
 */
function groupView(base: LevelView, group: VirtualGroup): LevelView {
  const inside = new Set(group.memberIds);
  const extra = new Map<string, { in: number; out: number }>();
  const bump = (id: string, side: 'in' | 'out', count: number): void => {
    const entry = extra.get(id) ?? { in: 0, out: 0 };
    entry[side] += count;
    extra.set(id, entry);
  };
  const edges: LiftedEdge[] = [];
  for (const edge of base.edges) {
    const fromInside = inside.has(edge.source);
    const toInside = inside.has(edge.target);
    if (fromInside && toInside) edges.push(edge);
    else if (fromInside) bump(edge.source, 'out', edge.count);
    else if (toInside) bump(edge.target, 'in', edge.count);
  }

  const node = groupNode(base.container, group);
  return {
    container: node,
    breadcrumbs: [...base.breadcrumbs, { id: node.id, label: node.label, kind: node.kind }],
    blocks: base.blocks
      .filter((block) => inside.has(block.node.id))
      .map((block) => {
        const more = extra.get(block.node.id);
        return more
          ? {
              ...block,
              external: {
                in: block.external.in + more.in,
                out: block.external.out + more.out,
              },
            }
          : block;
      }),
    edges,
    positions: {},
    grouping: null,
    // Pins for what leaves the container. Edges to blocks of other groups stay counts.
    boundary: remapBoundary(base.boundary, (block) => (inside.has(block) ? block : undefined)),
  };
}

function addCalls(sum: CallStats | null, more: CallStats): CallStats {
  return {
    total: (sum?.total ?? 0) + more.total,
    resolved: (sum?.resolved ?? 0) + more.resolved,
    ambiguous: (sum?.ambiguous ?? 0) + more.ambiguous,
    unmatched: (sum?.unmatched ?? 0) + more.unmatched,
  };
}

/** Adds a lifted edge between two blocks to the lifted edge between their groups. */
function mergeLifted(
  lifted: Map<string, LiftedEdge>,
  source: string,
  target: string,
  edge: LiftedEdge,
): void {
  const id = createLiftedEdgeId(source, target);
  let entry = lifted.get(id);
  if (!entry) {
    entry = { id, source, target, count: 0, kinds: {}, exact: 0, heuristic: 0 };
    lifted.set(id, entry);
  }
  entry.count += edge.count;
  entry.exact += edge.exact;
  entry.heuristic += edge.heuristic;
  for (const [kind, count] of Object.entries(edge.kinds) as [CodeEdge['kind'], number][]) {
    entry.kinds[kind] = (entry.kinds[kind] ?? 0) + count;
  }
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
 * A virtual group is described the same way, as the blocks it holds taken together.
 * @throws NodeNotFoundError when the ID names neither a node nor a group.
 */
export function getNodeDetails(
  index: GraphIndex,
  id: string,
  options: NodeDetailsOptions = {},
): NodeDetails {
  const limit = options.limit ?? DEFAULT_LINK_LIMIT;
  const place = resolveLevel(index, id);

  let node: LevelNode = place.container;
  let roots: CodeNode[] = [place.container];
  let breadcrumbs = getBreadcrumbs(index, place.container.id);
  if (place.groupKey !== null) {
    const group = groupingOf(index, buildLevel(index, place.container))?.groups.find(
      (entry) => entry.key === place.groupKey,
    );
    if (!group) throw new NodeNotFoundError(id);
    node = groupNode(place.container, group);
    roots = group.memberIds.flatMap((memberId) => index.nodes.get(memberId) ?? []);
    breadcrumbs = [...breadcrumbs, { id: node.id, label: node.label, kind: node.kind }];
  }

  const members = new Set<string>();
  let calls: CallStats | null = null;
  for (const root of roots) {
    const sum = collectSubtree(index, root, (member) => members.add(member));
    if (sum) calls = addCalls(calls, sum);
  }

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
    breadcrumbs,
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
