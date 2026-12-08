import { isHeuristicLiftedEdge } from '@flowcode/types';
import type { LevelPosition, LevelView } from '@flowcode/types';

// ============================================================
//  Constants
// ============================================================

/** Size of a block on the canvas. Every block has the same size, so layout needs no measuring. */
export const BLOCK_WIDTH = 232;
export const BLOCK_HEIGHT = 84;

/**
 * Above this many blocks a level is laid out on a grid. A layered layout of several
 * hundred blocks takes seconds and is no easier to read than rows.
 */
export const GRID_LAYOUT_THRESHOLD = 150;

const GRID_GAP_X = 28;
const GRID_GAP_Y = 24;
/** Width to height ratio the grid aims for. */
const GRID_ASPECT = 1.6;

export const LAYOUT_MODE = {
  /** Every block sits where the user left it. */
  SAVED: 'saved',
  /** Layered layout by elkjs. */
  LAYERED: 'layered',
  /** Rows and columns, for a large level or when the layered layout fails. */
  GRID: 'grid',
} as const;

export type LayoutMode = (typeof LAYOUT_MODE)[keyof typeof LAYOUT_MODE];

// ============================================================
//  Types
// ============================================================

/** The part of an ELK graph this module reads and writes. */
export interface ElkGraph {
  id: string;
  layoutOptions?: Record<string, string>;
  children?: { id: string; width?: number; height?: number; x?: number; y?: number }[];
  edges?: { id: string; sources: string[]; targets: string[] }[];
}

/** The one elkjs call the layout needs. An `ELK` instance fits; tests pass a fake. */
export interface LayoutEngine {
  layout: (graph: ElkGraph) => Promise<ElkGraph>;
}

export interface LevelLayout {
  positions: Record<string, LevelPosition>;
  mode: LayoutMode;
}

/** elkjs options for one level: layers left to right, callers before callees. */
export const ELK_OPTIONS: Record<string, string> = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  // Room for the count label that sits on an edge between two layers.
  'elk.layered.spacing.nodeNodeBetweenLayers': '150',
  'elk.spacing.nodeNode': '28',
  'elk.spacing.componentComponent': '56',
  'elk.aspectRatio': String(GRID_ASPECT),
  // Keep blocks in source order where the edges leave a choice, so a level does not
  // reshuffle when one edge changes.
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
  'elk.layered.crossingMinimization.forceNodeModelOrder': 'false',
};

// ============================================================
//  Layout
// ============================================================

/**
 * Places the blocks of a level in rows and columns, in the order given.
 * @param ids - Block IDs in display order.
 * @returns A position per block.
 */
export function gridLayout(ids: readonly string[]): Record<string, LevelPosition> {
  const cellWidth = BLOCK_WIDTH + GRID_GAP_X;
  const cellHeight = BLOCK_HEIGHT + GRID_GAP_Y;
  const columns = Math.max(
    1,
    Math.ceil(Math.sqrt((ids.length * GRID_ASPECT * cellHeight) / cellWidth)),
  );
  const positions: Record<string, LevelPosition> = {};
  ids.forEach((id, index) => {
    positions[id] = {
      x: (index % columns) * cellWidth,
      y: Math.floor(index / columns) * cellHeight,
    };
  });
  return positions;
}

/**
 * Builds the ELK graph of a level. An edge that is only a guess still shapes the layout,
 * but exact edges are listed first so they win when the two disagree.
 */
export function toElkGraph(view: LevelView): ElkGraph {
  const edges = [...view.edges].sort(
    (a, b) => Number(isHeuristicLiftedEdge(a)) - Number(isHeuristicLiftedEdge(b)),
  );
  return {
    id: view.container.id,
    layoutOptions: ELK_OPTIONS,
    children: view.blocks.map((block) => ({
      id: block.node.id,
      width: BLOCK_WIDTH,
      height: BLOCK_HEIGHT,
    })),
    edges: edges.map((edge) => ({ id: edge.id, sources: [edge.source], targets: [edge.target] })),
  };
}

/**
 * Decides where every block of a level goes.
 *
 * - All blocks have a saved position: those are used and nothing is computed.
 * - More than `GRID_LAYOUT_THRESHOLD` blocks: a grid.
 * - Otherwise a layered layout by elkjs, falling back to the grid if it fails.
 *
 * A saved position always wins over a computed one, so a block the user placed stays put
 * when new blocks appear around it.
 *
 * @param view - The level, with its saved positions.
 * @param engine - The elkjs instance.
 * @returns A position for every block and how they were found.
 */
export async function computeLevelLayout(
  view: LevelView,
  engine: LayoutEngine,
): Promise<LevelLayout> {
  const ids = view.blocks.map((block) => block.node.id);
  const saved = view.positions;
  if (ids.length > 0 && ids.every((id) => saved[id] !== undefined)) {
    return { positions: pick(saved, ids), mode: LAYOUT_MODE.SAVED };
  }

  let computed: Record<string, LevelPosition>;
  let mode: LayoutMode;
  if (ids.length > GRID_LAYOUT_THRESHOLD) {
    computed = gridLayout(ids);
    mode = LAYOUT_MODE.GRID;
  } else {
    try {
      computed = await layeredLayout(view, engine);
      mode = LAYOUT_MODE.LAYERED;
    } catch {
      computed = gridLayout(ids);
      mode = LAYOUT_MODE.GRID;
    }
  }

  const positions: Record<string, LevelPosition> = {};
  for (const id of ids) {
    positions[id] = saved[id] ?? computed[id] ?? { x: 0, y: 0 };
  }
  return { positions, mode };
}

async function layeredLayout(
  view: LevelView,
  engine: LayoutEngine,
): Promise<Record<string, LevelPosition>> {
  const result = await engine.layout(toElkGraph(view));
  const positions: Record<string, LevelPosition> = {};
  for (const child of result.children ?? []) {
    if (child.x === undefined || child.y === undefined) {
      throw new Error(`elkjs returned no position for ${child.id}`);
    }
    positions[child.id] = { x: Math.round(child.x), y: Math.round(child.y) };
  }
  if (Object.keys(positions).length !== view.blocks.length) {
    throw new Error('elkjs returned a different number of blocks');
  }
  return positions;
}

function pick(
  positions: Record<string, LevelPosition>,
  ids: readonly string[],
): Record<string, LevelPosition> {
  const picked: Record<string, LevelPosition> = {};
  for (const id of ids) {
    const position = positions[id];
    if (position) picked[id] = position;
  }
  return picked;
}
