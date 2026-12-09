import type {
  LevelBoundary,
  LevelPin,
  LevelPosition,
  LevelView,
  LiftedEdge,
} from '@flowcode/types';
import { PIN_SIDE } from '@flowcode/types';

import { BLOCK_HEIGHT, BLOCK_WIDTH } from './level-layout';

/**
 * Where the boundary pins of a level are drawn, and which of their wires.
 *
 * A pin stands for a block outside the level. Pins sit on the edge of the sheet the way
 * the ports of a sub-circuit do: what uses the level on the left, what the level uses on
 * the right, because the drawing runs from callers on the left to what they call on the
 * right. Each pin is put at the height of the blocks it is wired to.
 */

/** Sizes in the drawing's own units. A pin is lower than a block and a little narrower. */
export const PIN = {
  WIDTH: 216,
  HEIGHT: 56,
  /** Room between two pins of one column. */
  GAP: 16,
  /** Room between the column of pins and the nearest block, for the wires to turn in. */
  DISTANCE: 140,
  /** A pin wired to more blocks than this shows only its heaviest wires. */
  MAX_WIRES: 6,
} as const;

/**
 * Places the pins of a level beside its blocks.
 * @param view - The level.
 * @param positions - Where the level's blocks are.
 * @returns A position per pin ID. Empty when the level has no pins or no placed blocks.
 */
export function placePins(
  view: Pick<LevelView, 'blocks' | 'boundary'>,
  positions: Readonly<Record<string, LevelPosition>>,
): Record<string, LevelPosition> {
  const placed = view.blocks.flatMap((block) => {
    const position = positions[block.node.id];
    return position ? [position] : [];
  });
  if (placed.length === 0 || view.boundary.pins.length === 0) return {};

  const left = Math.min(...placed.map((position) => position.x));
  const right = Math.max(...placed.map((position) => position.x)) + BLOCK_WIDTH;
  const middle =
    (Math.min(...placed.map((position) => position.y)) +
      Math.max(...placed.map((position) => position.y)) +
      BLOCK_HEIGHT) /
    2;

  const result: Record<string, LevelPosition> = {};
  for (const side of [PIN_SIDE.IN, PIN_SIDE.OUT]) {
    const x = side === PIN_SIDE.IN ? left - PIN.DISTANCE - PIN.WIDTH : right + PIN.DISTANCE;
    const column = view.boundary.pins
      .filter((pin) => pin.side === side)
      .map((pin) => ({ id: pin.id, wanted: heightOf(pin, view.boundary, positions) ?? middle }))
      .sort((a, b) => a.wanted - b.wanted || (a.id < b.id ? -1 : 1));
    for (const [id, y] of stack(column)) result[id] = { x, y };
  }
  return result;
}

/** The height a pin wants: the middle of the blocks it is wired to, weighted by edges. */
function heightOf(
  pin: LevelPin,
  boundary: LevelBoundary,
  positions: Readonly<Record<string, LevelPosition>>,
): number | null {
  let sum = 0;
  let weight = 0;
  for (const edge of boundary.edges) {
    const block =
      edge.source === pin.id ? edge.target : edge.target === pin.id ? edge.source : null;
    const position = block === null ? undefined : positions[block];
    if (!position) continue;
    sum += (position.y + BLOCK_HEIGHT / 2) * edge.count;
    weight += edge.count;
  }
  return weight === 0 ? null : sum / weight;
}

/**
 * Stacks pins in one column, each as near to the height it wants as the others allow:
 * pins are kept in order and pushed apart until none overlaps, then the column is moved
 * back so that it is centred on what the pins asked for.
 * @param column - Pins sorted by the height they want (the middle of the pin).
 * @returns The top of each pin.
 */
function stack(column: readonly { id: string; wanted: number }[]): [string, number][] {
  const step = PIN.HEIGHT + PIN.GAP;
  const tops: number[] = [];
  for (const [index, pin] of column.entries()) {
    const top = pin.wanted - PIN.HEIGHT / 2;
    const above = tops[index - 1];
    tops.push(above === undefined ? top : Math.max(top, above + step));
  }
  // Pushing down moved the column's middle: shift it back by the mean displacement.
  const drift =
    column.reduce(
      (sum, pin, index) => sum + ((tops[index] ?? 0) + PIN.HEIGHT / 2 - pin.wanted),
      0,
    ) / Math.max(1, column.length);
  return column.map((pin, index) => [pin.id, Math.round((tops[index] ?? 0) - drift)]);
}

/** The wires of the pins that are drawn, and for each pin how many blocks it reaches. */
export interface DrawnPinWires {
  edges: LiftedEdge[];
  /** Number of blocks of the level each pin has edges with, by pin ID. */
  reach: Map<string, number>;
}

/**
 * Chooses the pin wires a drawing shows. A pin wired to a few blocks shows them all; one
 * wired to many shows its heaviest, so that a pin for a test folder does not cover the
 * level with forty wires. The pin itself says how many blocks it reaches.
 */
export function pinWiresToDraw(boundary: LevelBoundary): DrawnPinWires {
  const pinIds = new Set(boundary.pins.map((pin) => pin.id));
  const byPin = new Map<string, LiftedEdge[]>();
  for (const edge of boundary.edges) {
    const pin = pinIds.has(edge.source) ? edge.source : edge.target;
    const list = byPin.get(pin);
    if (list) list.push(edge);
    else byPin.set(pin, [edge]);
  }
  const edges: LiftedEdge[] = [];
  const reach = new Map<string, number>();
  for (const [pin, wires] of byPin) {
    reach.set(pin, wires.length);
    const heaviest = [...wires].sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1));
    edges.push(...heaviest.slice(0, PIN.MAX_WIRES));
  }
  return { edges: edges.sort((a, b) => (a.id < b.id ? -1 : 1)), reach };
}
