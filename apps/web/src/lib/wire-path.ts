import type { LevelPosition } from '@flowcode/types';

/**
 * Geometry of a wire: an edge drawn as straight runs joined by rounded right-angle
 * corners, the way nets are drawn on a schematic.
 */

/** Corner radius of a wire, in canvas units. */
export const WIRE_CORNER_RADIUS = 6;

/**
 * Builds the SVG path of a wire through its corner points.
 * @param points - The start, every corner and the end.
 * @param radius - Corner radius. A corner between two short runs gets a smaller one.
 * @returns The `d` attribute, or an empty string for fewer than two points.
 */
export function wirePath(points: readonly LevelPosition[], radius = WIRE_CORNER_RADIUS): string {
  const [first, ...rest] = points;
  if (!first || rest.length === 0) return '';

  let d = `M ${num(first.x)} ${num(first.y)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const before = points[i - 1];
    const corner = points[i];
    const after = points[i + 1];
    if (!before || !corner || !after) continue;
    const r = Math.min(radius, distance(before, corner) / 2, distance(corner, after) / 2);
    const enter = toward(corner, before, r);
    const leave = toward(corner, after, r);
    d += ` L ${num(enter.x)} ${num(enter.y)} Q ${num(corner.x)} ${num(corner.y)} ${num(leave.x)} ${num(leave.y)}`;
  }
  const last = points[points.length - 1];
  if (last) d += ` L ${num(last.x)} ${num(last.y)}`;
  return d;
}

/** Places along a run where a label may sit, so that labels of neighbouring wires spread out. */
const LABEL_SLOTS = [0.5, 0.3, 0.7] as const;

/**
 * Where the count of a wire is written: on its longest run, where there is room. Wires
 * that run side by side would put their labels on top of each other at the middle, so
 * the caller passes a slot number and the label moves along the run with it.
 * @param points - The start, every corner and the end.
 * @param slot - Any whole number; consecutive wires should pass consecutive numbers.
 * @returns A point on the longest run, or null for fewer than two points.
 */
export function wireLabelPoint(points: readonly LevelPosition[], slot = 0): LevelPosition | null {
  let best: [LevelPosition, LevelPosition] | null = null;
  let bestLength = -1;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    const length = distance(a, b);
    if (length > bestLength) {
      best = [a, b];
      bestLength = length;
    }
  }
  if (!best) return null;
  const at = LABEL_SLOTS[Math.abs(slot) % LABEL_SLOTS.length] ?? 0.5;
  return {
    x: best[0].x + (best[1].x - best[0].x) * at,
    y: best[0].y + (best[1].y - best[0].y) * at,
  };
}

function distance(a: LevelPosition, b: LevelPosition): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** The point `length` away from `from`, in the direction of `to`. */
function toward(from: LevelPosition, to: LevelPosition, length: number): LevelPosition {
  const total = distance(from, to);
  if (total === 0) return from;
  return {
    x: from.x + ((to.x - from.x) * length) / total,
    y: from.y + ((to.y - from.y) * length) / total,
  };
}

function num(value: number): string {
  return String(Math.round(value * 10) / 10);
}
