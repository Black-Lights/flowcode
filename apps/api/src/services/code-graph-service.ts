import { readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';

import {
  createGraphIndex,
  getChildren,
  getLevelView,
  getNodeDetails,
  hashText,
  indexProject,
  summarizeGraph,
} from '@flowcode/indexer';
import type { GraphIndex } from '@flowcode/indexer';
import { INDEX_STATE, PROJECT_NODE_ID } from '@flowcode/types';
import type {
  CodeGraph,
  CodeGraphSummary,
  CodeNode,
  IndexState,
  IndexStatus,
  LevelView,
  NodeDetails,
  NodeSource,
} from '@flowcode/types';

import { IndexNotReadyError, NotASourceNodeError, SourceUnavailableError } from '../local/errors';

const BOM = 0xfeff;

// ============================================================
//  Types
// ============================================================

export interface CodeGraphServiceOptions {
  /** The project folder. */
  root: string;
  /** Builds the graph. Replaced in tests. */
  index?: (root: string) => Promise<CodeGraph>;
  /** The current time. Replaced in tests. */
  now?: () => Date;
}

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
  /** @throws IndexNotReadyError | NodeNotFoundError */
  getLevel(nodeId: string): LevelView;
  /** @throws IndexNotReadyError | NodeNotFoundError */
  getDetails(nodeId: string): NodeDetails;
  /** @throws IndexNotReadyError | NodeNotFoundError | NotASourceNodeError | SourceUnavailableError */
  getSource(nodeId: string): NodeSource;
  /**
   * IDs of the direct children of a node.
   * @throws IndexNotReadyError | NodeNotFoundError
   */
  getChildIds(nodeId: string): string[];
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
  const index = options.index ?? ((folder: string) => indexProject(folder));
  const now = options.now ?? (() => new Date());

  let snapshot: Snapshot | null = null;
  let running: Promise<void> | null = null;
  let error: string | null = null;

  const requireIndex = (): GraphIndex => {
    if (!snapshot) throw new IndexNotReadyError(error ?? undefined);
    return snapshot.index;
  };

  const run = async (): Promise<void> => {
    const started = performance.now();
    try {
      const graph = await index(root);
      snapshot = {
        index: createGraphIndex(graph),
        summary: summarizeGraph(graph),
        indexedAt: now().toISOString(),
        durationMs: Math.round(performance.now() - started),
      };
      error = null;
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      running = null;
    }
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
      };
    },

    reindex(): Promise<void> {
      running ??= run();
      return running;
    },

    getLevel(nodeId: string): LevelView {
      return getLevelView(requireIndex(), nodeId);
    },

    getDetails(nodeId: string): NodeDetails {
      return getNodeDetails(requireIndex(), nodeId);
    },

    getChildIds(nodeId: string): string[] {
      return getChildren(requireIndex(), nodeId).map((child) => child.id);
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
      };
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
