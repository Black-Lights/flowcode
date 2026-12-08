import type {
  CodeEdge,
  CodeEdgeKind,
  CodeGraph,
  CodeNode,
  CodeNodeKind,
  ExternalImport,
} from '@flowcode/types';

import { AmbiguousNodeError, NodeNotFoundError } from '../errors';

const DEFAULT_FIND_LIMIT = 20;

/** Kinds that hold other nodes rather than code of their own. */
const CONTAINER_KINDS: ReadonlySet<CodeNodeKind> = new Set(['project', 'folder', 'file']);

/** Lookup tables over a graph, built once and shared by every query. */
export interface GraphIndex {
  graph: CodeGraph;
  nodes: ReadonlyMap<string, CodeNode>;
  /** Direct children by parent ID, sorted by position in the file, then by ID. */
  children: ReadonlyMap<string, readonly CodeNode[]>;
  outgoing: ReadonlyMap<string, readonly CodeEdge[]>;
  incoming: ReadonlyMap<string, readonly CodeEdge[]>;
}

/** One end of an edge, seen from the node that was asked about. */
export interface EdgeHit {
  /** The node at the other end. */
  node: CodeNode;
  edge: CodeEdge;
}

export interface ImportsResult {
  /** Imports that resolve to project files. */
  internal: EdgeHit[];
  /** Imports of modules outside the project. */
  external: ExternalImport[];
}

export interface OutlineEntry {
  node: CodeNode;
  children: OutlineEntry[];
}

export interface PathStep {
  node: CodeNode;
  /** How this node was reached from the previous step; null for the first step. */
  via: CodeEdgeKind | 'contains' | null;
}

export interface DeepOption {
  /**
   * Count edges of the node's descendants too, ignoring edges that stay inside it.
   * Defaults to true for a project, folder or file, which have few edges of their own,
   * and false for a class, function or method.
   */
  deep?: boolean;
}

export interface FindOptions {
  kind?: CodeNodeKind;
  limit?: number;
}

export interface GraphSummary {
  files: number;
  nodes: number;
  edges: number;
  edgesByKind: Partial<Record<CodeEdgeKind, number>>;
  heuristicEdges: number;
  callSites: number;
  resolvedCalls: number;
  ambiguousCalls: number;
  unmatchedCalls: number;
  externalImports: number;
  diagnostics: number;
}

/**
 * Builds the lookup tables for a graph.
 * @param graph - The graph to query.
 * @returns An index to pass to the query functions.
 */
export function createGraphIndex(graph: CodeGraph): GraphIndex {
  const nodes = new Map<string, CodeNode>();
  const children = new Map<string, CodeNode[]>();
  const outgoing = new Map<string, CodeEdge[]>();
  const incoming = new Map<string, CodeEdge[]>();

  for (const node of graph.nodes) nodes.set(node.id, node);
  for (const node of graph.nodes) {
    if (node.parentId !== null) append(children, node.parentId, node);
  }
  for (const siblings of children.values()) siblings.sort(byPosition);
  for (const edge of graph.edges) {
    append(outgoing, edge.source, edge);
    append(incoming, edge.target, edge);
  }
  return { graph, nodes, children, outgoing, incoming };
}

/**
 * Finds the one node a reference names. A reference is a full node ID, the end of one
 * (`cart.py::Cart.total`, `Cart.total`), or a label (`total`).
 * @throws NodeNotFoundError when nothing matches.
 * @throws AmbiguousNodeError when more than one node matches.
 */
export function resolveNodeRef(index: GraphIndex, ref: string): CodeNode {
  const exact = index.nodes.get(ref);
  if (exact) return exact;

  const matches = index.graph.nodes.filter(
    (node) => node.label === ref || isIdSuffix(node.id, ref),
  );
  const [first] = matches;
  if (!first) throw new NodeNotFoundError(ref);
  if (matches.length > 1) throw new AmbiguousNodeError(ref, matches);
  return first;
}

/**
 * Searches nodes by name, best match first: an exact label, a label prefix, a label
 * substring, then a substring of the ID.
 */
export function findNodes(index: GraphIndex, text: string, options: FindOptions = {}): CodeNode[] {
  const needle = text.toLowerCase();
  const ranked: { node: CodeNode; rank: number }[] = [];
  for (const node of index.graph.nodes) {
    if (options.kind !== undefined && node.kind !== options.kind) continue;
    const label = node.label.toLowerCase();
    let rank: number;
    if (label === needle) rank = 0;
    else if (label.startsWith(needle)) rank = 1;
    else if (label.includes(needle)) rank = 2;
    else if (node.id.toLowerCase().includes(needle)) rank = 3;
    else continue;
    ranked.push({ node, rank });
  }
  return ranked
    .sort((a, b) => a.rank - b.rank || compare(a.node.id, b.node.id))
    .slice(0, options.limit ?? DEFAULT_FIND_LIMIT)
    .map((entry) => entry.node);
}

/** The nodes that call a node. */
export function getCallers(index: GraphIndex, id: string, options: DeepOption = {}): EdgeHit[] {
  return incomingHits(index, id, 'calls', options);
}

/** The nodes a node calls. */
export function getCallees(index: GraphIndex, id: string, options: DeepOption = {}): EdgeHit[] {
  return outgoingHits(index, id, 'calls', options);
}

/**
 * What a node imports. Imports belong to files: for a class or function this reports its
 * file's imports, and for a folder the imports that leave the folder.
 */
export function getImports(index: GraphIndex, id: string): ImportsResult {
  const scope = importScope(index, id);
  const files = filesWithin(index, scope);
  return {
    internal: outgoingHits(index, scope, 'imports', { deep: true }),
    external: index.graph.externalImports.filter((external) => files.has(external.source)),
  };
}

/** The files that import a node's file, or any file of a folder. */
export function getImporters(index: GraphIndex, id: string): EdgeHit[] {
  return incomingHits(index, importScope(index, id), 'imports', { deep: true });
}

/** The direct children of a node: one level of the canvas. */
export function getChildren(index: GraphIndex, id: string): readonly CodeNode[] {
  return index.children.get(mustGet(index, id).id) ?? [];
}

/**
 * The tree below a node.
 * @param depth - How many levels to include; all of them when omitted.
 */
export function getOutline(index: GraphIndex, id: string, depth = Infinity): OutlineEntry {
  const build = (node: CodeNode, remaining: number): OutlineEntry => ({
    node,
    children:
      remaining <= 0
        ? []
        : (index.children.get(node.id) ?? []).map((child) => build(child, remaining - 1)),
  });
  return build(mustGet(index, id), depth);
}

/**
 * Finds a shortest path from one node to another along calls, imports and inheritance.
 * A path may begin by stepping from `from` down into what it contains, and it ends at
 * `to` or, when `to` is a container, at the first node inside it. After the first real
 * edge it never steps into a container again: importing a file is not using everything
 * the file holds.
 * @returns The steps, or null when there is no path.
 */
export function findPath(index: GraphIndex, from: string, to: string): PathStep[] | null {
  const start = mustGet(index, from);
  const goal = withDescendants(index, mustGet(index, to).id);

  const previous = new Map<string, VisitedStep>();
  previous.set(start.id, { node: start, via: null, from: null, insideStart: true });
  const queue: string[] = [start.id];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    const reached = current === undefined ? undefined : previous.get(current);
    if (current === undefined || !reached) break;
    if (goal.has(current)) return unwind(previous, current);

    const visit = (node: CodeNode | undefined, via: PathStep['via']): void => {
      if (!node || previous.has(node.id)) return;
      previous.set(node.id, { node, via, from: current, insideStart: via === 'contains' });
      queue.push(node.id);
    };
    for (const edge of index.outgoing.get(current) ?? []) {
      visit(index.nodes.get(edge.target), edge.kind);
    }
    if (reached.insideStart) {
      for (const child of index.children.get(current) ?? []) visit(child, 'contains');
    }
  }
  return null;
}

/** Counts for a whole graph, including how many call sites were dropped. */
export function summarizeGraph(graph: CodeGraph): GraphSummary {
  const summary: GraphSummary = {
    files: 0,
    nodes: graph.nodes.length,
    edges: graph.edges.length,
    edgesByKind: {},
    heuristicEdges: 0,
    callSites: 0,
    resolvedCalls: 0,
    ambiguousCalls: 0,
    unmatchedCalls: 0,
    externalImports: graph.externalImports.length,
    diagnostics: graph.diagnostics.length,
  };
  for (const node of graph.nodes) {
    if (node.kind === 'file') summary.files += 1;
    if (node.callStats) {
      summary.callSites += node.callStats.total;
      summary.resolvedCalls += node.callStats.resolved;
      summary.ambiguousCalls += node.callStats.ambiguous;
      summary.unmatchedCalls += node.callStats.unmatched;
    }
  }
  for (const edge of graph.edges) {
    summary.edgesByKind[edge.kind] = (summary.edgesByKind[edge.kind] ?? 0) + 1;
    if (edge.confidence === 'heuristic') summary.heuristicEdges += 1;
  }
  return summary;
}

function incomingHits(
  index: GraphIndex,
  id: string,
  kind: CodeEdgeKind,
  options: DeepOption,
): EdgeHit[] {
  const members = membersOf(index, id, options);
  const hits: EdgeHit[] = [];
  for (const member of members) {
    for (const edge of index.incoming.get(member) ?? []) {
      const node = index.nodes.get(edge.source);
      if (edge.kind === kind && node && (members.size === 1 || !members.has(node.id))) {
        hits.push({ node, edge });
      }
    }
  }
  return hits.sort(byHit);
}

function outgoingHits(
  index: GraphIndex,
  id: string,
  kind: CodeEdgeKind,
  options: DeepOption,
): EdgeHit[] {
  const members = membersOf(index, id, options);
  const hits: EdgeHit[] = [];
  for (const member of members) {
    for (const edge of index.outgoing.get(member) ?? []) {
      const node = index.nodes.get(edge.target);
      if (edge.kind === kind && node && (members.size === 1 || !members.has(node.id))) {
        hits.push({ node, edge });
      }
    }
  }
  return hits.sort(byHit);
}

/** The node alone, or the node with everything inside it for a deep query. */
function membersOf(index: GraphIndex, id: string, options: DeepOption): ReadonlySet<string> {
  const node = mustGet(index, id);
  const deep = options.deep ?? CONTAINER_KINDS.has(node.kind);
  return deep ? withDescendants(index, node.id) : new Set([node.id]);
}

function withDescendants(index: GraphIndex, id: string): Set<string> {
  const all = new Set<string>([id]);
  const stack = [id];
  for (let current = stack.pop(); current !== undefined; current = stack.pop()) {
    for (const child of index.children.get(current) ?? []) {
      all.add(child.id);
      stack.push(child.id);
    }
  }
  return all;
}

/** Imports are per file: a symbol stands for its file, a container for itself. */
function importScope(index: GraphIndex, id: string): string {
  let node = mustGet(index, id);
  while (!CONTAINER_KINDS.has(node.kind) && node.parentId !== null) {
    const parent = index.nodes.get(node.parentId);
    if (!parent) break;
    node = parent;
  }
  return node.id;
}

function filesWithin(index: GraphIndex, id: string): Set<string> {
  const files = new Set<string>();
  for (const member of withDescendants(index, id)) {
    if (index.nodes.get(member)?.kind === 'file') files.add(member);
  }
  return files;
}

interface VisitedStep extends PathStep {
  from: string | null;
  /** True while the path has only stepped down from the start node into its contents. */
  insideStart: boolean;
}

function unwind(previous: ReadonlyMap<string, VisitedStep>, end: string): PathStep[] {
  const steps: PathStep[] = [];
  for (let current: string | null = end; current !== null; ) {
    const step = previous.get(current);
    if (!step) break;
    steps.unshift({ node: step.node, via: step.via });
    current = step.from;
  }
  return steps;
}

function mustGet(index: GraphIndex, id: string): CodeNode {
  const node = index.nodes.get(id);
  if (!node) throw new NodeNotFoundError(id);
  return node;
}

/** True when `ref` is the end of `id` and starts at a path, scheme or name boundary. */
function isIdSuffix(id: string, ref: string): boolean {
  if (ref.length === 0 || ref.length >= id.length || !id.endsWith(ref)) return false;
  const before = id[id.length - ref.length - 1];
  return before === '/' || before === ':' || before === '.';
}

function append<T>(map: Map<string, T[]>, key: string, value: T): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

function byPosition(a: CodeNode, b: CodeNode): number {
  return (
    (a.range?.startLine ?? 0) - (b.range?.startLine ?? 0) ||
    compare(a.path, b.path) ||
    compare(a.id, b.id)
  );
}

function byHit(a: EdgeHit, b: EdgeHit): number {
  return compare(a.node.id, b.node.id) || compare(a.edge.id, b.edge.id);
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
