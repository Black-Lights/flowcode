/**
 * Where the built-in terminal sits and how much of the work area it may take. The canvas
 * is what the page is for, so it always keeps a minimum size: the terminal gets what is
 * left, and is never larger than that however far its edge is dragged.
 */

export const TERMINAL_DOCK = {
  /** Under the canvas. */
  BOTTOM: 'bottom',
  /** Beside the canvas, on its right. */
  RIGHT: 'right',
} as const;

export type TerminalDock = (typeof TERMINAL_DOCK)[keyof typeof TERMINAL_DOCK];

export const isTerminalDock = (value: unknown): value is TerminalDock =>
  value === TERMINAL_DOCK.BOTTOM || value === TERMINAL_DOCK.RIGHT;

/** Sizes in CSS pixels. The canvas sizes include the bar above the drawing. */
export const SPLIT = {
  CANVAS_MIN_HEIGHT: 260,
  CANVAS_MIN_WIDTH: 380,
  TERMINAL_MIN_HEIGHT: 120,
  TERMINAL_MIN_WIDTH: 300,
  TERMINAL_HEIGHT: 280,
  TERMINAL_WIDTH: 560,
  /** The bar between the two that is dragged. */
  HANDLE: 7,
  /** One press of an arrow key on the bar. */
  KEY_STEP: 24,
} as const;

export interface SplitLimits {
  readonly min: number;
  readonly max: number;
}

/**
 * The sizes the terminal may have along one axis.
 * @param available - The size of the work area along that axis, or null before it is
 *   measured.
 * @param canvasMin - What the canvas keeps.
 * @param terminalMin - The smallest useful terminal.
 * @returns The limits. When the area is too small for both minimums the canvas wins and
 *   the terminal gets the rest, down to nothing.
 */
export function splitLimits(
  available: number | null,
  canvasMin: number,
  terminalMin: number,
): SplitLimits {
  if (available === null) return { min: terminalMin, max: Number.POSITIVE_INFINITY };
  const max = Math.max(0, Math.floor(available) - SPLIT.HANDLE - canvasMin);
  return { min: Math.min(terminalMin, max), max };
}

/** The size the terminal gets: the wanted one, inside the limits. */
export function fitSplit(wanted: number, limits: SplitLimits): number {
  return Math.min(limits.max, Math.max(limits.min, wanted));
}

/**
 * Where the terminal is drawn. A terminal docked on the right needs a work area wide
 * enough for the canvas and a usable terminal side by side; when there is none, it is
 * drawn under the canvas, and goes back to the right when the room returns.
 * @param wanted - The dock the user chose.
 * @param width - The width of the work area, or null before it is measured.
 */
export function effectiveDock(wanted: TerminalDock, width: number | null): TerminalDock {
  if (wanted !== TERMINAL_DOCK.RIGHT || width === null) return wanted;
  const room = width - SPLIT.HANDLE - SPLIT.CANVAS_MIN_WIDTH;
  return room >= SPLIT.TERMINAL_MIN_WIDTH ? TERMINAL_DOCK.RIGHT : TERMINAL_DOCK.BOTTOM;
}
