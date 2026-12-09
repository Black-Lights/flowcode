import { describe, expect, it } from 'vitest';

import {
  createPinId,
  createTestCodeNode,
  createTestLevelView,
  createTestLiftedEdge,
  emptyBoundary,
} from '@flowcode/types';
import type { LevelBoundary, LevelPin, LevelView, PinSide } from '@flowcode/types';

import { describeLevel, describePins } from '../components/code-canvas/LevelBar';

import { BLOCK_HEIGHT, BLOCK_WIDTH } from './level-layout';
import { PIN, pinWiresToDraw, placePins } from './level-pins';
import { toPinEdges, toPinNodes } from './level-to-flow';

const MAIN = 'py:src/app.py::main';
const HELPER = 'py:src/app.py::helper';

function pin(side: PinSide, name: string, count = 1): LevelPin {
  const node = createTestCodeNode({ id: `py:${name}.py`, kind: 'file', label: `${name}.py` });
  return { id: createPinId(side, node.id), side, node, count };
}

function wire(source: string, target: string, count = 1) {
  return createTestLiftedEdge({
    id: `${source}=>${target}`,
    source,
    target,
    count,
    exact: count,
    heuristic: 0,
    kinds: { calls: count },
  });
}

function levelWith(boundary: Partial<LevelBoundary>): LevelView {
  return createTestLevelView({ boundary: { ...emptyBoundary(), ...boundary } });
}

const POSITIONS = { [MAIN]: { x: 0, y: 0 }, [HELPER]: { x: 400, y: 300 } };

describe('placePins', () => {
  it('should put users on the left of the blocks and used blocks on the right', () => {
    const user = pin('in', 'user');
    const used = pin('out', 'used');
    const placed = placePins(
      levelWith({ pins: [user, used], edges: [wire(user.id, MAIN), wire(HELPER, used.id)] }),
      POSITIONS,
    );

    expect(placed[user.id]?.x).toBe(0 - PIN.DISTANCE - PIN.WIDTH);
    expect(placed[used.id]?.x).toBe(400 + BLOCK_WIDTH + PIN.DISTANCE);
  });

  it('should put a pin at the height of the block it is wired to', () => {
    const top = pin('in', 'top');
    const bottom = pin('in', 'bottom');
    const placed = placePins(
      levelWith({ pins: [bottom, top], edges: [wire(top.id, MAIN), wire(bottom.id, HELPER)] }),
      POSITIONS,
    );

    expect(placed[top.id]?.y).toBe(BLOCK_HEIGHT / 2 - PIN.HEIGHT / 2);
    expect(placed[bottom.id]?.y).toBe(300 + BLOCK_HEIGHT / 2 - PIN.HEIGHT / 2);
  });

  it('should push pins that want the same height apart, around that height', () => {
    const pins = ['a', 'b', 'c'].map((name) => pin('in', name));
    const placed = placePins(
      levelWith({ pins, edges: pins.map((entry) => wire(entry.id, MAIN)) }),
      POSITIONS,
    );
    const [first = 0, second = 0, third = 0] = pins.map((entry) => placed[entry.id]?.y ?? 0);

    expect(second - first).toBe(PIN.HEIGHT + PIN.GAP);
    expect(third - second).toBe(PIN.HEIGHT + PIN.GAP);
    // The middle pin is where all three wanted to be.
    expect(second).toBe(BLOCK_HEIGHT / 2 - PIN.HEIGHT / 2);
  });

  it('should place nothing when the blocks have no positions yet', () => {
    const user = pin('in', 'user');
    expect(placePins(levelWith({ pins: [user], edges: [wire(user.id, MAIN)] }), {})).toEqual({});
    expect(placePins(levelWith({}), POSITIONS)).toEqual({});
  });
});

describe('pinWiresToDraw', () => {
  it('should draw every wire of a pin that reaches few blocks', () => {
    const user = pin('in', 'user');
    const drawn = pinWiresToDraw({
      ...emptyBoundary(),
      pins: [user],
      edges: [wire(user.id, MAIN), wire(user.id, HELPER)],
    });

    expect(drawn.edges).toHaveLength(2);
    expect(drawn.reach.get(user.id)).toBe(2);
  });

  it('should draw only the heaviest wires of a pin that reaches many blocks', () => {
    const user = pin('in', 'tests');
    const edges = Array.from({ length: 20 }, (_, index) =>
      wire(user.id, `py:src/app.py::f${String(index)}`, index + 1),
    );
    const drawn = pinWiresToDraw({ ...emptyBoundary(), pins: [user], edges });

    expect(drawn.edges).toHaveLength(PIN.MAX_WIRES);
    expect(Math.min(...drawn.edges.map((edge) => edge.count))).toBe(20 - PIN.MAX_WIRES + 1);
    expect(drawn.reach.get(user.id)).toBe(20);
  });
});

describe('pins on the canvas', () => {
  const user = pin('in', 'user', 3);
  const used = pin('out', 'used', 2);
  const level = levelWith({
    pins: [user, used],
    edges: [wire(user.id, MAIN, 3), wire(HELPER, used.id, 2)],
  });

  it('should make a node per placed pin that cannot be dragged or selected', () => {
    const nodes = toPinNodes(level, placePins(level, POSITIONS));

    expect(nodes.map((node) => node.id)).toEqual([user.id, used.id]);
    expect(nodes[0]).toMatchObject({
      type: 'boundary-pin',
      draggable: false,
      selectable: false,
      width: PIN.WIDTH,
      height: PIN.HEIGHT,
      data: { reach: 1, drawn: 1 },
    });
    // No positions yet: no pins yet.
    expect(toPinNodes(level, {})).toEqual([]);
  });

  it('should draw the wires of placed pins, marked as boundary wires', () => {
    const edges = toPinEdges(level, new Set([user.id, used.id]));

    expect(edges.map((edge) => `${edge.source} -> ${edge.target}`)).toEqual([
      `${user.id} -> ${MAIN}`,
      `${HELPER} -> ${used.id}`,
    ]);
    expect(edges.every((edge) => edge.data?.boundary === true && edge.data.route === null)).toBe(
      true,
    );
    expect(toPinEdges(level, new Set())).toEqual([]);
  });

  it('should say in the level bar how many outside blocks are on pins', () => {
    expect(describePins(level)).toBe('2 outside blocks on pins');
    expect(describePins(levelWith({}))).toBe('');
    const crowded = levelWith({
      pins: [user],
      edges: [wire(user.id, MAIN)],
      hidden: { in: { pins: 4, edges: 9 }, out: { pins: 1, edges: 1 } },
    });
    expect(describePins(crowded)).toBe(
      'the 1 most connected outside blocks on pins, 5 more in the side panel',
    );
    expect(describeLevel(level, 'drawing', null)).toBe(
      '2 blocks and 1 edge; 2 outside blocks on pins',
    );
  });
});
