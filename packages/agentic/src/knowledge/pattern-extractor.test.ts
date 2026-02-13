import { describe, expect, it } from 'vitest';

import type { FlowGraph } from '@flowcode/types';

import { extractPatterns } from './pattern-extractor';

// ============================================================
//  Helpers
// ============================================================

const makeGraph = (overrides: Partial<FlowGraph> = {}): FlowGraph => ({
  id: 'g1',
  version: '1.0',
  name: 'test',
  language: 'python',
  nodes: [],
  edges: [],
  metadata: {
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
    description: '',
    tags: [],
  },
  ...overrides,
});

const makeNode = (
  id: string,
  moduleName: string,
  category: string,
  params: Array<{ id: string; name: string; value: unknown }> = [],
) => ({
  id,
  type: 'block' as const,
  position: { x: 0, y: 0 },
  data: {
    moduleName,
    label: moduleName.split('.').pop() ?? moduleName,
    description: '',
    category: category as 'data-io',
    ports: [],
    parameters: params.map((p) => ({
      ...p,
      type: 'string' as const,
      description: '',
      required: false,
    })),
    aiGenerated: false,
    cached: false,
  },
});

const makeEdge = (id: string, source: string, target: string) => ({
  id,
  source,
  sourceHandle: `${source}_out`,
  target,
  targetHandle: `${target}_in`,
  validated: true,
  validationLevel: 'ok' as const,
});

// ============================================================
//  Tests
// ============================================================

describe('extractPatterns', () => {
  it('returns empty patterns for an empty graph', async () => {
    const patterns = await extractPatterns(makeGraph());
    expect(patterns).toHaveLength(0);
  });

  it('extracts module-preference patterns', async () => {
    const graph = makeGraph({
      nodes: [
        makeNode('n1', 'xgboost.XGBClassifier', 'ml-model'),
        makeNode('n2', 'xgboost.XGBRegressor', 'ml-model'),
      ],
    });

    const patterns = await extractPatterns(graph);
    const prefs = patterns.filter((p) => p.patternType === 'module-preference');
    expect(prefs.length).toBeGreaterThanOrEqual(1);
    // Should extract ml-model category preference
    const mlPref = prefs.find((p) => (p.data as { category: string }).category === 'ml-model');
    expect(mlPref).toBeDefined();
  });

  it('extracts pipeline-structure with topological ordering', async () => {
    const graph = makeGraph({
      nodes: [
        makeNode('n1', 'pandas.read_csv', 'data-io'),
        makeNode('n2', 'sklearn.preprocessing.StandardScaler', 'data-transform'),
        makeNode('n3', 'xgboost.XGBClassifier', 'ml-model'),
      ],
      edges: [makeEdge('e1', 'n1', 'n2'), makeEdge('e2', 'n2', 'n3')],
    });

    const patterns = await extractPatterns(graph);
    const structs = patterns.filter((p) => p.patternType === 'pipeline-structure');
    expect(structs).toHaveLength(1);

    const data = structs[0]!.data as {
      moduleSequence: string[];
      categorySequence: string[];
      nodeCount: number;
    };
    expect(data.nodeCount).toBe(3);
    expect(data.moduleSequence).toEqual([
      'pandas.read_csv',
      'sklearn.preprocessing.StandardScaler',
      'xgboost.XGBClassifier',
    ]);
    expect(data.categorySequence).toEqual(['data-io', 'data-transform', 'ml-model']);
    expect(structs[0]!.confidence).toBe(0.8);
  });

  it('gives lower confidence for small pipelines', async () => {
    const graph = makeGraph({
      nodes: [makeNode('n1', 'pandas.read_csv', 'data-io')],
    });

    const patterns = await extractPatterns(graph);
    const struct = patterns.find((p) => p.patternType === 'pipeline-structure');
    expect(struct?.confidence).toBe(0.5);
  });

  it('extracts parameter-default patterns from set values', async () => {
    const graph = makeGraph({
      nodes: [
        makeNode('n1', 'pandas.read_csv', 'data-io', [
          { id: 'p1', name: 'filepath', value: 'data.csv' },
        ]),
      ],
    });

    const patterns = await extractPatterns(graph);
    const paramDefaults = patterns.filter((p) => p.patternType === 'parameter-default');
    expect(paramDefaults).toHaveLength(1);
    expect((paramDefaults[0]!.data as { paramName: string }).paramName).toBe('filepath');
    expect((paramDefaults[0]!.data as { value: string }).value).toBe('data.csv');
  });

  it('ignores empty/null parameter values', async () => {
    const graph = makeGraph({
      nodes: [
        makeNode('n1', 'pandas.read_csv', 'data-io', [
          { id: 'p1', name: 'filepath', value: '' },
          { id: 'p2', name: 'sep', value: null },
        ]),
      ],
    });

    const patterns = await extractPatterns(graph);
    const paramDefaults = patterns.filter((p) => p.patternType === 'parameter-default');
    expect(paramDefaults).toHaveLength(0);
  });

  it('extracts all three pattern types from a full graph', async () => {
    const graph = makeGraph({
      nodes: [
        makeNode('n1', 'pandas.read_csv', 'data-io', [
          { id: 'p1', name: 'filepath', value: 'train.csv' },
        ]),
        makeNode('n2', 'sklearn.preprocessing.StandardScaler', 'data-transform'),
        makeNode('n3', 'xgboost.XGBClassifier', 'ml-model'),
      ],
      edges: [makeEdge('e1', 'n1', 'n2'), makeEdge('e2', 'n2', 'n3')],
    });

    const patterns = await extractPatterns(graph);
    const types = new Set(patterns.map((p) => p.patternType));
    expect(types.has('module-preference')).toBe(true);
    expect(types.has('pipeline-structure')).toBe(true);
    expect(types.has('parameter-default')).toBe(true);
  });
});
