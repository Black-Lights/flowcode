import { describe, expect, it } from 'vitest';

import {
  createTestCodeNode,
  createTestLevelBlock,
  createTestLevelView,
  createTestLiftedEdge,
} from '@flowcode/types';

import { filterLevel } from './block-filter';
import {
  LEGEND_EDGE_KINDS,
  LEGEND_NODE_KINDS,
  NODE_KIND_WORD,
  describeChildren,
  formatCount,
  formatLocation,
  isReferenceWire,
} from './code-node-style';
import {
  describeCalls,
  describeEdge,
  describeOutside,
  dominantKind,
  edgeStrokeWidth,
  toFlowEdges,
  toFlowNodes,
  unresolvedCalls,
} from './level-to-flow';

describe('toFlowNodes', () => {
  it('should make one fixed-size node per block at its position', () => {
    const view = createTestLevelView();
    const nodes = toFlowNodes(view, { 'py:src/app.py::main': { x: 10, y: 20 } }, null);

    expect(nodes.map((node) => node.id)).toEqual(['py:src/app.py::main', 'py:src/app.py::helper']);
    expect(nodes[0]).toMatchObject({
      type: 'code-block',
      position: { x: 10, y: 20 },
      selected: false,
      connectable: false,
    });
    expect(nodes[1]?.position).toEqual({ x: 0, y: 0 });
    expect(nodes[0]?.data.block).toBe(view.blocks[0]);
  });

  it('should mark the selected block', () => {
    const nodes = toFlowNodes(createTestLevelView(), {}, 'py:src/app.py::helper');
    expect(nodes.map((node) => node.selected)).toEqual([false, true]);
  });
});

describe('a level under a filter', () => {
  it('should dim the blocks that do not match and the edges that touch them', () => {
    const view = createTestLevelView();
    const [first, second] = view.blocks.map((block) => block.node.id);
    const filter = filterLevel(view, 'helper');

    const nodes = toFlowNodes(view, {}, null, filter);
    expect(nodes.map((node) => [node.id, node.data.dimmed])).toEqual([
      [first, true],
      [second, false],
    ]);
    expect(toFlowEdges(view, {}, filter)[0]?.data?.dimmed).toBe(true);
    expect(toFlowEdges(view, {}, null)[0]?.data?.dimmed).toBe(false);
    expect(toFlowNodes(view, {}, null)[0]?.data.dimmed).toBe(false);
  });

  it('should say on a group how many of its blocks match', () => {
    const view = createTestLevelView({
      blocks: [
        createTestLevelBlock({
          node: {
            ...createTestCodeNode({ id: 'py:a.py::A#prefix:on', label: 'on_*' }),
            kind: 'group',
          },
          members: ['on_key', 'on_mount', 'on_exit'],
        }),
      ],
      edges: [],
    });

    expect(toFlowNodes(view, {}, null, filterLevel(view, 'key'))[0]?.data.matchNote).toBe(
      '1 of 3 match',
    );
    expect(toFlowNodes(view, {}, null)[0]?.data.matchNote).toBe('');
  });
});

describe('unresolvedCalls', () => {
  it('should count ambiguous calls only', () => {
    const block = createTestLevelBlock({
      calls: { total: 20, resolved: 5, ambiguous: 3, unmatched: 12 },
    });
    expect(unresolvedCalls(block)).toBe(3);
    expect(describeCalls(block)).toBe(
      '20 call sites: 5 with an edge, 3 ambiguous (project name, no edge drawn), ' +
        '12 to builtins, third-party code or parameters',
    );
  });

  it('should say how many edges leave the level at a block', () => {
    expect(describeOutside(createTestLevelBlock({ external: { in: 479, out: 1028 } }))).toBe(
      '479 in, 1,028 out',
    );
    expect(describeOutside(createTestLevelBlock())).toBe('');
  });

  it('should be zero for a block with no code', () => {
    const block = createTestLevelBlock({ calls: null });
    expect(unresolvedCalls(block)).toBe(0);
    expect(describeCalls(block)).toBe('No call sites');
  });
});

describe('toFlowEdges', () => {
  it('should draw an edge solid when any underlying edge is exact', () => {
    const view = createTestLevelView({
      edges: [createTestLiftedEdge({ count: 5, kinds: { calls: 5 }, exact: 1, heuristic: 4 })],
    });
    const [edge] = toFlowEdges(view);

    expect(edge?.type).toBe('lifted');
    expect(edge?.data?.heuristic).toBe(false);
    expect(edge?.data?.label).toBe('5, 4 guessed');
    expect(edge?.data?.title).toBe('5 calls. 4 of them are name matches.');
  });

  it('should draw an edge dashed when every underlying edge is heuristic', () => {
    const view = createTestLevelView({
      edges: [createTestLiftedEdge({ count: 2, kinds: { calls: 2 }, exact: 0, heuristic: 2 })],
    });
    const [edge] = toFlowEdges(view);

    expect(edge?.data?.heuristic).toBe(true);
    expect(edge?.data?.label).toBe('2 guessed');
    expect(edge?.data?.title).toBe('2 calls. All name matches, may be wrong.');
  });

  it('should leave a single exact edge without a label', () => {
    const [edge] = toFlowEdges(createTestLevelView());

    expect(edge?.data?.label).toBe('');
    expect(edge?.data?.title).toBe('1 calls. All exact.');
    expect(edge?.data?.head).toBe('filled');
    expect(edge?.data?.route).toBeNull();
    expect(edge?.source).toBe('py:src/app.py::main');
    expect(edge?.target).toBe('py:src/app.py::helper');
  });

  it('should leave a single heuristic edge without a label: its dashes say it', () => {
    expect(describeEdge(createTestLiftedEdge({ exact: 0, heuristic: 1 }))).toEqual({
      label: '',
      title: '1 calls. A name match, may be wrong.',
    });
  });

  it('should pick the arrowhead from the most common kind', () => {
    const edge = createTestLiftedEdge({ count: 6, kinds: { calls: 1, imports: 4, inherits: 1 } });
    expect(dominantKind(edge)).toBe('imports');
    expect(describeEdge(edge).title).toBe('1 calls, 4 imports, 1 inherits. All exact.');

    const [imports] = toFlowEdges(createTestLevelView({ edges: [edge] }));
    expect(imports?.data?.head).toBe('open');
    const [inherits] = toFlowEdges(
      createTestLevelView({ edges: [createTestLiftedEdge({ kinds: { inherits: 1 } })] }),
    );
    expect(inherits?.data?.head).toBe('hollow');
  });

  it('should carry the route of an edge the layout routed', () => {
    const view = createTestLevelView();
    const route = [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
    ];
    const [edge] = toFlowEdges(view, { [view.edges[0]?.id ?? '']: route });
    expect(edge?.data?.route).toBe(route);
  });

  it('should grow the stroke slowly and cap it', () => {
    expect(edgeStrokeWidth(1)).toBe(1.25);
    expect(edgeStrokeWidth(16)).toBe(2.25);
    expect(edgeStrokeWidth(1_000_000)).toBe(3.5);
    expect(edgeStrokeWidth(0)).toBe(1.25);
  });
});

describe('describeChildren', () => {
  it('should name what each kind holds', () => {
    expect(describeChildren('folder', 12)).toBe('12 items');
    expect(describeChildren('file', 1)).toBe('1 definition');
    expect(describeChildren('class', 701)).toBe('701 members');
    expect(describeChildren('function', 2)).toBe('2 nested definitions');
    expect(describeChildren('method', 0)).toBe('');
  });

  it('should format large counts with separators', () => {
    expect(formatCount(37975)).toBe('37,975');
  });

  it('should write a place in a file as path and line', () => {
    expect(formatLocation('src/app.py', 12)).toBe('src/app.py:12');
    expect(formatLocation('src/app.py', 12, 40)).toBe('src/app.py:12-40');
    expect(formatLocation('src/app.py', 12, 12)).toBe('src/app.py:12');
    expect(formatLocation('src/app.py')).toBe('src/app.py');
    expect(formatLocation('')).toBe('.');
  });
});

describe('reference wires', () => {
  it('should be a chain line only when every edge behind the wire is a use', () => {
    expect(isReferenceWire({ references: 3 })).toBe(true);
    expect(isReferenceWire({ references: 2, calls: 0 })).toBe(true);
    expect(isReferenceWire({ references: 2, calls: 1 })).toBe(false);
    expect(isReferenceWire({ calls: 4 })).toBe(false);
    expect(isReferenceWire({})).toBe(false);
  });

  it('should mark the wire of a level and give it the open head of a dependency', () => {
    const view = createTestLevelView();
    const [first, second] = view.blocks;
    if (!first || !second) throw new Error('The test level needs two blocks');
    const edges = toFlowEdges({
      ...view,
      edges: [
        createTestLiftedEdge({
          id: 'uses',
          source: first.node.id,
          target: second.node.id,
          count: 2,
          exact: 2,
          heuristic: 0,
          kinds: { references: 2 },
        }),
      ],
    });

    expect(edges[0]?.data).toMatchObject({ reference: true, heuristic: false, head: 'open' });
  });

  it('should name a variable as a kind of block', () => {
    expect(NODE_KIND_WORD.variable).toBe('variable');
    expect(LEGEND_NODE_KINDS).toContain('variable');
    expect(LEGEND_EDGE_KINDS).toContain('references');
  });
});
