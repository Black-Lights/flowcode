import { describe, expect, it } from 'vitest';

import { wireLabelPoint, wirePath } from './wire-path';

describe('wirePath', () => {
  it('should draw a straight wire as one line', () => {
    expect(
      wirePath([
        { x: 0, y: 10 },
        { x: 100, y: 10 },
      ]),
    ).toBe('M 0 10 L 100 10');
  });

  it('should round each corner with a curve through the corner point', () => {
    const d = wirePath(
      [
        { x: 0, y: 0 },
        { x: 50, y: 0 },
        { x: 50, y: 40 },
        { x: 120, y: 40 },
      ],
      6,
    );
    expect(d).toBe('M 0 0 L 44 0 Q 50 0 50 6 L 50 34 Q 50 40 56 40 L 120 40');
  });

  it('should shrink the radius on a run shorter than two radii', () => {
    const d = wirePath(
      [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 4, y: 100 },
      ],
      6,
    );
    // The first run is 4 long, so the corner starts at its middle.
    expect(d).toBe('M 0 0 L 2 0 Q 4 0 4 2 L 4 100');
  });

  it('should return nothing for fewer than two points', () => {
    expect(wirePath([])).toBe('');
    expect(wirePath([{ x: 1, y: 1 }])).toBe('');
  });
});

describe('wireLabelPoint', () => {
  const route = [
    { x: 0, y: 0 },
    { x: 300, y: 0 },
    { x: 300, y: 50 },
    { x: 400, y: 50 },
  ];

  it('should sit at the middle of the longest run', () => {
    expect(wireLabelPoint(route)).toEqual({ x: 150, y: 0 });
  });

  it('should move along the run with the slot, so neighbours do not overlap', () => {
    expect(wireLabelPoint(route, 1)).toEqual({ x: 90, y: 0 });
    expect(wireLabelPoint(route, 2)).toEqual({ x: 210, y: 0 });
    expect(wireLabelPoint(route, 3)).toEqual({ x: 150, y: 0 });
  });

  it('should return null when there is no run', () => {
    expect(wireLabelPoint([{ x: 0, y: 0 }])).toBeNull();
    expect(wireLabelPoint([])).toBeNull();
  });
});
