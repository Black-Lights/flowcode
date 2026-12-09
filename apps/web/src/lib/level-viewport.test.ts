import { describe, expect, it } from 'vitest';

import { LABEL, MAX_OPENING_ZOOM, MIN_OPENING_ZOOM, openingView } from './level-viewport';
import type { Rect } from './level-viewport';

const MARGINS = { top: 20, right: 20, bottom: 20, left: 20 };
const CANVAS = { width: 1040, height: 640 };

/** Where a point of the drawing lands on the screen. */
const onScreen = (value: number, offset: number, zoom: number): number => value * zoom + offset;

describe('openingView', () => {
  it('should show a level that fits whole and centred, never enlarged', () => {
    const drawing: Rect = { x: 100, y: 50, width: 500, height: 300 };
    const { viewport, whole } = openingView(drawing, CANVAS, MARGINS);

    expect(whole).toBe(true);
    expect(viewport.zoom).toBe(MAX_OPENING_ZOOM);
    // Equal room left and right, and above and below.
    expect(onScreen(drawing.x, viewport.x, viewport.zoom)).toBe((CANVAS.width - 500) / 2);
    expect(onScreen(drawing.y, viewport.y, viewport.zoom)).toBe((CANVAS.height - 300) / 2);
  });

  it('should shrink a level that is a little too large until it fits', () => {
    const drawing: Rect = { x: 0, y: 0, width: 1100, height: 400 };
    const { viewport, whole } = openingView(drawing, CANVAS, MARGINS);

    expect(whole).toBe(true);
    expect(viewport.zoom).toBeCloseTo(1000 / 1100, 5);
    expect(viewport.zoom).toBeGreaterThanOrEqual(MIN_OPENING_ZOOM);
    expect(onScreen(0, viewport.x, viewport.zoom)).toBeCloseTo(MARGINS.left, 5);
    expect(onScreen(1100, viewport.x, viewport.zoom)).toBeCloseTo(CANVAS.width - 20, 5);
  });

  it('should not shrink a large level below a readable label, and start at its top left', () => {
    const drawing: Rect = { x: -300, y: 40, width: 6000, height: 4000 };
    const { viewport, whole } = openingView(drawing, CANVAS, MARGINS);

    expect(whole).toBe(false);
    expect(viewport.zoom).toBe(MIN_OPENING_ZOOM);
    expect(LABEL.NAME_PX * viewport.zoom).toBe(LABEL.MIN_PX);
    expect(onScreen(drawing.x, viewport.x, viewport.zoom)).toBeCloseTo(MARGINS.left, 5);
    expect(onScreen(drawing.y, viewport.y, viewport.zoom)).toBeCloseTo(MARGINS.top, 5);
  });

  it('should open a large level on the block that was picked', () => {
    const drawing: Rect = { x: 0, y: 0, width: 6000, height: 4000 };
    const focus: Rect = { x: 3000, y: 2000, width: 248, height: 96 };
    const { viewport } = openingView(drawing, CANVAS, MARGINS, focus);

    expect(viewport.zoom).toBe(MIN_OPENING_ZOOM);
    expect(onScreen(focus.x + 124, viewport.x, viewport.zoom)).toBeCloseTo(CANVAS.width / 2, 5);
    expect(onScreen(focus.y + 48, viewport.y, viewport.zoom)).toBeCloseTo(CANVAS.height / 2, 5);
  });

  it('should not pan past the edge of the drawing for a block in a corner', () => {
    const drawing: Rect = { x: 0, y: 0, width: 6000, height: 4000 };
    const corner: Rect = { x: 0, y: 3904, width: 248, height: 96 };
    const { viewport } = openingView(drawing, CANVAS, MARGINS, corner);

    expect(onScreen(0, viewport.x, viewport.zoom)).toBeCloseTo(MARGINS.left, 5);
    expect(onScreen(4000, viewport.y, viewport.zoom)).toBeCloseTo(CANVAS.height - 20, 5);
  });

  it('should centre the axis that fits and pan the one that does not', () => {
    // A long row of blocks: far too wide, not tall at all.
    const drawing: Rect = { x: 0, y: 0, width: 9000, height: 96 };
    const { viewport, whole } = openingView(drawing, CANVAS, MARGINS);

    expect(whole).toBe(false);
    expect(onScreen(0, viewport.x, viewport.zoom)).toBeCloseTo(MARGINS.left, 5);
    const top = onScreen(0, viewport.y, viewport.zoom);
    const bottom = onScreen(96, viewport.y, viewport.zoom);
    expect(top - 0).toBeCloseTo(CANVAS.height - bottom, 5);
  });

  it('should keep the room an open legend needs', () => {
    const drawing: Rect = { x: 0, y: 0, width: 400, height: 400 };
    const { viewport } = openingView(drawing, CANVAS, { ...MARGINS, bottom: 180 });

    expect(onScreen(400, viewport.y, viewport.zoom)).toBeLessThanOrEqual(CANVAS.height - 180);
  });

  it('should survive a canvas with no size yet', () => {
    const { viewport } = openingView(
      { x: 0, y: 0, width: 500, height: 300 },
      { width: 0, height: 0 },
      MARGINS,
    );

    expect(Number.isFinite(viewport.x)).toBe(true);
    expect(viewport.zoom).toBe(MIN_OPENING_ZOOM);
  });
});
