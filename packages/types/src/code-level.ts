import { z } from 'zod';

import {
  CallStatsSchema,
  CodeEdgeKindSchema,
  CodeLanguageSchema,
  CodeNodeKindSchema,
  CodeNodeSchema,
  EdgeConfidenceSchema,
  SourceRangeSchema,
} from './code-graph';
import type {
  CallStats,
  CodeEdgeKind,
  CodeLanguage,
  CodeNode,
  CodeNodeKind,
  EdgeConfidence,
  SourceRange,
} from './code-graph';

// ============================================================
//  Const Objects (Not Enums!)
// ============================================================

/** How the API server runs. `local` serves one project folder with no accounts. */
export const APP_MODE = {
  LOCAL: 'local',
  CLOUD: 'cloud',
} as const;

export type AppMode = (typeof APP_MODE)[keyof typeof APP_MODE];

export const INDEX_STATE = {
  INDEXING: 'indexing',
  READY: 'ready',
  FAILED: 'failed',
} as const;

export type IndexState = (typeof INDEX_STATE)[keyof typeof INDEX_STATE];

/** Version of the layout sidecar file format. */
export const LAYOUT_SIDECAR_VERSION = '1.0';

/** Where the layout sidecar lives, relative to the project root. */
export const LAYOUT_SIDECAR_PATH = '.flowcode/layout.json';

// ============================================================
//  Interfaces: one level of the canvas
// ============================================================

/** Position of a block on the canvas, in canvas units. */
export interface LevelPosition {
  x: number;
  y: number;
}

/** One step of the path from the project node down to a node. */
export interface LevelCrumb {
  id: string;
  label: string;
  kind: CodeNodeKind;
}

/**
 * A direct child of the level's container, drawn as one block. A block stands for the
 * node and everything inside it.
 */
export interface LevelBlock {
  /** The node, unchanged from the graph. Its `callStats` cover its own call sites only. */
  node: CodeNode;
  /** Call sites of the node and of everything inside it. Null when it holds no code. */
  calls: CallStats | null;
  /** Graph edges between this block and something outside the level's container. */
  external: { in: number; out: number };
}

/**
 * Every graph edge that runs from inside one block to inside another, drawn as one edge.
 * `count = exact + heuristic`, and `kinds` sums to `count`.
 */
export interface LiftedEdge {
  /** `${source}=>${target}`. */
  id: string;
  /** ID of the block that holds the edges' sources. */
  source: string;
  /** ID of the block that holds the edges' targets. Never the same block as `source`. */
  target: string;
  /** Number of underlying graph edges. */
  count: number;
  kinds: Partial<Record<CodeEdgeKind, number>>;
  /** Underlying edges resolved through the code's own bindings. */
  exact: number;
  /** Underlying edges matched by name only. The lifted edge is a guess when `exact` is 0. */
  heuristic: number;
}

/** The children of one container node with the edges between them. */
export interface LevelView {
  container: CodeNode;
  /** From the project node down to the container, both included. */
  breadcrumbs: LevelCrumb[];
  /** In source order: folders and files by path, definitions by line. */
  blocks: LevelBlock[];
  /** Sorted by ID. Edges that stay inside one block are left out. */
  edges: LiftedEdge[];
  /** Saved block positions by node ID. Empty when the level has never been arranged. */
  positions: Record<string, LevelPosition>;
}

// ============================================================
//  Interfaces: one node
// ============================================================

/** The node at the far end of a link, with enough to show it and to open its level. */
export interface NodeLinkEnd extends LevelCrumb {
  parentId: string | null;
  path: string;
}

/** One graph edge seen from a node. */
export interface NodeLink {
  /** The node at the other end. */
  node: NodeLinkEnd;
  kind: CodeEdgeKind;
  confidence: EdgeConfidence;
  /** 1-based lines in the source node's file. */
  lines: number[];
  /** The node inside the asked node that the edge touches, or null when it is the node itself. */
  member: string | null;
}

/** A list cut to a limit. `total` counts every link, `items` holds the first ones. */
export interface NodeLinkList {
  total: number;
  items: NodeLink[];
}

/** Details of one node, treating it as a block: edges inside it are left out. */
export interface NodeDetails {
  node: CodeNode;
  breadcrumbs: LevelCrumb[];
  /** Call sites of the node and of everything inside it. Null when it holds no code. */
  calls: CallStats | null;
  /** Edges that start inside the node and end outside it. */
  outgoing: NodeLinkList;
  /** Edges that start outside the node and end inside it. */
  incoming: NodeLinkList;
}

/** The text of the file that defines a node. */
export interface NodeSource {
  nodeId: string;
  /** POSIX path relative to the project root. */
  path: string;
  language: CodeLanguage;
  /** Where the node sits in `text`. */
  range: SourceRange;
  /** The whole file as it is on disk now. */
  text: string;
  /** True when the file has changed since it was indexed, so `range` may be off. */
  stale: boolean;
}

// ============================================================
//  Interfaces: the index and the layout sidecar
// ============================================================

/** Counts for a whole graph, including how many call sites were dropped. */
export interface CodeGraphSummary {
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

/** State of the server's in-memory index of the open project. */
export interface IndexStatus {
  status: IndexState;
  /** Name of the project folder. */
  rootName: string;
  /** Absolute path of the project folder on the machine that runs the server. */
  rootPath: string;
  rootId: string;
  /** ISO time the current graph was built. Held by the server, never part of the graph. */
  indexedAt: string | null;
  durationMs: number | null;
  /** Null until the first index finishes. */
  summary: CodeGraphSummary | null;
  /** Why the last index failed, or null. */
  error: string | null;
}

/** Answer of the health route. */
export interface HealthStatus {
  status: 'ok';
  mode: AppMode;
}

/**
 * The layout sidecar, `.flowcode/layout.json` in the project folder. It is the only thing
 * stored beside the code: where the user put each block.
 */
export interface LayoutSidecar {
  version: typeof LAYOUT_SIDECAR_VERSION;
  /** Position of a block inside its parent's level, by node ID. */
  positions: Record<string, LevelPosition>;
}

/** Body of `PUT /layout/:nodeId`. */
export interface SaveLayoutRequest {
  /** Positions of blocks of that level, by node ID. */
  positions: Record<string, LevelPosition>;
}

export interface SaveLayoutResult {
  /** Number of positions now stored for the level. */
  saved: number;
}

// ============================================================
//  Zod Schemas (Mirror Every Interface)
// ============================================================

export const AppModeSchema = z.enum(['local', 'cloud']);

export const IndexStateSchema = z.enum(['indexing', 'ready', 'failed']);

export const LevelPositionSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

export const LevelCrumbSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  kind: CodeNodeKindSchema,
});

export const LevelBlockSchema = z.object({
  node: CodeNodeSchema,
  calls: CallStatsSchema.nullable(),
  external: z.object({
    in: z.number().int().min(0),
    out: z.number().int().min(0),
  }),
});

const EdgeKindCountsSchema = z.record(CodeEdgeKindSchema, z.number().int().min(1));

export const LiftedEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
  count: z.number().int().min(1),
  kinds: EdgeKindCountsSchema,
  exact: z.number().int().min(0),
  heuristic: z.number().int().min(0),
});

const PositionsSchema = z.record(z.string().min(1), LevelPositionSchema);

export const LevelViewSchema = z.object({
  container: CodeNodeSchema,
  breadcrumbs: z.array(LevelCrumbSchema).min(1),
  blocks: z.array(LevelBlockSchema),
  edges: z.array(LiftedEdgeSchema),
  positions: PositionsSchema,
});

export const NodeLinkEndSchema = LevelCrumbSchema.extend({
  parentId: z.string().nullable(),
  path: z.string(),
});

export const NodeLinkSchema = z.object({
  node: NodeLinkEndSchema,
  kind: CodeEdgeKindSchema,
  confidence: EdgeConfidenceSchema,
  lines: z.array(z.number().int().min(1)),
  member: z.string().nullable(),
});

export const NodeLinkListSchema = z.object({
  total: z.number().int().min(0),
  items: z.array(NodeLinkSchema),
});

export const NodeDetailsSchema = z.object({
  node: CodeNodeSchema,
  breadcrumbs: z.array(LevelCrumbSchema).min(1),
  calls: CallStatsSchema.nullable(),
  outgoing: NodeLinkListSchema,
  incoming: NodeLinkListSchema,
});

export const NodeSourceSchema = z.object({
  nodeId: z.string().min(1),
  path: z.string().min(1),
  language: CodeLanguageSchema,
  range: SourceRangeSchema,
  text: z.string(),
  stale: z.boolean(),
});

export const CodeGraphSummarySchema = z.object({
  files: z.number().int().min(0),
  nodes: z.number().int().min(0),
  edges: z.number().int().min(0),
  edgesByKind: EdgeKindCountsSchema,
  heuristicEdges: z.number().int().min(0),
  callSites: z.number().int().min(0),
  resolvedCalls: z.number().int().min(0),
  ambiguousCalls: z.number().int().min(0),
  unmatchedCalls: z.number().int().min(0),
  externalImports: z.number().int().min(0),
  diagnostics: z.number().int().min(0),
});

export const IndexStatusSchema = z.object({
  status: IndexStateSchema,
  rootName: z.string(),
  rootPath: z.string(),
  rootId: z.string().min(1),
  indexedAt: z.string().nullable(),
  durationMs: z.number().min(0).nullable(),
  summary: CodeGraphSummarySchema.nullable(),
  error: z.string().nullable(),
});

export const HealthStatusSchema = z.object({
  status: z.literal('ok'),
  mode: AppModeSchema,
});

export const LayoutSidecarSchema = z.object({
  version: z.literal(LAYOUT_SIDECAR_VERSION),
  positions: PositionsSchema,
});

export const SaveLayoutRequestSchema = z.object({
  positions: PositionsSchema,
});

export const SaveLayoutResultSchema = z.object({
  saved: z.number().int().min(0),
});

// ============================================================
//  Helpers
// ============================================================

/**
 * Creates a lifted edge ID. There is one lifted edge per ordered pair of blocks.
 * @param source - ID of the source block.
 * @param target - ID of the target block.
 * @returns A deterministic ID.
 */
export function createLiftedEdgeId(source: string, target: string): string {
  return `${source}=>${target}`;
}

/**
 * Tells whether a lifted edge is a guess: none of the graph edges behind it was resolved
 * through the code's own bindings.
 * @param edge - The lifted edge.
 * @returns True when the edge should be drawn as uncertain.
 */
export function isHeuristicLiftedEdge(edge: Pick<LiftedEdge, 'exact'>): boolean {
  return edge.exact === 0;
}

/**
 * Checks if the given data matches the LevelView schema.
 * @param data - Unknown data to validate.
 * @returns True if the data is a valid LevelView.
 */
export function isLevelView(data: unknown): data is LevelView {
  return LevelViewSchema.safeParse(data).success;
}

/**
 * Checks if the given data matches the LayoutSidecar schema.
 * @param data - Unknown data to validate.
 * @returns True if the data is a valid LayoutSidecar.
 */
export function isLayoutSidecar(data: unknown): data is LayoutSidecar {
  return LayoutSidecarSchema.safeParse(data).success;
}
