import { describe, expect, it } from 'vitest';

import type { FlowGraph } from '@flowcode/types';

import type { KnowledgeEntry } from './knowledge-store';
import { applyPatterns } from './pattern-applier';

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

const makeNode = (id: string, moduleName: string, category: string) => ({
  id,
  type: 'block' as const,
  position: { x: 0, y: 0 },
  data: {
    moduleName,
    label: moduleName,
    description: '',
    category: category as 'data-io',
    ports: [],
    parameters: [],
    aiGenerated: false,
    cached: false,
  },
});

const makeEntry = (id: string, patternType: string, data: unknown): KnowledgeEntry => ({
  id,
  patternType,
  data,
  createdAt: '2024-01-01T00:00:00Z',
});

// ============================================================
//  Tests
// ============================================================

describe('applyPatterns', () => {
  it('returns empty when no patterns match', async () => {
    const graph = makeGraph({ nodes: [makeNode('n1', 'pandas.read_csv', 'data-io')] });
    const patterns = [
      makeEntry('e1', 'module-preference', { category: 'ml-model', moduleName: 'xgboost' }),
    ];

    const applied = await applyPatterns(graph, patterns);
    // data-io category doesn't match ml-model preference
    const modulePrefs = applied.filter((a) => a.patternId === 'e1');
    expect(modulePrefs).toHaveLength(0);
  });

  it('suggests module replacement when preferred module is missing', async () => {
    const graph = makeGraph({
      nodes: [makeNode('n1', 'sklearn.linear_model.LogisticRegression', 'ml-model')],
    });
    const patterns = [
      makeEntry('pref1', 'module-preference', {
        category: 'ml-model',
        moduleName: 'xgboost.XGBClassifier',
        count: 5,
      }),
    ];

    const applied = await applyPatterns(graph, patterns);
    expect(applied).toHaveLength(1);
    expect(applied[0]?.patternId).toBe('pref1');
    expect(applied[0]?.suggestedNodes).toContain('n1');
    expect(applied[0]?.confidence).toBe(0.7);
  });

  it('does NOT suggest module replacement when preferred module is already used', async () => {
    const graph = makeGraph({
      nodes: [makeNode('n1', 'xgboost.XGBClassifier', 'ml-model')],
    });
    const patterns = [
      makeEntry('pref1', 'module-preference', {
        category: 'ml-model',
        moduleName: 'xgboost.XGBClassifier',
        count: 5,
      }),
    ];

    const applied = await applyPatterns(graph, patterns);
    expect(applied).toHaveLength(0);
  });

  it('suggests missing pipeline stages from structure pattern', async () => {
    const graph = makeGraph({
      nodes: [
        makeNode('n1', 'pandas.read_csv', 'data-io'),
        makeNode('n2', 'xgboost.XGBClassifier', 'ml-model'),
      ],
    });
    const patterns = [
      makeEntry('struct1', 'pipeline-structure', {
        moduleSequence: ['read_csv', 'StandardScaler', 'XGBClassifier'],
        categorySequence: ['data-io', 'data-transform', 'ml-model'],
        nodeCount: 3,
      }),
    ];

    const applied = await applyPatterns(graph, patterns);
    const structSuggestion = applied.find((a) => a.patternId === 'struct1');
    expect(structSuggestion).toBeDefined();
    // Suggests data-transform as the missing category
    expect(structSuggestion?.suggestedNodes).toContain('data-transform');
    expect(structSuggestion?.confidence).toBe(0.5);
  });

  it('does NOT suggest structure pattern when all categories present', async () => {
    const graph = makeGraph({
      nodes: [
        makeNode('n1', 'pandas.read_csv', 'data-io'),
        makeNode('n2', 'sklearn.preprocessing.StandardScaler', 'data-transform'),
        makeNode('n3', 'xgboost.XGBClassifier', 'ml-model'),
      ],
    });
    const patterns = [
      makeEntry('struct1', 'pipeline-structure', {
        moduleSequence: ['read_csv', 'StandardScaler', 'XGBClassifier'],
        categorySequence: ['data-io', 'data-transform', 'ml-model'],
        nodeCount: 3,
      }),
    ];

    const applied = await applyPatterns(graph, patterns);
    const structSuggestion = applied.find((a) => a.patternId === 'struct1');
    expect(structSuggestion).toBeUndefined();
  });

  it('suggests parameter defaults for matching modules', async () => {
    const graph = makeGraph({
      nodes: [makeNode('n1', 'pandas.read_csv', 'data-io')],
    });
    const patterns = [
      makeEntry('param1', 'parameter-default', {
        moduleName: 'pandas.read_csv',
        paramName: 'sep',
        value: ';',
      }),
    ];

    const applied = await applyPatterns(graph, patterns);
    expect(applied).toHaveLength(1);
    expect(applied[0]?.patternId).toBe('param1');
    expect(applied[0]?.suggestedNodes).toContain('n1');
    expect(applied[0]?.confidence).toBe(0.6);
  });

  it('ignores parameter defaults for modules not in graph', async () => {
    const graph = makeGraph({
      nodes: [makeNode('n1', 'pandas.read_csv', 'data-io')],
    });
    const patterns = [
      makeEntry('param1', 'parameter-default', {
        moduleName: 'sklearn.svm.SVC',
        paramName: 'kernel',
        value: 'rbf',
      }),
    ];

    const applied = await applyPatterns(graph, patterns);
    expect(applied).toHaveLength(0);
  });

  it('handles multiple patterns of different types', async () => {
    const graph = makeGraph({
      nodes: [
        makeNode('n1', 'pandas.read_csv', 'data-io'),
        makeNode('n2', 'sklearn.linear_model.LogisticRegression', 'ml-model'),
      ],
    });
    const patterns = [
      makeEntry('pref1', 'module-preference', {
        category: 'ml-model',
        moduleName: 'xgboost.XGBClassifier',
        count: 3,
      }),
      makeEntry('param1', 'parameter-default', {
        moduleName: 'pandas.read_csv',
        paramName: 'encoding',
        value: 'utf-8',
      }),
    ];

    const applied = await applyPatterns(graph, patterns);
    expect(applied).toHaveLength(2);
    const ids = applied.map((a) => a.patternId);
    expect(ids).toContain('pref1');
    expect(ids).toContain('param1');
  });

  it('returns empty for empty patterns', async () => {
    const graph = makeGraph({ nodes: [makeNode('n1', 'pandas.read_csv', 'data-io')] });
    const applied = await applyPatterns(graph, []);
    expect(applied).toHaveLength(0);
  });
});
