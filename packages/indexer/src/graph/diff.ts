import type { CodeGraph, CodeNode, GraphDiff, NodeMove } from '@flowcode/types';

import type { GraphIndex } from './query';

/**
 * Compares the graph before a change on disk with the graph after it.
 *
 * Node IDs are made from paths, so moving or renaming a file gives every node in it a new
 * ID. Read plainly, that is a set of removed nodes and a set of added ones, and everything
 * keyed on the old IDs (saved positions, links, what an agent remembers) would be lost.
 * Every node carries a hash of its source text, so a removed node and an added node with
 * the same kind and hash are reported as one node that moved:
 *
 * 1. A removed file and an added file with the same hash are the same file.
 * 2. Every definition of that file moved with it, under the same name.
 * 3. Folders that disappeared and appeared around moved files moved too.
 * 4. A definition that left one file and arrived unchanged in another moved, when its
 *    kind, hash and name point to exactly one candidate on each side.
 *
 * A file that was moved and edited in the same change has a new hash: it is reported as
 * removed and added.
 *
 * @param before - The graph before the change.
 * @param after - The graph after it.
 * @returns The difference as sorted node IDs.
 */
export function diffGraphs(before: CodeGraph, after: CodeGraph): GraphDiff {
  const removed = new Set<string>();
  const added = new Set<string>();
  const changed: string[] = [];
  // Both lists are sorted by ID, so one walk over the two finds what left, what came and
  // what changed. A node that is the same object in both graphs (the builder hands back
  // the nodes of files it did not resolve again) needs no look at all.
  walkSorted(
    before.nodes,
    after.nodes,
    (node) => removed.add(node.id),
    (node) => added.add(node.id),
    (node, next) => {
      if (node !== next && differs(node, next)) changed.push(node.id);
    },
  );
  // The lookups by ID are only needed to tell a move from a removal and an addition.
  const moving = removed.size > 0 && added.size > 0;
  const old = moving ? new Map(before.nodes.map((node) => [node.id, node])) : NO_NODES;
  const now = moving ? new Map(after.nodes.map((node) => [node.id, node])) : NO_NODES;

  const moved: NodeMove[] = [];
  const move = (from: string, to: string): void => {
    if (!removed.has(from) || !added.has(to)) return;
    removed.delete(from);
    added.delete(to);
    moved.push({ from, to });
  };

  // 1 and 2: files with the same content, then what they define.
  const fileMoves = pairByKey(
    [...removed].flatMap((id) => fileOrNone(old.get(id))),
    [...added].flatMap((id) => fileOrNone(now.get(id))),
    (node) => node.hash ?? '',
    (node) => baseName(node.path),
  );
  for (const [from, to] of fileMoves) {
    const prefix = `${from.id}::`;
    for (const id of [...removed]) {
      if (id.startsWith(prefix)) move(id, `${to.id}${id.slice(from.id.length)}`);
    }
    move(from.id, to.id);

    // 3: the folders above the file, for as long as one disappeared and one appeared.
    let oldParent = parentOf(old, from);
    let newParent = parentOf(now, to);
    while (
      oldParent &&
      newParent &&
      oldParent.kind === 'folder' &&
      newParent.kind === 'folder' &&
      removed.has(oldParent.id) &&
      added.has(newParent.id)
    ) {
      move(oldParent.id, newParent.id);
      oldParent = parentOf(old, oldParent);
      newParent = parentOf(now, newParent);
    }
  }

  // 4: single definitions that arrived unchanged in another place.
  const isDefinition = (node: CodeNode | undefined): CodeNode[] =>
    node && node.hash !== null && node.kind !== 'file' ? [node] : [];
  const symbolMoves = pairByKey(
    [...removed].flatMap((id) => isDefinition(old.get(id))),
    [...added].flatMap((id) => isDefinition(now.get(id))),
    (node) => `${node.kind}|${node.hash ?? ''}|${node.label}`,
    null,
  );
  for (const [from, to] of symbolMoves) move(from.id, to.id);

  let edgesAdded = 0;
  let edgesRemoved = 0;
  walkSorted(
    before.edges,
    after.edges,
    () => (edgesRemoved += 1),
    () => (edgesAdded += 1),
    () => undefined,
  );

  return {
    added: [...added].sort(compare),
    removed: [...removed].sort(compare),
    changed: changed.sort(compare),
    moved: moved.sort((a, b) => compare(a.from, b.from)),
    edges: { added: edgesAdded, removed: edgesRemoved },
  };
}

/**
 * The places where the code changed: the added and changed nodes that hold no other added
 * or changed node. Editing one method changes the hash of the method, of its class and of
 * its file; only the method is the place a reader has to look at. A node whose child was
 * removed is such a place itself.
 * @param diff - The difference between two graphs.
 * @param index - The index of the graph after the change.
 * @returns Node IDs, sorted.
 */
export function getChangeLoci(diff: GraphDiff, index: GraphIndex): string[] {
  const touched = new Set([...diff.added, ...diff.changed]);
  const loci: string[] = [];
  for (const id of touched) {
    const node = index.nodes.get(id);
    // A folder has no code: it is only ever the way to a change, never the change.
    if (!node || node.hash === null) continue;
    const children = index.children.get(id) ?? [];
    if (!children.some((child) => touched.has(child.id))) loci.push(id);
  }
  return loci.sort(compare);
}

const NO_NODES: ReadonlyMap<string, CodeNode> = new Map();

/**
 * Walks two lists sorted by ID side by side.
 * @param onlyBefore - Called for an item whose ID is in the first list only.
 * @param onlyAfter - Called for an item whose ID is in the second list only.
 * @param both - Called for the two items of an ID that is in both.
 */
function walkSorted<T extends { id: string }>(
  before: readonly T[],
  after: readonly T[],
  onlyBefore: (item: T) => void,
  onlyAfter: (item: T) => void,
  both: (before: T, after: T) => void,
): void {
  let i = 0;
  let j = 0;
  while (i < before.length && j < after.length) {
    const a = before[i] as T;
    const b = after[j] as T;
    if (a === b || a.id === b.id) {
      both(a, b);
      i += 1;
      j += 1;
    } else if (a.id < b.id) {
      onlyBefore(a);
      i += 1;
    } else {
      onlyAfter(b);
      j += 1;
    }
  }
  while (i < before.length) onlyBefore(before[i++] as T);
  while (j < after.length) onlyAfter(after[j++] as T);
}

function differs(before: CodeNode, after: CodeNode): boolean {
  return (
    before.hash !== after.hash || before.signature !== after.signature || before.kind !== after.kind
  );
}

function fileOrNone(node: CodeNode | undefined): CodeNode[] {
  return node?.kind === 'file' && node.hash !== null ? [node] : [];
}

function parentOf(nodes: ReadonlyMap<string, CodeNode>, node: CodeNode): CodeNode | undefined {
  return node.parentId === null ? undefined : nodes.get(node.parentId);
}

/**
 * Pairs nodes that disappeared with nodes that appeared under the same key.
 * @param prefer - With several candidates on a side, pairs those that agree on this value
 *   first. With null, a key is paired only when it has exactly one node on each side.
 */
function pairByKey(
  gone: readonly CodeNode[],
  arrived: readonly CodeNode[],
  keyOf: (node: CodeNode) => string,
  prefer: ((node: CodeNode) => string) | null,
): [CodeNode, CodeNode][] {
  const byKey = new Map<string, { gone: CodeNode[]; arrived: CodeNode[] }>();
  const bucket = (key: string): { gone: CodeNode[]; arrived: CodeNode[] } => {
    let entry = byKey.get(key);
    if (!entry) {
      entry = { gone: [], arrived: [] };
      byKey.set(key, entry);
    }
    return entry;
  };
  for (const node of gone) bucket(keyOf(node)).gone.push(node);
  for (const node of arrived) bucket(keyOf(node)).arrived.push(node);

  const pairs: [CodeNode, CodeNode][] = [];
  for (const entry of byKey.values()) {
    if (entry.gone.length === 0 || entry.arrived.length === 0) continue;
    if (prefer === null) {
      const [from] = entry.gone;
      const [to] = entry.arrived;
      if (entry.gone.length === 1 && entry.arrived.length === 1 && from && to) {
        pairs.push([from, to]);
      }
      continue;
    }
    const left = [...entry.gone].sort((a, b) => compare(a.id, b.id));
    const right = [...entry.arrived].sort((a, b) => compare(a.id, b.id));
    // First the pairs that kept their file name, then the rest in order.
    for (const from of [...left]) {
      const at = right.findIndex((to) => prefer(to) === prefer(from));
      const [to] = at < 0 ? [] : right.splice(at, 1);
      if (!to) continue;
      left.splice(left.indexOf(from), 1);
      pairs.push([from, to]);
    }
    while (left.length > 0 && right.length > 0) {
      const from = left.shift();
      const to = right.shift();
      if (from && to) pairs.push([from, to]);
    }
  }
  return pairs;
}

function baseName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
