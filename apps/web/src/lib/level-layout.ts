import { LARGE_LEVEL_BLOCKS } from '@flowcode/types';
import type { LevelPosition, LevelView, LiftedEdge } from '@flowcode/types';

// ============================================================
//  Constants
// ============================================================

/** Size of a block on the canvas. Every block has the same size, so layout needs no measuring. */
export const BLOCK_WIDTH = 248;
export const BLOCK_HEIGHT = 96;

/**
 * Above this many blocks a level is laid out on a grid. A layered layout of several
 * hundred blocks takes seconds and is no easier to read than rows.
 */
export const GRID_LAYOUT_THRESHOLD = LARGE_LEVEL_BLOCKS;

/**
 * The most wires a drawing shows: two per block, and never fewer than 60. Beyond that the
 * wires cover each other and the blocks, and none of them can be followed.
 */
const maxWires = (blocks: number): number => Math.max(60, blocks * 2);

const GRID_GAP_X = 32;
const GRID_GAP_Y = 28;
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

interface ElkPoint {
  x: number;
  y: number;
}

interface ElkEdge {
  id: string;
  sources: string[];
  targets: string[];
  layoutOptions?: Record<string, string>;
  sections?: { id: string; startPoint: ElkPoint; endPoint: ElkPoint; bendPoints?: ElkPoint[] }[];
}

/** The part of an ELK graph this module reads and writes. */
export interface ElkGraph {
  id: string;
  layoutOptions?: Record<string, string>;
  children?: { id: string; width?: number; height?: number; x?: number; y?: number }[];
  edges?: ElkEdge[];
}

/** The one elkjs call the layout needs. An `ELK` instance fits; tests pass a fake. */
export interface LayoutEngine {
  layout: (graph: ElkGraph) => Promise<ElkGraph>;
}

export interface LevelLayout {
  positions: Record<string, LevelPosition>;
  mode: LayoutMode;
  /**
   * The path of each edge as corner points from its source block to its target block, by
   * lifted edge ID. Only a layered layout has routes; an edge with none is drawn straight
   * from block to block.
   */
  routes: Record<string, LevelPosition[]>;
}

/**
 * elkjs options for one level: layers left to right, callers before what they call, and
 * wires with right-angle corners that go around blocks, as on a schematic.
 */
export const ELK_OPTIONS: Record<string, string> = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  'elk.edgeRouting': 'ORTHOGONAL',
  // Room between two layers for the wires that turn there and for their count labels.
  'elk.layered.spacing.nodeNodeBetweenLayers': '150',
  'elk.layered.spacing.edgeNodeBetweenLayers': '28',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '16',
  'elk.spacing.nodeNode': '36',
  // Wires that run side by side stay far enough apart for a count label on each.
  'elk.spacing.edgeEdge': '20',
  'elk.spacing.edgeNode': '22',
  'elk.spacing.componentComponent': '56',
  // Keep blocks in source order where the edges leave a choice, so a level does not
  // reshuffle when one edge changes.
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
};

/** How strongly a wire with exact edges pulls its two blocks together, against a guess. */
const EXACT_SHORTNESS = '10';
const GUESS_SHORTNESS = '1';

// ============================================================
//  Which wires are drawn
// ============================================================

export interface DrawnWires {
  /** The lifted edges the drawing shows, in the order of the level. */
  edges: LiftedEdge[];
  /** Every drawn wire stands for at least this many graph edges. 1 when all are drawn. */
  minCount: number;
}

/**
 * Chooses the wires a drawing shows. A level with few edges shows them all. A dense one
 * (36 groups with 212 edges between them) shows the heaviest: the smallest count is found
 * at which no more than two wires per block remain, and thinner wires are left out. They
 * are still counted on the blocks and listed in the side panel.
 * @param view - The level.
 * @returns The wires to draw and the count the thinnest of them has.
 */
export function wiresToDraw(view: Pick<LevelView, 'blocks' | 'edges'>): DrawnWires {
  const limit = maxWires(view.blocks.length);
  if (view.edges.length <= limit) return { edges: view.edges, minCount: 1 };

  const counts = view.edges.map((edge) => edge.count).sort((a, b) => b - a);
  // The count of the last wire that fits, raised by one when wires of that count would
  // only fit in part: all wires of one count are drawn, or none.
  let minCount = counts[limit - 1] ?? 1;
  if ((counts[limit] ?? 0) === minCount) minCount += 1;
  return { edges: view.edges.filter((edge) => edge.count >= minCount), minCount };
}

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
 * Builds the ELK graph of a level from a chosen set of its edges.
 * @param view - The level.
 * @param edges - The edges to lay out, each with the direction to give elkjs.
 */
export function toElkGraph(
  view: LevelView,
  edges: readonly { edge: LiftedEdge; reversed: boolean }[],
): ElkGraph {
  return {
    id: view.container.id,
    layoutOptions: ELK_OPTIONS,
    children: view.blocks.map((block) => ({
      id: block.node.id,
      width: BLOCK_WIDTH,
      height: BLOCK_HEIGHT,
    })),
    edges: edges.map(({ edge, reversed }) => ({
      id: edge.id,
      sources: [reversed ? edge.target : edge.source],
      targets: [reversed ? edge.source : edge.target],
      layoutOptions: {
        // When blocks depend on each other in a cycle, elkjs must draw one edge against
        // the flow. The more exact edges a wire stands for, the less likely it is the one.
        'elk.layered.priority.direction': String(edge.exact),
        'elk.layered.priority.shortness': edge.exact > 0 ? EXACT_SHORTNESS : GUESS_SHORTNESS,
      },
    })),
  };
}

/**
 * Decides where every block of a level goes.
 *
 * - All blocks have a saved position: those are used and nothing is computed.
 * - More than `GRID_LAYOUT_THRESHOLD` blocks: a grid.
 * - Otherwise a layered layout by elkjs, falling back to the grid if it fails.
 *
 * - Some blocks have a saved position: the level was arranged by hand and blocks were
 *   added to the code since. The saved ones stay and the new ones are put beside the
 *   blocks they are connected to (`placeNewBlocks`).
 *
 * Routes are returned only when every block is where elkjs put it.
 *
 * @param view - The level, with its saved positions.
 * @param engine - The elkjs instance.
 * @returns A position for every block, how they were found, and the edge routes.
 */
export async function computeLevelLayout(
  view: LevelView,
  engine: LayoutEngine,
): Promise<LevelLayout> {
  const ids = view.blocks.map((block) => block.node.id);
  const saved = view.positions;
  if (ids.length > 0 && ids.every((id) => saved[id] !== undefined)) {
    return { positions: pick(saved, ids), mode: LAYOUT_MODE.SAVED, routes: {} };
  }
  // The user arranged this level and blocks have appeared since: the arrangement stays,
  // and only the new blocks are placed.
  if (ids.some((id) => saved[id] !== undefined)) {
    return { positions: placeNewBlocks(view), mode: LAYOUT_MODE.SAVED, routes: {} };
  }

  let computed: Record<string, LevelPosition>;
  let routes: Record<string, LevelPosition[]> = {};
  let mode: LayoutMode;
  if (ids.length > GRID_LAYOUT_THRESHOLD) {
    computed = gridLayout(ids);
    mode = LAYOUT_MODE.GRID;
  } else {
    try {
      ({ positions: computed, routes } = await layeredLayout(view, engine));
      mode = LAYOUT_MODE.LAYERED;
    } catch {
      computed = gridLayout(ids);
      mode = LAYOUT_MODE.GRID;
    }
  }

  const positions: Record<string, LevelPosition> = {};
  let moved = false;
  for (const id of ids) {
    const kept = saved[id];
    if (kept) moved = true;
    positions[id] = kept ?? computed[id] ?? { x: 0, y: 0 };
  }
  // A route is only right for the positions it was computed with.
  return { positions, mode, routes: moved ? {} : routes };
}

/**
 * Lays a level out in two passes, so that guesses cannot shape the drawing.
 *
 * 1. Only wires with at least one exact edge are given to elkjs. That fixes the layers:
 *    what is known for certain decides which block is to the left of which.
 * 2. Wires that are only name matches are added, each pointing the way the first pass
 *    already runs, and elkjs routes everything.
 *
 * Without the first pass one wrong guess from a library back to its caller closes a
 * cycle, and a level that is really four layers deep is drawn as one long row.
 */
async function layeredLayout(
  view: LevelView,
  engine: LayoutEngine,
): Promise<Pick<LevelLayout, 'positions' | 'routes'>> {
  const drawn = wiresToDraw(view).edges;
  const certain = drawn.filter((edge) => edge.exact > 0);
  const guesses = drawn.filter((edge) => edge.exact === 0);

  // With no exact edge at all there is no skeleton to protect: the guesses are all there is.
  const chosen = (certain.length > 0 ? certain : guesses).map((edge) => ({
    edge,
    reversed: false,
  }));
  if (certain.length > 0 && guesses.length > 0) {
    const skeleton = await engine.layout(toElkGraph(view, chosen));
    const column = new Map<string, number>();
    for (const child of skeleton.children ?? []) column.set(child.id, child.x ?? 0);

    for (const edge of guesses) {
      const from = column.get(edge.source) ?? 0;
      const to = column.get(edge.target) ?? 0;
      // Two blocks of one layer: elkjs cannot route inside a layer without moving one of
      // them, so this guess is drawn straight between the two.
      if (from === to) continue;
      chosen.push({ edge, reversed: from > to });
    }
  }

  const result = await engine.layout(toElkGraph(view, chosen));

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

  const reversed = new Set(chosen.filter((entry) => entry.reversed).map((entry) => entry.edge.id));
  const routes: Record<string, LevelPosition[]> = {};
  for (const edge of result.edges ?? []) {
    const section = edge.sections?.[0];
    if (!section) continue;
    const points = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map(
      (point) => ({ x: Math.round(point.x), y: Math.round(point.y) }),
    );
    // A wire given to elkjs backwards is turned round again, so it ends at its real target.
    routes[edge.id] = reversed.has(edge.id) ? points.reverse() : points;
  }
  return { positions, routes };
}

/**
 * Finds a place for the blocks of an arranged level that have no saved position, without
 * moving any block that has one. A new block goes next to the blocks it has edges with:
 * to their left when it calls them, to their right when they call it. A block with no
 * edges goes under the level. In both cases the nearest free spot on the level's grid is
 * taken, so nothing overlaps.
 * @param view - The level, with the saved positions of its older blocks.
 * @returns A position for every block.
 */
export function placeNewBlocks(view: LevelView): Record<string, LevelPosition> {
  const cellWidth = BLOCK_WIDTH + GRID_GAP_X;
  const cellHeight = BLOCK_HEIGHT + GRID_GAP_Y;
  const positions: Record<string, LevelPosition> = {};
  for (const block of view.blocks) {
    const kept = view.positions[block.node.id];
    if (kept) positions[block.node.id] = kept;
  }

  const overlaps = (spot: LevelPosition): boolean =>
    Object.values(positions).some(
      (taken) =>
        Math.abs(taken.x - spot.x) < BLOCK_WIDTH + GRID_GAP_X / 2 &&
        Math.abs(taken.y - spot.y) < BLOCK_HEIGHT + GRID_GAP_Y / 2,
    );
  /** The free spot nearest to a wanted one, searched in growing rings of grid cells. */
  const freeNear = (wanted: LevelPosition): LevelPosition => {
    for (let ring = 0; ring < 60; ring++) {
      let best: LevelPosition | null = null;
      let bestDistance = Infinity;
      for (let column = -ring; column <= ring; column++) {
        for (let row = -ring; row <= ring; row++) {
          if (Math.max(Math.abs(column), Math.abs(row)) !== ring) continue;
          const spot = { x: wanted.x + column * cellWidth, y: wanted.y + row * cellHeight };
          // Prefer staying in the same column of blocks over drifting sideways.
          const distance = Math.abs(column) * 1.5 + Math.abs(row);
          if (distance < bestDistance && !overlaps(spot)) {
            best = spot;
            bestDistance = distance;
          }
        }
      }
      if (best) return best;
    }
    return wanted;
  };

  for (const block of view.blocks) {
    const id = block.node.id;
    if (positions[id]) continue;
    const placed = Object.values(positions);

    // Blocks this one has edges with, and on which side of them it belongs.
    let sumX = 0;
    let sumY = 0;
    let neighbours = 0;
    let side = 0;
    for (const edge of view.edges) {
      const other = edge.source === id ? edge.target : edge.target === id ? edge.source : null;
      const at = other === null ? undefined : positions[other];
      if (!at) continue;
      sumX += at.x;
      sumY += at.y;
      neighbours += 1;
      side += edge.source === id ? -1 : 1;
    }

    let wanted: LevelPosition;
    if (neighbours > 0) {
      wanted = {
        x: Math.round(sumX / neighbours) + (side < 0 ? -cellWidth : cellWidth),
        y: Math.round(sumY / neighbours),
      };
    } else if (placed.length > 0) {
      wanted = {
        x: Math.min(...placed.map((spot) => spot.x)),
        y: Math.max(...placed.map((spot) => spot.y)) + cellHeight,
      };
    } else {
      wanted = { x: 0, y: 0 };
    }
    positions[id] = freeNear(wanted);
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
