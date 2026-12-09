import { describe, expect, it } from 'vitest';

import { SPLIT, TERMINAL_DOCK, effectiveDock, fitSplit, splitLimits } from './terminal-dock';

describe('splitLimits and fitSplit', () => {
  it('never lets the terminal take the canvas minimum', () => {
    const limits = splitLimits(700, SPLIT.CANVAS_MIN_HEIGHT, SPLIT.TERMINAL_MIN_HEIGHT);
    expect(limits.max).toBe(700 - SPLIT.HANDLE - SPLIT.CANVAS_MIN_HEIGHT);
    expect(fitSplit(5000, limits)).toBe(limits.max);
    expect(700 - SPLIT.HANDLE - fitSplit(5000, limits)).toBe(SPLIT.CANVAS_MIN_HEIGHT);
  });

  it('keeps the wanted size when it fits and the terminal minimum when it is too small', () => {
    const limits = splitLimits(900, SPLIT.CANVAS_MIN_HEIGHT, SPLIT.TERMINAL_MIN_HEIGHT);
    expect(fitSplit(300, limits)).toBe(300);
    expect(fitSplit(10, limits)).toBe(SPLIT.TERMINAL_MIN_HEIGHT);
  });

  it('gives the canvas the room when the area is too small for both', () => {
    const limits = splitLimits(320, SPLIT.CANVAS_MIN_HEIGHT, SPLIT.TERMINAL_MIN_HEIGHT);
    expect(limits.max).toBe(320 - SPLIT.HANDLE - SPLIT.CANVAS_MIN_HEIGHT);
    expect(limits.min).toBe(limits.max);
    expect(fitSplit(280, limits)).toBe(limits.max);
    expect(splitLimits(100, SPLIT.CANVAS_MIN_HEIGHT, SPLIT.TERMINAL_MIN_HEIGHT)).toEqual({
      min: 0,
      max: 0,
    });
  });

  it('uses the wanted size before the area is measured', () => {
    const limits = splitLimits(null, SPLIT.CANVAS_MIN_HEIGHT, SPLIT.TERMINAL_MIN_HEIGHT);
    expect(fitSplit(280, limits)).toBe(280);
  });
});

describe('effectiveDock', () => {
  it('docks on the right when the canvas and a usable terminal fit side by side', () => {
    expect(effectiveDock(TERMINAL_DOCK.RIGHT, 1200)).toBe(TERMINAL_DOCK.RIGHT);
    expect(effectiveDock(TERMINAL_DOCK.RIGHT, null)).toBe(TERMINAL_DOCK.RIGHT);
  });

  it('falls back to the bottom on a narrow work area', () => {
    expect(effectiveDock(TERMINAL_DOCK.RIGHT, 600)).toBe(TERMINAL_DOCK.BOTTOM);
  });

  it('leaves a bottom dock alone', () => {
    expect(effectiveDock(TERMINAL_DOCK.BOTTOM, 3000)).toBe(TERMINAL_DOCK.BOTTOM);
  });
});
