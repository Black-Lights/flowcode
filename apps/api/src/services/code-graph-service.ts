import { readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';

import {
  NodeNotFoundError,
  createGraphIndex,
  createProjectIndexer,
  diffGraphs,
  getChangeLoci,
  getChildren,
  getLevelBlockIds,
  getLevelGroups,
  getLevelView,
  getNodeDetails,
  hashText,
  searchNodes,
  summarizeGraph,
} from '@flowcode/indexer';
import type { GraphIndex, ProjectIndexer } from '@flowcode/indexer';
import {
  GROUP_KIND,
  INDEX_STATE,
  PROJECT_NODE_ID,
  isEmptyGraphDiff,
  parseGroupId,
} from '@flowcode/types';
import type {
  CodeGraph,
  CodeGraphSummary,
  CodeNode,
  GraphDiff,
  IndexState,
  IndexStatus,
  LevelView,
  NodeDetails,
  NodeSource,
  SaveSourceResult,
  SearchResult,
} from '@flowcode/types';

import {
  IndexNotReadyError,
  NotASourceNodeError,
  SourceConflictError,
  SourceUnavailableError,
  SourceWriteError,
} from '../local/errors';

const BOM = 0xfeff;

const SEARCH_LIMIT = { DEFAULT: 30, MAX: 100 } as const;

/** Which blocks of a level a layout request is about. */
export const LAYOUT_SCOPE = {
  /** The level's own blocks: a node's children, or a group's members. */
  BLOCKS: 'blocks',
  /** The virtual groups of a node's level, as its groups view draws them. */
  GROUPS: 'groups',
  /** Both. */
  ANY: 'any',
} as const;

export type LayoutScope = (typeof LAYOUT_SCOPE)[keyof typeof LAYOUT_SCOPE];

// ============================================================
//  Types
// ============================================================

/** What a change of files on disk did to the graph. */
export interface GraphChange {
  /** The files that changed, as POSIX paths relative to the project. Empty for a full index. */
  paths: string[];
  diff: GraphDiff;
  /** Milliseconds it took to read the files and rebuild the graph. */
  tookMs: number;
}

export interface CodeGraphServiceOptions {
  /** The project folder. */
  root: string;
  /**
   * Builds the graph. Replaced in tests. Without it the service keeps a project indexer,
   * which parses only the files that changed since its last run.
   */
  index?: (root: string) => Promise<CodeGraph>;
  /** The current time. Replaced in tests. */
  now?: () => Date;
  /**
   * Keep the facts of every file in the project's `.flowcode/cache/` folder, so that the
   * next start reads only the files that changed. Off unless asked for: it writes into
   * the project folder.
   */
  cache?: boolean;
}

/** How long after the last change the fact cache is written. */
const CACHE_SAVE_DELAY_MS = 5000;

/**
 * Holds the code graph of one project folder in memory. The folder is indexed when asked
 * (at server start and on a manual refresh) and every query is answered from memory.
 */
export interface CodeGraphService {
  /** State of the index. Never throws. */
  getStatus(): IndexStatus;
  /**
   * Starts indexing the folder, or joins the run in progress. The previous graph keeps
   * answering queries until the new one is ready.
   * @returns A promise that settles when the run ends. It never rejects: a failure is
   *   reported by `getStatus()`.
   */
  reindex(): Promise<void>;
  /**
   * Reads files that changed on disk and rebuilds the graph from them and the cached facts
   * of all other files. Runs after any indexing already under way.
   * @param paths - POSIX paths relative to the project root.
   * @returns What changed in the graph, or null when nothing did or the run failed.
   */
  applyChanges(paths: readonly string[]): Promise<GraphChange | null>;
  /**
   * Writes the fact cache now, when the service keeps one. Called when the server stops,
   * so that the next start does not parse what this run already parsed.
   */
  saveCache(): Promise<void>;
  /**
   * Calls a listener after every run that changed the graph, a full index included.
   * @returns A function that removes the listener.
   */
  onChange(listener: (change: GraphChange) => void): () => void;
  /**
   * Marks changed places as looked at, so their blocks are no longer marked.
   * @param nodeId - A node or a virtual group: everything in it is marked as seen. Null
   *   marks every change in the project.
   * @returns The number of changed places still not looked at.
   * @throws IndexNotReadyError | NodeNotFoundError
   */
  markSeen(nodeId: string | null): number;
  /**
   * One level. The ID is a node's, or a virtual group's for the level of that group.
   * @param options - `groups` shows a large level as its groups.
   * @throws IndexNotReadyError | NodeNotFoundError
   */
  getLevel(nodeId: string, options?: { groups?: boolean }): LevelView;
  /**
   * Searches the whole project by name and path.
   * @param limit - Most hits to return; 30 when omitted, never more than 100.
   * @throws IndexNotReadyError
   */
  search(text: string, limit?: number): SearchResult;
  /** @throws IndexNotReadyError | NodeNotFoundError */
  getDetails(nodeId: string): NodeDetails;
  /** @throws IndexNotReadyError | NodeNotFoundError | NotASourceNodeError | SourceUnavailableError */
  getSource(nodeId: string): NodeSource;
  /**
   * Writes the edited file of a node. The file is written only when it still has the hash
   * the edit started from; it is written beside itself and renamed into place, so a crash
   * leaves either the old file or the new one. The graph is rebuilt right after.
   * @param text - The new text of the whole file.
   * @param baseHash - `hash` of the `NodeSource` the edit started from.
   * @throws IndexNotReadyError | NodeNotFoundError | NotASourceNodeError
   * @throws SourceUnavailableError when the file is gone
   * @throws SourceConflictError when the file changed on disk since it was read
   * @throws SourceWriteError when the file is outside the project or cannot be written
   */
  saveSource(nodeId: string, text: string, baseHash: string): SaveSourceResult;
  /**
   * The sidecar key of every block a level can show, by block ID. A block of a node's
   * level is stored under its own ID. A block shown in a group's level is stored under
   * the group's ID and its own, so placing it there does not move it in the level of all
   * blocks.
   * @throws IndexNotReadyError | NodeNotFoundError
   */
  getLayoutKeys(levelId: string, scope: LayoutScope): Map<string, string>;
}

interface Snapshot {
  index: GraphIndex;
  summary: CodeGraphSummary;
  indexedAt: string;
  durationMs: number;
}

// ============================================================
//  Service
// ============================================================

/**
 * Creates the in-memory graph service for a project folder. Nothing is indexed until
 * `reindex()` is called.
 * @param options - The project folder and test seams.
 * @returns The service.
 */
export function createCodeGraphService(options: CodeGraphServiceOptions): CodeGraphService {
  const root = resolve(options.root);
  const now = options.now ?? (() => new Date());

  let snapshot: Snapshot | null = null;
  let running: Promise<void> | null = null;
  let error: string | null = null;
  /** Runs are done one after the other, in the order they were asked for. */
  let queue: Promise<unknown> = Promise.resolve();
  let indexer: Promise<ProjectIndexer> | null = null;
  const listeners = new Set<(change: GraphChange) => void>();

  /** Changed places nobody has looked at yet, by node ID. */
  const unseen = new Set<string>();
  /** For every node, how many unseen places it is or holds. Rebuilt when `unseen` changes. */
  let unseenBelow: Map<string, number> | null = null;

  const requireIndex = (): GraphIndex => {
    if (!snapshot) throw new IndexNotReadyError(error ?? undefined);
    return snapshot.index;
  };

  /** Builds the graph: everything when `paths` is null, else only what those files changed. */
  const produce = async (paths: readonly string[] | null): Promise<CodeGraph> => {
    if (options.index) return options.index(root);
    indexer ??= createProjectIndexer(root, { cache: options.cache === true });
    const project = await indexer;
    if (paths !== null) {
      const updated = await project.update(paths);
      saveCacheLater();
      return updated.graph;
    }
    // The first index trusts what the cache says about unchanged files. An index the user
    // asks for reads every file: that is what asking again is for.
    const indexed = await project.indexAll({ fresh: snapshot !== null });
    void project.saveCache();
    return indexed.graph;
  };

  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  /** Writes the fact cache a little after the last change, not after every one. */
  const saveCacheLater = (): void => {
    if (options.cache !== true) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      void indexer?.then((project) => project.saveCache());
    }, CACHE_SAVE_DELAY_MS);
    // A pending save must not keep the server alive.
    saveTimer.unref();
  };

  /** One run: build the graph, compare it with the one before, and tell the listeners. */
  const run = async (paths: readonly string[] | null): Promise<GraphChange | null> => {
    const started = performance.now();
    try {
      const graph = await produce(paths);
      const previous = snapshot;
      const next: Snapshot = {
        index: createGraphIndex(graph),
        summary: summarizeGraph(graph),
        indexedAt: now().toISOString(),
        durationMs: Math.round(performance.now() - started),
      };
      snapshot = next;
      error = null;
      if (!previous) return null;

      const diff = diffGraphs(previous.index.graph, graph);
      if (isEmptyGraphDiff(diff)) return null;
      // A place that moved is the same place under a new ID; one that is gone is gone.
      for (const { from, to } of diff.moved) {
        if (unseen.delete(from)) unseen.add(to);
      }
      for (const id of unseen) if (!next.index.nodes.has(id)) unseen.delete(id);
      for (const id of getChangeLoci(diff, next.index)) unseen.add(id);
      unseenBelow = null;

      const change: GraphChange = {
        paths: [...(paths ?? [])],
        diff,
        tookMs: Math.round(performance.now() - started),
      };
      for (const listener of listeners) listener(change);
      return change;
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
      return null;
    }
  };

  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    const result = queue.then(task);
    queue = result.catch(() => undefined);
    return result;
  };

  /** Counts, for every node, the unseen places it is or holds. */
  const countsBelow = (graphIndex: GraphIndex): Map<string, number> => {
    if (unseenBelow) return unseenBelow;
    const counts = new Map<string, number>();
    for (const id of unseen) {
      let node = graphIndex.nodes.get(id);
      while (node) {
        counts.set(node.id, (counts.get(node.id) ?? 0) + 1);
        node = node.parentId === null ? undefined : graphIndex.nodes.get(node.parentId);
      }
    }
    unseenBelow = counts;
    return counts;
  };

  let knownRealRoot: string | null = null;
  /** The project folder with links resolved, to compare real file locations against. */
  const realRoot = (): string => {
    knownRealRoot ??= realpathSync(root);
    return knownRealRoot;
  };

  /** The nodes an ID stands for: the node itself, or the blocks of a virtual group. */
  const membersOf = (graphIndex: GraphIndex, id: string): string[] => {
    if (graphIndex.nodes.has(id)) return [id];
    const parsed = parseGroupId(id);
    const group = parsed
      ? getLevelGroups(graphIndex, parsed.containerId)?.groups.find((entry) => entry.id === id)
      : undefined;
    if (!group) throw new NodeNotFoundError(id);
    return group.memberIds;
  };

  return {
    getStatus(): IndexStatus {
      let status: IndexState = INDEX_STATE.READY;
      if (running) status = INDEX_STATE.INDEXING;
      else if (error !== null || !snapshot) status = INDEX_STATE.FAILED;
      return {
        status,
        rootName: snapshot?.index.graph.rootName ?? basename(root),
        rootPath: root,
        rootId: snapshot?.index.graph.rootId ?? PROJECT_NODE_ID,
        indexedAt: snapshot?.indexedAt ?? null,
        durationMs: snapshot?.durationMs ?? null,
        summary: snapshot?.summary ?? null,
        error: running ? null : (error ?? (snapshot ? null : 'The project has not been indexed')),
        unseenChanges: unseen.size,
      };
    },

    reindex(): Promise<void> {
      running ??= enqueue(() => run(null)).then(() => {
        running = null;
      });
      return running;
    },

    applyChanges(paths: readonly string[]): Promise<GraphChange | null> {
      return enqueue(() => run(paths));
    },

    async saveCache(): Promise<void> {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = null;
      await (await indexer)?.saveCache();
    },

    onChange(listener: (change: GraphChange) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    markSeen(nodeId: string | null): number {
      const graphIndex = requireIndex();
      if (nodeId === null) {
        unseen.clear();
      } else {
        const seen = new Set(membersOf(graphIndex, nodeId));
        for (const id of unseen) {
          let node = graphIndex.nodes.get(id);
          while (node && !seen.has(node.id)) {
            node = node.parentId === null ? undefined : graphIndex.nodes.get(node.parentId);
          }
          if (node) unseen.delete(id);
        }
      }
      unseenBelow = null;
      return unseen.size;
    },

    getLevel(nodeId: string, levelOptions: { groups?: boolean } = {}): LevelView {
      const graphIndex = requireIndex();
      const view = getLevelView(graphIndex, nodeId, levelOptions);
      if (unseen.size === 0) return view;

      const counts = countsBelow(graphIndex);
      return {
        ...view,
        blocks: view.blocks.map((block) => {
          const ids =
            block.node.kind === GROUP_KIND ? membersOf(graphIndex, block.node.id) : [block.node.id];
          const changes = ids.reduce((sum, id) => sum + (counts.get(id) ?? 0), 0);
          return changes > 0 ? { ...block, changes } : block;
        }),
      };
    },

    search(text: string, limit: number = SEARCH_LIMIT.DEFAULT): SearchResult {
      const query = text.trim();
      const outcome = searchNodes(requireIndex(), query, {
        limit: Math.max(1, Math.min(SEARCH_LIMIT.MAX, Math.floor(limit))),
      });
      return {
        query,
        total: outcome.total,
        items: outcome.nodes.map((node) => ({
          id: node.id,
          label: node.label,
          kind: node.kind,
          parentId: node.parentId,
          path: node.path,
          line: node.range?.startLine ?? null,
        })),
      };
    },

    getDetails(nodeId: string): NodeDetails {
      return getNodeDetails(requireIndex(), nodeId);
    },

    getLayoutKeys(levelId: string, scope: LayoutScope): Map<string, string> {
      const graphIndex = requireIndex();
      const blockIds = getLevelBlockIds(graphIndex, levelId);
      const keys = new Map<string, string>();
      if (!graphIndex.nodes.has(levelId)) {
        // A group's level. It has no groups of its own.
        if (scope !== LAYOUT_SCOPE.GROUPS) {
          for (const id of blockIds) keys.set(id, `${levelId}|${id}`);
        }
        return keys;
      }
      if (scope !== LAYOUT_SCOPE.GROUPS) for (const id of blockIds) keys.set(id, id);
      if (scope !== LAYOUT_SCOPE.BLOCKS) {
        for (const group of getLevelGroups(graphIndex, levelId)?.groups ?? []) {
          keys.set(group.id, group.id);
        }
      }
      return keys;
    },

    getSource(nodeId: string): NodeSource {
      const graphIndex = requireIndex();
      // getNodeDetails would do more work than needed; getChildren validates the ID.
      getChildren(graphIndex, nodeId);
      const node = graphIndex.nodes.get(nodeId);
      if (!node?.range || node.language === null) throw new NotASourceNodeError(nodeId);

      // The path comes from the graph, never from the request, so it stays inside the root.
      let raw: string;
      try {
        raw = readFileSync(resolve(root, node.path), 'utf8');
      } catch {
        throw new SourceUnavailableError(nodeId, node.path);
      }
      const file = fileOf(graphIndex, node);
      return {
        nodeId,
        path: node.path,
        language: node.language,
        range: node.range,
        text: raw.charCodeAt(0) === BOM ? raw.slice(1) : raw,
        stale: file?.hash !== hashText(raw),
        hash: hashText(raw),
      };
    },

    saveSource(nodeId: string, text: string, baseHash: string): SaveSourceResult {
      const graphIndex = requireIndex();
      getChildren(graphIndex, nodeId);
      const node = graphIndex.nodes.get(nodeId);
      if (!node?.range || node.language === null) throw new NotASourceNodeError(nodeId);

      // The path comes from the graph, never from the request. The scan does not follow
      // links, but the file may have been replaced by one since: check where it really is.
      const target = resolve(root, node.path);
      let raw: string;
      try {
        const real = realpathSync(target);
        if (real !== realRoot() && !real.startsWith(realRoot() + sep)) {
          throw new SourceWriteError(`${node.path} is not inside the project folder`, { nodeId });
        }
        raw = readFileSync(real, 'utf8');
      } catch (cause) {
        if (cause instanceof SourceWriteError) throw cause;
        throw new SourceUnavailableError(nodeId, node.path);
      }

      const hasBom = raw.charCodeAt(0) === BOM;
      const diskHash = hashText(raw);
      if (diskHash !== baseHash) {
        throw new SourceConflictError({
          path: node.path,
          text: hasBom ? raw.slice(1) : raw,
          hash: diskHash,
        });
      }

      // A file that began with a byte-order mark keeps it.
      const next = hasBom && text.charCodeAt(0) !== BOM ? String.fromCharCode(BOM) + text : text;
      const temporary = join(dirname(target), `.${basename(target)}.flowcode-tmp`);
      try {
        writeFileSync(temporary, next, 'utf8');
        renameSync(temporary, target);
      } catch (cause) {
        throw new SourceWriteError(
          `Cannot write ${node.path}: ${cause instanceof Error ? cause.message : String(cause)}`,
          { nodeId, path: node.path },
        );
      }
      // Do not wait for the watcher: the graph follows the save at once.
      void enqueue(() => run([node.path]));
      return { path: node.path, hash: hashText(next) };
    },
  };
}

/** The file node that holds a node: the node itself, or its nearest file ancestor. */
function fileOf(index: GraphIndex, node: CodeNode): CodeNode | null {
  let current: CodeNode | undefined = node;
  while (current && current.kind !== 'file') {
    current = current.parentId === null ? undefined : index.nodes.get(current.parentId);
  }
  return current ?? null;
}
