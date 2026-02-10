import { describe, expect, it } from 'vitest';

import { createTestEdge, createTestNode } from '@flowcode/types';

import { findCycles, getExecutionOrder, topologicalSort } from './traverse';

// ============================================================
//  topologicalSort
// ============================================================

describe('topologicalSort', () => {
  it('should return empty array for empty graph', () => {
    expect(topologicalSort([], [])).toEqual([]);
  });

  it('should return single node for graph with one node', () => {
    const node = createTestNode({ id: 'node_a' });
    const result = topologicalSort([node], []);
    expect(result).toHaveLength(1);
    expect(result[0]?.id).toBe('node_a');
  });

  it('should return nodes in dependency order', () => {
    const nodeA = createTestNode({ id: 'node_a' });
    const nodeB = createTestNode({ id: 'node_b' });
    const nodeC = createTestNode({ id: 'node_c' });

    const edges = [
      createTestEdge({
        id: 'e1',
        source: 'node_a',
        target: 'node_b',
        sourceHandle: 'h1',
        targetHandle: 'h2',
      }),
      createTestEdge({
        id: 'e2',
        source: 'node_b',
        target: 'node_c',
        sourceHandle: 'h3',
        targetHandle: 'h4',
      }),
    ];

    const result = topologicalSort([nodeA, nodeB, nodeC], edges);
    const ids = result.map((n) => n.id);
    expect(ids.indexOf('node_a')).toBeLessThan(ids.indexOf('node_b'));
    expect(ids.indexOf('node_b')).toBeLessThan(ids.indexOf('node_c'));
  });

  it('should handle diamond dependencies', () => {
    //  A → B
    //  A → C
    //  B → D
    //  C → D
    const nodeA = createTestNode({ id: 'node_a' });
    const nodeB = createTestNode({ id: 'node_b' });
    const nodeC = createTestNode({ id: 'node_c' });
    const nodeD = createTestNode({ id: 'node_d' });

    const edges = [
      createTestEdge({
        id: 'e1',
        source: 'node_a',
        target: 'node_b',
        sourceHandle: 'h1',
        targetHandle: 'h2',
      }),
      createTestEdge({
        id: 'e2',
        source: 'node_a',
        target: 'node_c',
        sourceHandle: 'h3',
        targetHandle: 'h4',
      }),
      createTestEdge({
        id: 'e3',
        source: 'node_b',
        target: 'node_d',
        sourceHandle: 'h5',
        targetHandle: 'h6',
      }),
      createTestEdge({
        id: 'e4',
        source: 'node_c',
        target: 'node_d',
        sourceHandle: 'h7',
        targetHandle: 'h8',
      }),
    ];

    const result = topologicalSort([nodeA, nodeB, nodeC, nodeD], edges);
    const ids = result.map((n) => n.id);

    // A must come first, D must come last
    expect(ids[0]).toBe('node_a');
    expect(ids[ids.length - 1]).toBe('node_d');
  });

  it('should produce deterministic output for unrelated nodes', () => {
    const nodeA = createTestNode({ id: 'node_a' });
    const nodeB = createTestNode({ id: 'node_b' });
    const nodeC = createTestNode({ id: 'node_c' });

    // No edges — all independent, should be sorted alphabetically
    const result1 = topologicalSort([nodeC, nodeA, nodeB], []);
    const result2 = topologicalSort([nodeB, nodeC, nodeA], []);

    expect(result1.map((n) => n.id)).toEqual(result2.map((n) => n.id));
  });

  it('should throw GraphValidationError on cyclic graph', () => {
    const nodeA = createTestNode({ id: 'node_a' });
    const nodeB = createTestNode({ id: 'node_b' });

    const edges = [
      createTestEdge({
        id: 'e1',
        source: 'node_a',
        target: 'node_b',
        sourceHandle: 'h1',
        targetHandle: 'h2',
      }),
      createTestEdge({
        id: 'e2',
        source: 'node_b',
        target: 'node_a',
        sourceHandle: 'h3',
        targetHandle: 'h4',
      }),
    ];

    expect(() => topologicalSort([nodeA, nodeB], edges)).toThrow('cycles');
  });

  it('should ignore edges referencing non-existent nodes', () => {
    const nodeA = createTestNode({ id: 'node_a' });
    const edges = [
      createTestEdge({
        id: 'e1',
        source: 'node_a',
        target: 'node_missing',
        sourceHandle: 'h1',
        targetHandle: 'h2',
      }),
    ];
    const result = topologicalSort([nodeA], edges);
    expect(result).toHaveLength(1);
    expect(result[0]?.id).toBe('node_a');
  });
});

// ============================================================
//  findCycles
// ============================================================

describe('findCycles', () => {
  it('should return empty array for empty graph', () => {
    expect(findCycles([], [])).toEqual([]);
  });

  it('should return empty array for a DAG', () => {
    const nodeA = createTestNode({ id: 'node_a' });
    const nodeB = createTestNode({ id: 'node_b' });
    const edges = [
      createTestEdge({
        id: 'e1',
        source: 'node_a',
        target: 'node_b',
        sourceHandle: 'h1',
        targetHandle: 'h2',
      }),
    ];
    expect(findCycles([nodeA, nodeB], edges)).toHaveLength(0);
  });

  it('should detect a simple A → B → A cycle', () => {
    const nodeA = createTestNode({ id: 'node_a' });
    const nodeB = createTestNode({ id: 'node_b' });
    const edges = [
      createTestEdge({
        id: 'e1',
        source: 'node_a',
        target: 'node_b',
        sourceHandle: 'h1',
        targetHandle: 'h2',
      }),
      createTestEdge({
        id: 'e2',
        source: 'node_b',
        target: 'node_a',
        sourceHandle: 'h3',
        targetHandle: 'h4',
      }),
    ];
    const cycles = findCycles([nodeA, nodeB], edges);
    expect(cycles.length).toBeGreaterThan(0);
    expect(cycles[0]).toContain('node_a');
    expect(cycles[0]).toContain('node_b');
  });

  it('should detect a 3-node cycle', () => {
    const nodeA = createTestNode({ id: 'node_a' });
    const nodeB = createTestNode({ id: 'node_b' });
    const nodeC = createTestNode({ id: 'node_c' });
    const edges = [
      createTestEdge({
        id: 'e1',
        source: 'node_a',
        target: 'node_b',
        sourceHandle: 'h1',
        targetHandle: 'h2',
      }),
      createTestEdge({
        id: 'e2',
        source: 'node_b',
        target: 'node_c',
        sourceHandle: 'h3',
        targetHandle: 'h4',
      }),
      createTestEdge({
        id: 'e3',
        source: 'node_c',
        target: 'node_a',
        sourceHandle: 'h5',
        targetHandle: 'h6',
      }),
    ];
    const cycles = findCycles([nodeA, nodeB, nodeC], edges);
    expect(cycles.length).toBeGreaterThan(0);
  });

  it('should return empty for disconnected nodes', () => {
    const nodeA = createTestNode({ id: 'node_a' });
    const nodeB = createTestNode({ id: 'node_b' });
    expect(findCycles([nodeA, nodeB], [])).toHaveLength(0);
  });
});

// ============================================================
//  getExecutionOrder
// ============================================================

describe('getExecutionOrder', () => {
  it('should return empty array for empty graph', () => {
    expect(getExecutionOrder([], [])).toEqual([]);
  });

  it('should list zero dependencies for source nodes', () => {
    const nodeA = createTestNode({ id: 'node_a' });
    const nodeB = createTestNode({ id: 'node_b' });
    const edges = [
      createTestEdge({
        id: 'e1',
        source: 'node_a',
        target: 'node_b',
        sourceHandle: 'h1',
        targetHandle: 'h2',
      }),
    ];
    const steps = getExecutionOrder([nodeA, nodeB], edges);
    const stepA = steps.find((s) => s.node.id === 'node_a');
    const stepB = steps.find((s) => s.node.id === 'node_b');

    expect(stepA?.dependencies).toHaveLength(0);
    expect(stepB?.dependencies).toContain('node_a');
  });

  it('should list all direct predecessors for a node with multiple inputs', () => {
    const nodeA = createTestNode({ id: 'node_a' });
    const nodeB = createTestNode({ id: 'node_b' });
    const nodeC = createTestNode({ id: 'node_c' });
    const edges = [
      createTestEdge({
        id: 'e1',
        source: 'node_a',
        target: 'node_c',
        sourceHandle: 'h1',
        targetHandle: 'h2',
      }),
      createTestEdge({
        id: 'e2',
        source: 'node_b',
        target: 'node_c',
        sourceHandle: 'h3',
        targetHandle: 'h4',
      }),
    ];
    const steps = getExecutionOrder([nodeA, nodeB, nodeC], edges);
    const stepC = steps.find((s) => s.node.id === 'node_c');

    expect(stepC?.dependencies).toHaveLength(2);
    expect(stepC?.dependencies).toContain('node_a');
    expect(stepC?.dependencies).toContain('node_b');
  });

  it('should throw on cyclic graph', () => {
    const nodeA = createTestNode({ id: 'node_a' });
    const nodeB = createTestNode({ id: 'node_b' });
    const edges = [
      createTestEdge({
        id: 'e1',
        source: 'node_a',
        target: 'node_b',
        sourceHandle: 'h1',
        targetHandle: 'h2',
      }),
      createTestEdge({
        id: 'e2',
        source: 'node_b',
        target: 'node_a',
        sourceHandle: 'h3',
        targetHandle: 'h4',
      }),
    ];
    expect(() => getExecutionOrder([nodeA, nodeB], edges)).toThrow();
  });

  it('should return steps in topological order', () => {
    const nodeA = createTestNode({ id: 'node_a' });
    const nodeB = createTestNode({ id: 'node_b' });
    const nodeC = createTestNode({ id: 'node_c' });
    const edges = [
      createTestEdge({
        id: 'e1',
        source: 'node_a',
        target: 'node_b',
        sourceHandle: 'h1',
        targetHandle: 'h2',
      }),
      createTestEdge({
        id: 'e2',
        source: 'node_b',
        target: 'node_c',
        sourceHandle: 'h3',
        targetHandle: 'h4',
      }),
    ];
    const steps = getExecutionOrder([nodeA, nodeB, nodeC], edges);
    const ids = steps.map((s) => s.node.id);
    expect(ids).toEqual(['node_a', 'node_b', 'node_c']);
  });
});
