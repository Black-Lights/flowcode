import type {
  CodeEdge,
  CodeEdgeKind,
  CodeGraph,
  CodeGraphSummary,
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

export interface SearchOutcome {
  /** Number of nodes that match. */
  total: number;
  /** The best matches, at most the limit. */
  nodes: CodeNode[];
}

/** Counts for a whole graph. The shape is shared with the API, so it lives in the types package. */
export type GraphSummary = CodeGraphSummary;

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
 * Searches nodes by name, best match first. See `searchNodes` for the ranking.
 * @returns The best matches, at most `options.limit`.
 */
export function findNodes(index: GraphIndex, text: string, options: FindOptions = {}): CodeNode[] {
  return searchNodes(index, text, options).nodes;
}

/**
 * Searches nodes by name and path. The text is split into words, and a node matches when
 * every word matches it. A word is tried in this order, and the first that holds gives the
 * word's rank:
 *
 * 0. it is the label
 * 1. the label starts with it
 * 2. the label holds it
 * 3. the ID holds it, which covers the path
 * 4. it is the start of the label's initials (`daa` for `DeepAgentsApp`, `om` for `on_mount`)
 * 5. its letters appear in the label in that order (closer together is better, and so is
 *    starting where the label starts)
 * 6. its letters appear in the ID in that order, close together
 *
 * Results are ordered by the sum of the ranks, then by how far apart the letters of a
 * loose match are, then by the length of the label or ID the words were found in (a file
 * before the definitions in it), then by ID.
 * @returns The number of matching nodes and the best of them.
 */
export function searchNodes(
  index: GraphIndex,
  text: string,
  options: FindOptions = {},
): SearchOutcome {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { total: 0, nodes: [] };

  const ranked: { key: SearchKey; rank: number; gaps: number; length: number }[] = [];
  for (const key of searchKeys(index)) {
    if (options.kind !== undefined && key.node.kind !== options.kind) continue;
    let rank = 0;
    let gaps = 0;
    let length = 0;
    let matched = true;
    for (const word of words) {
      const score = scoreWord(key, word);
      if (!score) {
        matched = false;
        break;
      }
      rank += score.rank;
      gaps += score.gaps;
      // The shorter the text a word was found in, the more of it the word covers.
      length += score.rank === 3 || score.rank === 6 ? key.id.length : key.label.length;
    }
    if (matched) ranked.push({ key, rank, gaps, length });
  }
  ranked.sort(
    (a, b) =>
      a.rank - b.rank ||
      a.gaps - b.gaps ||
      a.length - b.length ||
      compare(a.key.node.id, b.key.node.id),
  );
  return {
    total: ranked.length,
    nodes: ranked.slice(0, options.limit ?? DEFAULT_FIND_LIMIT).map((entry) => entry.key.node),
  };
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
 * The nodes that use a node as a value without calling it: they store it in a table, pass
 * it as an argument or assign it. A function that nothing calls is often reached this way.
 */
export function getUsers(index: GraphIndex, id: string, options: DeepOption = {}): EdgeHit[] {
  return incomingHits(index, id, 'references', options);
}

/** The nodes a node uses as values without calling them. */
export function getUses(index: GraphIndex, id: string, options: DeepOption = {}): EdgeHit[] {
  return outgoingHits(index, id, 'references', options);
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

/** A node with the lowercase texts a search compares against. */
interface SearchKey {
  node: CodeNode;
  label: string;
  id: string;
  /** First letter of each word of the label: `daa` for `DeepAgentsApp`. */
  initials: string;
}

const SEARCH_KEYS = new WeakMap<GraphIndex, SearchKey[]>();

/** The search texts of every node, built on the first search of a graph and kept with it. */
function searchKeys(index: GraphIndex): SearchKey[] {
  let keys = SEARCH_KEYS.get(index);
  if (!keys) {
    keys = index.graph.nodes.map((node) => ({
      node,
      label: node.label.toLowerCase(),
      id: node.id.toLowerCase(),
      initials: splitName(node.label)
        .map((word) => word[0] ?? '')
        .join(''),
    }));
    SEARCH_KEYS.set(index, keys);
  }
  return keys;
}

/**
 * Splits a name into its lowercase words: at `_`, `-`, `.`, spaces, and where a capital
 * follows a small letter or starts a new word after capitals (`HTTPServer` is `http`,
 * `server`). Digits stay with the word before them.
 * @param name - A label such as `_on_key_down`, `handleKeyDown` or `test_app.py`.
 * @returns The words, e.g. `['on', 'key', 'down']`.
 */
export function splitName(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((word) => word.toLowerCase());
}

/** A single letter is matched as written only: loosely, it would match almost every node. */
const MIN_LOOSE_LENGTH = 2;

/** Counted like skipped letters when a loose match does not begin with the name's first letter. */
const LATE_START_PENALTY = 3;

function scoreWord(key: SearchKey, word: string): { rank: number; gaps: number } | null {
  if (key.label === word) return { rank: 0, gaps: 0 };
  if (key.label.startsWith(word)) return { rank: 1, gaps: 0 };
  if (key.label.includes(word)) return { rank: 2, gaps: 0 };
  if (key.id.includes(word)) return { rank: 3, gaps: 0 };
  if (word.length < MIN_LOOSE_LENGTH) return null;
  if (key.initials.startsWith(word)) return { rank: 4, gaps: 0 };
  const inLabel = subsequenceGaps(word, key.label);
  if (inLabel !== null) {
    // A loose match that begins where the name begins is more likely the one meant.
    const fromStart = key.initials.startsWith(word[0] ?? '');
    return { rank: 5, gaps: inLabel + (fromStart ? 0 : LATE_START_PENALTY) };
  }
  // In an ID the letters must stay close: at most one skipped letter per letter of the word.
  const inId = subsequenceGaps(word, key.id);
  if (inId !== null && inId <= word.length) return { rank: 6, gaps: inId };
  return null;
}

/**
 * Finds the letters of `needle` in `text`, in order, and reports how many other letters
 * sit between the first and the last of them.
 * @returns The number of skipped letters in the tightest match that ends where the first
 *   match ends, or null when the letters do not all appear in order.
 */
export function subsequenceGaps(needle: string, text: string): number | null {
  let end = -1;
  let at = 0;
  for (let i = 0; i < text.length && at < needle.length; i++) {
    if (text[i] === needle[at]) {
      at += 1;
      end = i;
    }
  }
  if (at < needle.length) return null;
  // Walk back from the end to drop letters matched earlier than they had to be.
  let start = end;
  at = needle.length - 1;
  for (let i = end; i >= 0 && at >= 0; i--) {
    if (text[i] === needle[at]) {
      at -= 1;
      start = i;
    }
  }
  return end - start + 1 - needle.length;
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
