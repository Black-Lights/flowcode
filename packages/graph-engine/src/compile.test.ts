import { describe, expect, it } from 'vitest';

import { createTestEdge, createTestNode } from '@flowcode/types';

import { resolveNodeDependencies, resolvePackageDependencies } from './compile';

// ============================================================
//  resolveNodeDependencies
// ============================================================

describe('resolveNodeDependencies', () => {
  it('should return empty array for a node with no upstream edges', () => {
    const node = createTestNode({ id: 'node_a' });
    const deps = resolveNodeDependencies('node_a', [node], []);
    expect(deps).toHaveLength(0);
  });

  it('should return direct upstream node', () => {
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
    const result = resolveNodeDependencies('node_b', [nodeA, nodeB], edges);
    expect(result).toHaveLength(1);
    expect(result[0]?.id).toBe('node_a');
  });

  it('should return transitive upstream nodes', () => {
    // A → B → C — resolving C should give [B, A]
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
    const result = resolveNodeDependencies('node_c', [nodeA, nodeB, nodeC], edges);
    const ids = result.map((n) => n.id);
    expect(ids).toContain('node_a');
    expect(ids).toContain('node_b');
    expect(ids).toHaveLength(2);
  });

  it('should handle diamond dependency graph', () => {
    //  A → B → D
    //  A → C → D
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
    const result = resolveNodeDependencies('node_d', [nodeA, nodeB, nodeC, nodeD], edges);
    const ids = result.map((n) => n.id);
    expect(ids).toContain('node_a');
    expect(ids).toContain('node_b');
    expect(ids).toContain('node_c');
    // A should appear only once
    expect(ids.filter((id) => id === 'node_a')).toHaveLength(1);
  });

  it('should not include the target node itself', () => {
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
    const result = resolveNodeDependencies('node_b', [nodeA, nodeB], edges);
    expect(result.every((n) => n.id !== 'node_b')).toBe(true);
  });

  it('should return empty for non-existent nodeId', () => {
    const nodeA = createTestNode({ id: 'node_a' });
    const result = resolveNodeDependencies('node_missing', [nodeA], []);
    expect(result).toHaveLength(0);
  });
});

// ============================================================
//  resolvePackageDependencies
// ============================================================

describe('resolvePackageDependencies', () => {
  it('should return empty array for empty node list', () => {
    expect(resolvePackageDependencies([])).toEqual([]);
  });

  it('should extract package from a known module', () => {
    const node = createTestNode({
      id: 'node_a',
      data: {
        moduleName: 'pandas.read_csv',
        label: 'Read CSV',
        description: '',
        category: 'data-io',
        ports: [],
        parameters: [],
        aiGenerated: false,
        cached: false,
      },
    });
    const result = resolvePackageDependencies([node]);
    expect(result).toContain('pandas');
  });

  it('should map sklearn to scikit-learn', () => {
    const node = createTestNode({
      id: 'node_a',
      data: {
        moduleName: 'sklearn.model_selection.train_test_split',
        label: 'Train Test Split',
        description: '',
        category: 'ml-model',
        ports: [],
        parameters: [],
        aiGenerated: false,
        cached: false,
      },
    });
    const result = resolvePackageDependencies([node]);
    expect(result).toContain('scikit-learn');
    expect(result).not.toContain('sklearn');
  });

  it('should skip stdlib modules like json and pickle', () => {
    const jsonNode = createTestNode({
      id: 'node_a',
      data: {
        moduleName: 'json.dumps',
        label: 'JSON Dumps',
        description: '',
        category: 'utility',
        ports: [],
        parameters: [],
        aiGenerated: false,
        cached: false,
      },
    });
    const pickleNode = createTestNode({
      id: 'node_b',
      data: {
        moduleName: 'pickle.load',
        label: 'Pickle Load',
        description: '',
        category: 'utility',
        ports: [],
        parameters: [],
        aiGenerated: false,
        cached: false,
      },
    });
    const result = resolvePackageDependencies([jsonNode, pickleNode]);
    expect(result).toHaveLength(0);
  });

  it('should deduplicate packages', () => {
    const node1 = createTestNode({
      id: 'node_a',
      data: {
        moduleName: 'pandas.read_csv',
        label: 'Read CSV',
        description: '',
        category: 'data-io',
        ports: [],
        parameters: [],
        aiGenerated: false,
        cached: false,
      },
    });
    const node2 = createTestNode({
      id: 'node_b',
      data: {
        moduleName: 'pandas.merge',
        label: 'Merge',
        description: '',
        category: 'data-transform',
        ports: [],
        parameters: [],
        aiGenerated: false,
        cached: false,
      },
    });
    const result = resolvePackageDependencies([node1, node2]);
    expect(result.filter((p) => p === 'pandas')).toHaveLength(1);
  });

  it('should return packages in sorted order', () => {
    const nodes = [
      createTestNode({
        id: 'n1',
        data: {
          moduleName: 'xgboost.XGBClassifier',
          label: 'XGB',
          description: '',
          category: 'ml-model',
          ports: [],
          parameters: [],
          aiGenerated: false,
          cached: false,
        },
      }),
      createTestNode({
        id: 'n2',
        data: {
          moduleName: 'numpy.array',
          label: 'Np',
          description: '',
          category: 'utility',
          ports: [],
          parameters: [],
          aiGenerated: false,
          cached: false,
        },
      }),
      createTestNode({
        id: 'n3',
        data: {
          moduleName: 'pandas.DataFrame',
          label: 'Pd',
          description: '',
          category: 'data-io',
          ports: [],
          parameters: [],
          aiGenerated: false,
          cached: false,
        },
      }),
    ];
    const result = resolvePackageDependencies(nodes);
    expect(result).toEqual(['numpy', 'pandas', 'xgboost']);
  });

  it('should fall back to top-level module name for unmapped packages', () => {
    const node = createTestNode({
      id: 'node_a',
      data: {
        moduleName: 'custom_lib.utils.helper',
        label: 'Custom Helper',
        description: '',
        category: 'utility',
        ports: [],
        parameters: [],
        aiGenerated: false,
        cached: false,
      },
    });
    const result = resolvePackageDependencies([node]);
    expect(result).toContain('custom_lib');
  });
});
