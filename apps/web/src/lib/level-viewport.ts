/**
 * Where the view starts when a level opens.
 *
 * A level that fits is shown whole. A level that would have to shrink until its labels
 * cannot be read is not shrunk: it opens at the smallest zoom that still reads, on the
 * block that was picked or else on the drawing's top left corner, and the rest is reached
 * by panning. A drawing you can read a part of is worth more than one you can see all of
 * and read none of.
 */

/** A rectangle in the drawing's own coordinates. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Room kept free between the drawing and each edge of the canvas, in screen pixels. */
export interface Margins {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export interface Viewport {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

export interface OpeningView {
  readonly viewport: Viewport;
  /** False when the level is larger than the canvas at this zoom and has to be panned. */
  readonly whole: boolean;
}

/** The size of a block's name at zoom 1, and the smallest it may be drawn at on opening. */
export const LABEL = { NAME_PX: 15, MIN_PX: 12 } as const;

/** The zoom at which a block's name is at its smallest readable size. */
export const MIN_OPENING_ZOOM = LABEL.MIN_PX / LABEL.NAME_PX;

/** A level is never opened enlarged: at zoom 1 a block is as large as it is designed. */
export const MAX_OPENING_ZOOM = 1;

/**
 * Works out the view for a level that has just opened, or whose canvas changed size.
 * @param drawing - The box around every block of the level.
 * @param canvas - Width and height of the canvas, in screen pixels.
 * @param margins - Room to keep free at each edge.
 * @param focus - The block to open on when the level does not fit, or null.
 */
export function openingView(
  drawing: Rect,
  canvas: { readonly width: number; readonly height: number },
  margins: Margins,
  focus: Rect | null = null,
): OpeningView {
  const roomX = Math.max(1, canvas.width - margins.left - margins.right);
  const roomY = Math.max(1, canvas.height - margins.top - margins.bottom);
  const fit = Math.min(roomX / Math.max(1, drawing.width), roomY / Math.max(1, drawing.height));
  const whole = fit >= MIN_OPENING_ZOOM;
  const zoom = whole ? Math.min(fit, MAX_OPENING_ZOOM) : MIN_OPENING_ZOOM;

  return {
    whole,
    viewport: {
      x: place(drawing.x, drawing.width, focus?.x, focus?.width, margins.left, roomX, zoom),
      y: place(drawing.y, drawing.height, focus?.y, focus?.height, margins.top, roomY, zoom),
      zoom,
    },
  };
}

/**
 * The offset of the view along one axis.
 * @param start - Where the drawing starts on the axis.
 * @param size - Its extent.
 * @param focusStart - Where the block to open on starts, if there is one.
 * @param focusSize - Its extent.
 * @param margin - Room kept free before the drawing.
 * @param room - Screen pixels the drawing may use.
 */
function place(
  start: number,
  size: number,
  focusStart: number | undefined,
  focusSize: number | undefined,
  margin: number,
  room: number,
  zoom: number,
): number {
  const extent = size * zoom;
  // It fits on this axis: centre it.
  if (extent <= room) return margin + (room - extent) / 2 - start * zoom;

  const atStart = margin - start * zoom;
  if (focusStart === undefined || focusSize === undefined) return atStart;
  // Centre the picked block, but do not pan past either end of the drawing.
  const centred = margin + room / 2 - (focusStart + focusSize / 2) * zoom;
  const atEnd = margin + room - (start + size) * zoom;
  return Math.min(atStart, Math.max(atEnd, centred));
}
