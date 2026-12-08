import ELK from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it, vi } from 'vitest';

import {
  createTestCodeNode,
  createTestLevelBlock,
  createTestLevelView,
  createTestLiftedEdge,
} from '@flowcode/types';
import type { LevelView } from '@flowcode/types';

import {
  BLOCK_HEIGHT,
  BLOCK_WIDTH,
  GRID_LAYOUT_THRESHOLD,
  computeLevelLayout,
  gridLayout,
  toElkGraph,
} from './level-layout';
import type { ElkGraph, LayoutEngine } from './level-layout';

function levelOf(count: number, edges: [number, number][] = []): LevelView {
  const id = (index: number): string => `py:app.py::f${String(index)}`;
  return createTestLevelView({
    blocks: Array.from({ length: count }, (_, index) =>
      createTestLevelBlock({
        node: createTestCodeNode({ id: id(index), label: `f${String(index)}` }),
      }),
    ),
    edges: edges.map(([source, target]) =>
      createTestLiftedEdge({ source: id(source), target: id(target) }),
    ),
  });
}

function overlaps(positions: Record<string, { x: number; y: number }>): boolean {
  const boxes = Object.values(positions);
  return boxes.some((a, i) =>
    boxes.some(
      (b, j) => i < j && Math.abs(a.x - b.x) < BLOCK_WIDTH && Math.abs(a.y - b.y) < BLOCK_HEIGHT,
    ),
  );
}

const failingEngine: LayoutEngine = {
  layout: () => Promise.reject(new Error('worker crashed')),
};

describe('gridLayout', () => {
  it('should place blocks in rows without overlap, in the order given', () => {
    const ids = Array.from({ length: 701 }, (_, index) => `n${String(index)}`);
    const positions = gridLayout(ids);

    expect(Object.keys(positions)).toHaveLength(701);
    expect(overlaps(positions)).toBe(false);
    expect(positions['n0']).toEqual({ x: 0, y: 0 });
    expect(positions['n1']?.y).toBe(0);
    expect(positions['n1']?.x).toBeGreaterThan(0);
  });

  it('should be wider than tall', () => {
    const positions = Object.values(gridLayout(Array.from({ length: 400 }, (_, i) => String(i))));
    const width = Math.max(...positions.map((p) => p.x)) + BLOCK_WIDTH;
    const height = Math.max(...positions.map((p) => p.y)) + BLOCK_HEIGHT;

    expect(width / height).toBeGreaterThan(1.2);
    expect(width / height).toBeLessThan(2.2);
  });

  it('should handle an empty level and a single block', () => {
    expect(gridLayout([])).toEqual({});
    expect(gridLayout(['a'])).toEqual({ a: { x: 0, y: 0 } });
  });
});

describe('toElkGraph', () => {
  it('should give every block the fixed size and list exact edges before guesses', () => {
    const view = levelOf(3);
    view.edges = [
      createTestLiftedEdge({
        source: 'py:app.py::f0',
        target: 'py:app.py::f1',
        exact: 0,
        heuristic: 1,
      }),
      createTestLiftedEdge({ source: 'py:app.py::f1', target: 'py:app.py::f2' }),
    ];
    const graph = toElkGraph(view);

    expect(graph.children).toHaveLength(3);
    expect(graph.children?.[0]).toEqual({
      id: 'py:app.py::f0',
      width: BLOCK_WIDTH,
      height: BLOCK_HEIGHT,
    });
    expect(graph.edges?.map((edge) => edge.sources[0])).toEqual(['py:app.py::f1', 'py:app.py::f0']);
    expect(graph.layoutOptions?.['elk.algorithm']).toBe('layered');
  });
});

describe('computeLevelLayout', () => {
  it('should put a caller to the left of what it calls, using the real elkjs', async () => {
    const view = levelOf(4, [
      [0, 1],
      [1, 2],
      [0, 3],
    ]);
    const { positions, mode } = await computeLevelLayout(view, new ELK());

    expect(mode).toBe('layered');
    expect(Object.keys(positions)).toHaveLength(4);
    expect(overlaps(positions)).toBe(false);
    const x = (index: number): number => positions[`py:app.py::f${String(index)}`]?.x ?? Number.NaN;
    expect(x(0)).toBeLessThan(x(1));
    expect(x(1)).toBeLessThan(x(2));
    expect(x(0)).toBeLessThan(x(3));
  });

  it('should lay out a level with cycles and with no edges at all', async () => {
    const cyclic = await computeLevelLayout(
      levelOf(3, [
        [0, 1],
        [1, 0],
        [1, 2],
        [2, 0],
      ]),
      new ELK(),
    );
    expect(cyclic.mode).toBe('layered');
    expect(overlaps(cyclic.positions)).toBe(false);

    const loose = await computeLevelLayout(levelOf(12), new ELK());
    expect(loose.mode).toBe('layered');
    expect(Object.keys(loose.positions)).toHaveLength(12);
    expect(overlaps(loose.positions)).toBe(false);
  });

  it('should use a grid above the threshold and never call elkjs', async () => {
    const engine = { layout: vi.fn() };
    const { positions, mode } = await computeLevelLayout(
      levelOf(GRID_LAYOUT_THRESHOLD + 1),
      engine,
    );

    expect(mode).toBe('grid');
    expect(engine.layout).not.toHaveBeenCalled();
    expect(Object.keys(positions)).toHaveLength(GRID_LAYOUT_THRESHOLD + 1);
  });

  it('should still use elkjs at exactly the threshold', async () => {
    const engine: LayoutEngine = {
      layout: vi.fn((graph: ElkGraph) =>
        Promise.resolve({
          ...graph,
          children: (graph.children ?? []).map((child, index) => ({
            ...child,
            x: index * 300,
            y: 0,
          })),
        }),
      ),
    };
    const { mode } = await computeLevelLayout(levelOf(GRID_LAYOUT_THRESHOLD), engine);

    expect(mode).toBe('layered');
    expect(engine.layout).toHaveBeenCalledTimes(1);
  });

  it('should fall back to the grid when elkjs fails', async () => {
    const { positions, mode } = await computeLevelLayout(levelOf(5, [[0, 1]]), failingEngine);

    expect(mode).toBe('grid');
    expect(positions).toEqual(gridLayout(Object.keys(positions)));
  });

  it('should use saved positions alone when every block has one', async () => {
    const view = levelOf(2, [[0, 1]]);
    view.positions = {
      'py:app.py::f0': { x: 500, y: 40 },
      'py:app.py::f1': { x: -20, y: 300 },
      'py:other.py::gone': { x: 1, y: 1 },
    };
    const { positions, mode } = await computeLevelLayout(view, failingEngine);

    expect(mode).toBe('saved');
    expect(positions).toEqual({
      'py:app.py::f0': { x: 500, y: 40 },
      'py:app.py::f1': { x: -20, y: 300 },
    });
  });

  it('should keep a saved position and compute the rest when a block is new', async () => {
    const view = levelOf(3, [[0, 1]]);
    view.positions = { 'py:app.py::f0': { x: 900, y: 900 } };
    const { positions, mode } = await computeLevelLayout(view, new ELK());

    expect(mode).toBe('layered');
    expect(positions['py:app.py::f0']).toEqual({ x: 900, y: 900 });
    expect(positions['py:app.py::f1']).toBeDefined();
    expect(positions['py:app.py::f2']).toBeDefined();
  });

  it('should return nothing for an empty level', async () => {
    const { positions } = await computeLevelLayout(levelOf(0), new ELK());
    expect(positions).toEqual({});
  });
});
