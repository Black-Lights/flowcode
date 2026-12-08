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
  placeNewBlocks,
  toElkGraph,
  wiresToDraw,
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

describe('wiresToDraw', () => {
  const blocks = (count: number): LevelView['blocks'] =>
    Array.from({ length: count }, (_, index) =>
      createTestLevelBlock({ node: createTestCodeNode({ id: `py:a.py::f${String(index)}` }) }),
    );
  const edges = (counts: readonly number[]): LevelView['edges'] =>
    counts.map((count, index) =>
      createTestLiftedEdge({
        source: `py:a.py::f${String(index)}`,
        target: `py:a.py::g${String(index)}`,
        count,
      }),
    );

  it('should draw every wire of a level that is not dense', () => {
    const view = { blocks: blocks(10), edges: edges(Array.from({ length: 60 }, () => 1)) };

    expect(wiresToDraw(view)).toEqual({ edges: view.edges, minCount: 1 });
  });

  it('should keep the heaviest wires of a dense level, two per block at most', () => {
    // 40 blocks allow 80 wires. 70 wires stand for 3 edges, 20 for 2 and 30 for 1.
    const counts = [
      ...Array.from({ length: 70 }, () => 3),
      ...Array.from({ length: 20 }, () => 2),
      ...Array.from({ length: 30 }, () => 1),
    ];
    const drawn = wiresToDraw({ blocks: blocks(40), edges: edges(counts) });

    // The wires of 2 would only fit in part, so none of them is drawn.
    expect(drawn.minCount).toBe(3);
    expect(drawn.edges).toHaveLength(70);
  });

  it('should keep the order of the level', () => {
    const counts = [...Array.from({ length: 61 }, () => 1), 5, 4];
    const drawn = wiresToDraw({ blocks: blocks(2), edges: edges(counts) });

    expect(drawn.minCount).toBe(2);
    expect(drawn.edges.map((edge) => edge.count)).toEqual([5, 4]);
  });
});

describe('placeNewBlocks', () => {
  const id = (index: number): string => `py:app.py::f${String(index)}`;
  const overlap = (a: { x: number; y: number }, b: { x: number; y: number }): boolean =>
    Math.abs(a.x - b.x) < BLOCK_WIDTH && Math.abs(a.y - b.y) < BLOCK_HEIGHT;

  it('should keep every saved position and place only the new blocks', async () => {
    const saved = { [id(0)]: { x: 100, y: 100 }, [id(1)]: { x: 600, y: 100 } };
    const view = { ...levelOf(4, [[0, 1]]), positions: saved };

    const layout = await computeLevelLayout(view, { layout: vi.fn() });

    expect(layout.mode).toBe('saved');
    expect(layout.positions[id(0)]).toEqual(saved[id(0)]);
    expect(layout.positions[id(1)]).toEqual(saved[id(1)]);
    const spots = Object.values(layout.positions);
    expect(spots).toHaveLength(4);
    for (const [index, a] of spots.entries()) {
      for (const b of spots.slice(index + 1)) expect(overlap(a, b)).toBe(false);
    }
  });

  it('should put a new block to the right of what calls it and to the left of what it calls', () => {
    const base = { [id(0)]: { x: 1000, y: 400 } };
    // f0 calls f1: f1 is new and goes to the right of f0.
    const called = placeNewBlocks({ ...levelOf(2, [[0, 1]]), positions: base });
    expect(called[id(1)]?.x).toBeGreaterThan(1000);
    expect(called[id(1)]?.y).toBe(400);
    // f1 calls f0: f1 is new and goes to the left of f0.
    const caller = placeNewBlocks({ ...levelOf(2, [[1, 0]]), positions: base });
    expect(caller[id(1)]?.x).toBeLessThan(1000);
  });

  it('should put a new block with no edges under the level', () => {
    const placed = placeNewBlocks({
      ...levelOf(3),
      positions: { [id(0)]: { x: 50, y: 0 }, [id(1)]: { x: 400, y: 300 } },
    });

    expect(placed[id(2)]?.x).toBe(50);
    expect(placed[id(2)]?.y).toBeGreaterThan(300);
  });

  it('should take the next free spot when the wanted one is taken', () => {
    const view = {
      ...levelOf(4, [
        [0, 1],
        [0, 2],
        [0, 3],
      ]),
      positions: { [id(0)]: { x: 0, y: 0 } },
    };
    const placed = placeNewBlocks(view);

    const spots = [placed[id(1)], placed[id(2)], placed[id(3)]];
    expect(new Set(spots.map((spot) => `${String(spot?.x)},${String(spot?.y)}`)).size).toBe(3);
    for (const spot of spots) expect(spot?.x).toBeGreaterThan(0);
  });
});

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
  it('should give every block the fixed size and ask for right-angle wires', () => {
    const view = levelOf(3, [[1, 2]]);
    const graph = toElkGraph(
      view,
      view.edges.map((edge) => ({ edge, reversed: false })),
    );

    expect(graph.children).toHaveLength(3);
    expect(graph.children?.[0]).toEqual({
      id: 'py:app.py::f0',
      width: BLOCK_WIDTH,
      height: BLOCK_HEIGHT,
    });
    expect(graph.layoutOptions?.['elk.algorithm']).toBe('layered');
    expect(graph.layoutOptions?.['elk.edgeRouting']).toBe('ORTHOGONAL');
  });

  it('should weigh a wire by its exact edges and turn round the ones marked reversed', () => {
    const strong = createTestLiftedEdge({
      source: 'py:app.py::f0',
      target: 'py:app.py::f1',
      count: 40,
      exact: 38,
      heuristic: 2,
    });
    const guess = createTestLiftedEdge({
      source: 'py:app.py::f1',
      target: 'py:app.py::f0',
      exact: 0,
      heuristic: 1,
    });
    const graph = toElkGraph(levelOf(2), [
      { edge: strong, reversed: false },
      { edge: guess, reversed: true },
    ]);

    expect(graph.edges?.[0]).toMatchObject({
      sources: ['py:app.py::f0'],
      targets: ['py:app.py::f1'],
      layoutOptions: { 'elk.layered.priority.direction': '38' },
    });
    // The guess is handed over pointing the same way as the exact wire.
    expect(graph.edges?.[1]).toMatchObject({
      id: guess.id,
      sources: ['py:app.py::f0'],
      targets: ['py:app.py::f1'],
      layoutOptions: { 'elk.layered.priority.direction': '0' },
    });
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

  it('should not let a guess change which block is left of which', async () => {
    // f0 -> f1 -> f2 for certain; one name match claims f2 calls f0, which would close a cycle.
    const view = levelOf(3, [
      [0, 1],
      [1, 2],
    ]);
    const guess = createTestLiftedEdge({
      source: 'py:app.py::f2',
      target: 'py:app.py::f0',
      exact: 0,
      heuristic: 1,
    });
    view.edges.push(guess);

    const { positions, routes, mode } = await computeLevelLayout(view, new ELK());
    const x = (index: number): number => positions[`py:app.py::f${String(index)}`]?.x ?? Number.NaN;

    expect(mode).toBe('layered');
    expect(x(0)).toBeLessThan(x(1));
    expect(x(1)).toBeLessThan(x(2));
    // The guess is still routed, from its real source on the right to its target on the left.
    const route = routes[guess.id];
    expect(route?.length).toBeGreaterThanOrEqual(2);
    expect(route?.[0]?.x).toBeGreaterThan(route?.at(-1)?.x ?? Number.POSITIVE_INFINITY);
  });

  it('should return a route with right-angle corners for every routed wire', async () => {
    const view = levelOf(4, [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 3],
      [0, 3],
    ]);
    const { routes } = await computeLevelLayout(view, new ELK());

    expect(Object.keys(routes).sort()).toEqual(view.edges.map((edge) => edge.id).sort());
    for (const points of Object.values(routes)) {
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        expect(a?.x === b?.x || a?.y === b?.y).toBe(true);
      }
    }
  });

  it('should lay out a level whose edges are all guesses', async () => {
    const view = levelOf(2);
    view.edges = [
      createTestLiftedEdge({
        source: 'py:app.py::f0',
        target: 'py:app.py::f1',
        exact: 0,
        heuristic: 3,
      }),
    ];
    const { positions, routes } = await computeLevelLayout(view, new ELK());

    expect(positions['py:app.py::f0']?.x).toBeLessThan(positions['py:app.py::f1']?.x ?? 0);
    expect(Object.keys(routes)).toHaveLength(1);
  });

  it('should leave a guess between two blocks of one layer without a route', async () => {
    // f0 calls f1 and f2 for certain, so f1 and f2 share a layer; a guess links the two.
    const view = levelOf(3, [
      [0, 1],
      [0, 2],
    ]);
    const guess = createTestLiftedEdge({
      source: 'py:app.py::f1',
      target: 'py:app.py::f2',
      exact: 0,
      heuristic: 1,
    });
    view.edges.push(guess);
    const { positions, routes } = await computeLevelLayout(view, new ELK());

    expect(positions['py:app.py::f1']?.x).toBe(positions['py:app.py::f2']?.x);
    expect(routes[guess.id]).toBeUndefined();
    expect(Object.keys(routes)).toHaveLength(2);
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
    const { positions, mode, routes } = await computeLevelLayout(view, failingEngine);

    expect(mode).toBe('saved');
    expect(routes).toEqual({});
    expect(positions).toEqual({
      'py:app.py::f0': { x: 500, y: 40 },
      'py:app.py::f1': { x: -20, y: 300 },
    });
  });

  it('should keep a saved position and place the rest beside it when a block is new', async () => {
    const view = levelOf(3, [[0, 1]]);
    view.positions = { 'py:app.py::f0': { x: 900, y: 900 } };
    const { positions, mode, routes } = await computeLevelLayout(view, failingEngine);

    // The level stays the user's: no layout is computed and no wire is routed.
    expect(mode).toBe('saved');
    expect(routes).toEqual({});
    expect(positions['py:app.py::f0']).toEqual({ x: 900, y: 900 });
    expect(positions['py:app.py::f1']).toBeDefined();
    expect(positions['py:app.py::f2']).toBeDefined();
  });

  it('should return nothing for an empty level', async () => {
    const { positions } = await computeLevelLayout(levelOf(0), new ELK());
    expect(positions).toEqual({});
  });
});
