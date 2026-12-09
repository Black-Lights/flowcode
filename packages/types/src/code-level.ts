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
import { FlowGraphSchema } from './graph';
import type { FlowGraph } from './graph';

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

/**
 * A level with more blocks than this is large: it opens as a list instead of a drawing,
 * and its blocks are divided into virtual groups.
 */
export const LARGE_LEVEL_BLOCKS = 150;

/** How one level is shown. */
export const LEVEL_VIEW_MODE = {
  /** Every block of the level on the canvas. */
  DRAWING: 'drawing',
  /** One row per block, sortable. */
  LIST: 'list',
  /** The level's virtual groups on the canvas, one block per group. */
  GROUPS: 'groups',
} as const;

export type LevelViewMode = (typeof LEVEL_VIEW_MODE)[keyof typeof LEVEL_VIEW_MODE];

/**
 * The kind of a block that stands for a virtual group. A group exists only in a level
 * view: it is never a node of the graph, so it is not a `CodeNodeKind`.
 */
export const GROUP_KIND = 'group';

/** What a block of a level can be: a node of the graph, or a virtual group of them. */
export type LevelNodeKind = CodeNodeKind | typeof GROUP_KIND;

/** How the blocks of a large level were divided into groups. */
export const GROUPING_METHOD = {
  /** By the first words of their names. */
  PREFIX: 'prefix',
  /** By which of them call each other. */
  CALLS: 'calls',
} as const;

export type GroupingMethod = (typeof GROUPING_METHOD)[keyof typeof GROUPING_METHOD];

/** Written between a container's node ID and the key of one of its virtual groups. */
export const GROUP_ID_SEPARATOR = '#';

/** Key of the group that holds the blocks no other group took. */
export const REST_GROUP_KEY = 'rest';

// ============================================================
//  Interfaces: one level of the canvas
// ============================================================

/** Position of a block on the canvas, in canvas units. */
export interface LevelPosition {
  x: number;
  y: number;
}

/**
 * A node as a level shows it: a node of the graph, unchanged, or the stand-in for a
 * virtual group. A group's `id` is a group ID (`createGroupId`), its `parentId` is the
 * container it divides, and it has no code of its own.
 */
export interface LevelNode extends Omit<CodeNode, 'kind'> {
  kind: LevelNodeKind;
}

/** One step of the path from the project node down to a node. */
export interface LevelCrumb {
  id: string;
  label: string;
  kind: LevelNodeKind;
}

/**
 * A direct child of the level's container, drawn as one block. A block stands for the
 * node and everything inside it.
 */
export interface LevelBlock {
  /** The node, unchanged from the graph. Its `callStats` cover its own call sites only. */
  node: LevelNode;
  /** Call sites of the node and of everything inside it. Null when it holds no code. */
  calls: CallStats | null;
  /** Graph edges between this block and something outside the level. */
  external: { in: number; out: number };
  /** ID of the virtual group this block belongs to. Absent when its level has no groups. */
  group?: string;
  /** Labels of the blocks a group stands for, in source order. On group blocks only. */
  members?: string[];
  /**
   * Changed places in or below this block that nobody has looked at since the files
   * changed on disk. Absent when there are none.
   */
  changes?: number;
}

/** One virtual group of a level, as the level's own summary lists it. */
export interface LevelGroupInfo {
  /** The group ID: the container's ID, `#`, and the group's key. */
  id: string;
  label: string;
  /** Number of blocks in the group. */
  size: number;
}

/**
 * How a large level is divided into virtual groups. The groups are part of the view
 * only: the graph and its node IDs know nothing of them.
 */
export interface LevelGrouping {
  method: GroupingMethod;
  /** In the order the groups are shown: by the position of their first block. */
  groups: LevelGroupInfo[];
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

/** Which way the edges of a boundary pin run. */
export const PIN_SIDE = {
  /** The outside block uses blocks of this level: its edges come in. */
  IN: 'in',
  /** Blocks of this level use the outside block: their edges go out. */
  OUT: 'out',
} as const;

export type PinSide = (typeof PIN_SIDE)[keyof typeof PIN_SIDE];

/** Most pins a level shows on one side. The outside blocks with the most edges get them. */
export const MAX_PINS_PER_SIDE = 8;

/**
 * Creates the ID of a boundary pin. It is not a node ID: a pin exists only in the view of
 * one level.
 */
export function createPinId(side: PinSide, nodeId: string): string {
  return `pin:${side}:${nodeId}`;
}

/**
 * A pin on the edge of a level, like the pin of a sub-circuit: it stands for one block
 * outside the level that the level's blocks have edges with.
 *
 * The outside block is taken at the nearest level the two share. From inside the file
 * `rules.py`, an edge to a function in `obs.py` of the same folder leads to the pin
 * `obs.py`; an edge from a test in `tests/` leads to the pin `tests`.
 */
export interface LevelPin {
  /** `createPinId(side, node.id)`. */
  id: string;
  side: PinSide;
  /** The outside block the pin stands for. */
  node: CodeNode;
  /** Number of graph edges between the outside block and the level's blocks, on this side. */
  count: number;
}

/** What leaves a level: its pins and the edges between them and the level's blocks. */
export interface LevelBoundary {
  /** At most `MAX_PINS_PER_SIDE` per side: incoming first, each side by count. */
  pins: LevelPin[];
  /**
   * Lifted edges with a pin at one end and a block of the level at the other: a pin is
   * the source on the incoming side and the target on the outgoing side.
   */
  edges: LiftedEdge[];
  /** Outside blocks that got no pin, and the graph edges they stand for, per side. */
  hidden: Record<PinSide, { pins: number; edges: number }>;
}

/** The children of one container node with the edges between them. */
export interface LevelView {
  /** The node whose children are shown, or the stand-in of a group for a group's level. */
  container: LevelNode;
  /** From the project node down to the container, both included. */
  breadcrumbs: LevelCrumb[];
  /** In source order: folders and files by path, definitions by line. */
  blocks: LevelBlock[];
  /** Sorted by ID. Edges that stay inside one block are left out. */
  edges: LiftedEdge[];
  /** Saved block positions by block ID. Empty when the level has never been arranged. */
  positions: Record<string, LevelPosition>;
  /** The virtual groups of the container's level, or null when it is not a large level. */
  grouping: LevelGrouping | null;
  /** The edges that leave the level, drawn to pins on its edge. */
  boundary: LevelBoundary;
}

/** The boundary of a level nothing leaves. */
export function emptyBoundary(): LevelBoundary {
  return { pins: [], edges: [], hidden: { in: { pins: 0, edges: 0 }, out: { pins: 0, edges: 0 } } };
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
  node: LevelNode;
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
  /**
   * Hash of the file as it was read for this answer. A save sends it back, and the server
   * refuses the save when the file on disk no longer has this hash.
   */
  hash: string;
}

/** Body of `PUT /source/:nodeId`: the whole file of a node, edited. */
export interface SaveSourceRequest {
  /** The new text of the whole file. */
  text: string;
  /** `hash` of the `NodeSource` the edit started from. */
  baseHash: string;
}

export interface SaveSourceResult {
  /** POSIX path of the file that was written, relative to the project root. */
  path: string;
  /** Hash of the file as written. */
  hash: string;
}

/**
 * Details of the `SOURCE_CONFLICT` error: the file changed on disk after the edit began,
 * so nothing was written. The file as it is now comes back, for the user to compare.
 */
export interface SourceConflict {
  path: string;
  /** The file on disk now. */
  text: string;
  /** Its hash: the `baseHash` to send to overwrite it knowingly. */
  hash: string;
}

/** Error code of a save refused because the file changed on disk. */
export const SOURCE_CONFLICT = 'SOURCE_CONFLICT';

// ============================================================
//  Interfaces: search
// ============================================================

/** One node found by a search, with enough to show it and to open its level. */
export interface SearchHit extends NodeLinkEnd {
  /** 1-based line where the node starts in its file, or null for a project or folder. */
  line: number | null;
}

/** Answer of a search over the whole project. */
export interface SearchResult {
  query: string;
  /** Number of nodes that match. `items` holds the best ones. */
  total: number;
  /** Best match first. */
  items: SearchHit[];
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
  /** Changed places in the project that nobody has looked at yet. */
  unseenChanges: number;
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

export const LevelViewModeSchema = z.enum(['drawing', 'list', 'groups']);

export const LevelNodeKindSchema = z.enum([...CodeNodeKindSchema.options, GROUP_KIND]);

export const GroupingMethodSchema = z.enum(['prefix', 'calls']);

export const LevelNodeSchema = CodeNodeSchema.extend({ kind: LevelNodeKindSchema });

export const LevelCrumbSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  kind: LevelNodeKindSchema,
});

export const LevelBlockSchema = z.object({
  node: LevelNodeSchema,
  calls: CallStatsSchema.nullable(),
  external: z.object({
    in: z.number().int().min(0),
    out: z.number().int().min(0),
  }),
  group: z.string().min(1).optional(),
  members: z.array(z.string()).optional(),
  changes: z.number().int().min(1).optional(),
});

export const LevelGroupInfoSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  size: z.number().int().min(1),
});

export const LevelGroupingSchema = z.object({
  method: GroupingMethodSchema,
  groups: z.array(LevelGroupInfoSchema).min(1),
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

export const PinSideSchema = z.enum(['in', 'out']);

export const LevelPinSchema = z.object({
  id: z.string().min(1),
  side: PinSideSchema,
  node: CodeNodeSchema,
  count: z.number().int().min(1),
});

const HiddenPinsSchema = z.object({
  pins: z.number().int().min(0),
  edges: z.number().int().min(0),
});

export const LevelBoundarySchema = z.object({
  pins: z.array(LevelPinSchema),
  edges: z.array(LiftedEdgeSchema),
  hidden: z.object({ in: HiddenPinsSchema, out: HiddenPinsSchema }),
});

export const LevelViewSchema = z.object({
  container: LevelNodeSchema,
  breadcrumbs: z.array(LevelCrumbSchema).min(1),
  blocks: z.array(LevelBlockSchema),
  edges: z.array(LiftedEdgeSchema),
  positions: PositionsSchema,
  grouping: LevelGroupingSchema.nullable(),
  boundary: LevelBoundarySchema,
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
  node: LevelNodeSchema,
  breadcrumbs: z.array(LevelCrumbSchema).min(1),
  calls: CallStatsSchema.nullable(),
  outgoing: NodeLinkListSchema,
  incoming: NodeLinkListSchema,
});

export const SearchHitSchema = NodeLinkEndSchema.extend({
  line: z.number().int().min(1).nullable(),
});

export const SearchResultSchema = z.object({
  query: z.string(),
  total: z.number().int().min(0),
  items: z.array(SearchHitSchema),
});

export const NodeSourceSchema = z.object({
  nodeId: z.string().min(1),
  path: z.string().min(1),
  language: CodeLanguageSchema,
  range: SourceRangeSchema,
  text: z.string(),
  stale: z.boolean(),
  hash: z.string().min(1),
});

export const SaveSourceRequestSchema = z.object({
  text: z.string(),
  baseHash: z.string().min(1),
});

export const SaveSourceResultSchema = z.object({
  path: z.string().min(1),
  hash: z.string().min(1),
});

export const SourceConflictSchema = z.object({
  path: z.string().min(1),
  text: z.string(),
  hash: z.string().min(1),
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
  unseenChanges: z.number().int().min(0),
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

const GROUP_ID_PATTERN = /^(.+)#(prefix:[^#]*|calls:[^#]*|rest)$/s;

/**
 * Creates the ID of a virtual group. It is the container's node ID with the group's key
 * after a `#`, so it stays the same for as long as the group's key does.
 * @param containerId - ID of the node whose level the group divides.
 * @param key - `prefix:<words>`, `calls:<name of the block the group gathers round>` or `rest`.
 * @returns The group ID, e.g. `py:app.py::App#prefix:on_key`.
 */
export function createGroupId(containerId: string, key: string): string {
  return `${containerId}${GROUP_ID_SEPARATOR}${key}`;
}

/**
 * Splits a group ID into the container's node ID and the group's key.
 * @returns The parts, or null when the ID does not have the form of a group ID. A node ID
 *   can end the same way (a file named `a#rest`), so look the ID up in the graph first.
 */
export function parseGroupId(id: string): { containerId: string; key: string } | null {
  const match = GROUP_ID_PATTERN.exec(id);
  const [, containerId, key] = match ?? [];
  return containerId === undefined || key === undefined ? null : { containerId, key };
}

/**
 * The view a level opens in when nothing else was asked for: a list for a large level,
 * the drawing otherwise.
 * @param blockCount - Number of blocks of the level.
 */
export function defaultLevelViewMode(blockCount: number): LevelViewMode {
  return blockCount > LARGE_LEVEL_BLOCKS ? LEVEL_VIEW_MODE.LIST : LEVEL_VIEW_MODE.DRAWING;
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

// ============================================================
//  A built pipeline saved into the open project
// ============================================================

/** The folder of the project that pipelines built on the pipeline canvas are saved into. */
export const PIPELINES_FOLDER = 'pipelines';

/** Error code of a save that would replace a pipeline file with different content. */
export const PIPELINE_EXISTS = 'PIPELINE_EXISTS';

const MAX_PIPELINE_NAME = 64;

/**
 * The file name (without extension) a pipeline is saved under: lower case, with every
 * run of other characters turned into one underscore. "Sales report (v2)" is
 * `sales_report_v2`. A name with nothing usable in it is `pipeline`.
 */
export function pipelineFileName(name: string): string {
  const safe = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, MAX_PIPELINE_NAME)
    .replace(/_+$/g, '');
  return safe === '' ? 'pipeline' : safe;
}

/** Body of `POST /api/v1/pipelines`. */
export interface SavePipelineRequest {
  /** The pipeline's name as the user wrote it. The file name is made from it. */
  name: string;
  graph: FlowGraph;
  /** Replace a file of that name whose content differs. Without it such a save is refused. */
  overwrite?: boolean;
}

/** Answer of `POST /api/v1/pipelines`. Paths are POSIX, relative to the project. */
export interface SavePipelineResult {
  /** The generated Python, e.g. `pipelines/sales_report.py`. */
  path: string;
  /** The pipeline as blocks, beside it, to open it on the pipeline canvas again. */
  projectFile: string;
  /** The node ID the Python file has in the code graph. */
  nodeId: string;
  /** True when a file of that name was there before. */
  replaced: boolean;
}

export const SavePipelineRequestSchema = z.object({
  name: z.string().min(1).max(200),
  graph: FlowGraphSchema,
  overwrite: z.boolean().optional(),
});

export const SavePipelineResultSchema = z.object({
  path: z.string().min(1),
  projectFile: z.string().min(1),
  nodeId: z.string().min(1),
  replaced: z.boolean(),
});
