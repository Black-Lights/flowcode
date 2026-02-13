/**
 * Integration test: 5-node ML pipeline end-to-end transpilation.
 *
 * Pipeline:
 *   pandas.read_csv → sklearn.model_selection.train_test_split →
 *   sklearn.preprocessing.StandardScaler → sklearn.ensemble.RandomForestClassifier →
 *   sklearn.metrics.accuracy_score
 */
import { describe, expect, it } from 'vitest';

import type { FlowEdge, FlowGraph, FlowNode } from '@flowcode/types';

import { transpileGraph } from './transpiler';

// ============================================================
//  Test Data: 5-Node ML Pipeline
// ============================================================

const nodes: FlowNode[] = [
  {
    id: 'n1',
    type: 'block',
    position: { x: 0, y: 0 },
    data: {
      moduleName: 'pandas.read_csv',
      label: 'Load CSV',
      description: 'Load dataset from CSV file',
      category: 'data-io',
      ports: [
        {
          id: 'out_0',
          label: 'dataframe',
          direction: 'output',
          dataType: 'dataframe',
          required: true,
          description: 'Loaded DataFrame',
        },
      ],
      parameters: [
        {
          id: 'p1',
          name: 'filepath_or_buffer',
          type: 'string',
          value: 'dataset.csv',
          description: 'Path to CSV file',
          required: true,
        },
      ],
      aiGenerated: false,
      cached: false,
    },
  },
  {
    id: 'n2',
    type: 'block',
    position: { x: 200, y: 0 },
    data: {
      moduleName: 'sklearn.model_selection.train_test_split',
      label: 'Train/Test Split',
      description: 'Split data into train and test sets',
      category: 'data-transform',
      ports: [
        {
          id: 'in_0',
          label: 'data',
          direction: 'input',
          dataType: 'dataframe',
          required: true,
          description: 'Input DataFrame',
        },
        {
          id: 'out_0',
          label: 'splits',
          direction: 'output',
          dataType: 'array',
          required: true,
          description: 'Train/test split arrays',
        },
      ],
      parameters: [
        {
          id: 'p1',
          name: 'test_size',
          type: 'number',
          value: 0.2,
          description: 'Test set proportion',
          required: false,
        },
        {
          id: 'p2',
          name: 'random_state',
          type: 'number',
          value: 42,
          description: 'Random seed',
          required: false,
        },
      ],
      aiGenerated: false,
      cached: false,
    },
  },
  {
    id: 'n3',
    type: 'block',
    position: { x: 400, y: 0 },
    data: {
      moduleName: 'sklearn.preprocessing.StandardScaler',
      label: 'Scale Features',
      description: 'Standardize feature values',
      category: 'data-transform',
      ports: [
        {
          id: 'in_0',
          label: 'data',
          direction: 'input',
          dataType: 'array',
          required: true,
          description: 'Input data',
        },
        {
          id: 'out_0',
          label: 'scaled',
          direction: 'output',
          dataType: 'array',
          required: true,
          description: 'Scaled data',
        },
      ],
      parameters: [],
      aiGenerated: false,
      cached: false,
    },
  },
  {
    id: 'n4',
    type: 'block',
    position: { x: 600, y: 0 },
    data: {
      moduleName: 'sklearn.ensemble.RandomForestClassifier',
      label: 'Random Forest',
      description: 'Train a Random Forest classifier',
      category: 'ml-model',
      ports: [
        {
          id: 'in_0',
          label: 'X_train',
          direction: 'input',
          dataType: 'array',
          required: true,
          description: 'Training features',
        },
        {
          id: 'out_0',
          label: 'model',
          direction: 'output',
          dataType: 'model',
          required: true,
          description: 'Trained model',
        },
      ],
      parameters: [
        {
          id: 'p1',
          name: 'n_estimators',
          type: 'number',
          value: 100,
          description: 'Number of trees',
          required: false,
        },
        {
          id: 'p2',
          name: 'random_state',
          type: 'number',
          value: 42,
          description: 'Random seed',
          required: false,
        },
      ],
      aiGenerated: false,
      cached: false,
    },
  },
  {
    id: 'n5',
    type: 'block',
    position: { x: 800, y: 0 },
    data: {
      moduleName: 'sklearn.metrics.accuracy_score',
      label: 'Evaluate',
      description: 'Calculate accuracy score',
      category: 'ml-evaluate',
      ports: [
        {
          id: 'in_0',
          label: 'predictions',
          direction: 'input',
          dataType: 'array',
          required: true,
          description: 'Model predictions',
        },
        {
          id: 'out_0',
          label: 'score',
          direction: 'output',
          dataType: 'number',
          required: true,
          description: 'Accuracy score',
        },
      ],
      parameters: [],
      aiGenerated: false,
      cached: false,
    },
  },
];

const edges: FlowEdge[] = [
  {
    id: 'n1:out_0->n2:in_0',
    source: 'n1',
    sourceHandle: 'out_0',
    target: 'n2',
    targetHandle: 'in_0',
    validated: true,
    validationLevel: 'ok',
  },
  {
    id: 'n2:out_0->n3:in_0',
    source: 'n2',
    sourceHandle: 'out_0',
    target: 'n3',
    targetHandle: 'in_0',
    validated: true,
    validationLevel: 'ok',
  },
  {
    id: 'n3:out_0->n4:in_0',
    source: 'n3',
    sourceHandle: 'out_0',
    target: 'n4',
    targetHandle: 'in_0',
    validated: true,
    validationLevel: 'ok',
  },
  {
    id: 'n4:out_0->n5:in_0',
    source: 'n4',
    sourceHandle: 'out_0',
    target: 'n5',
    targetHandle: 'in_0',
    validated: true,
    validationLevel: 'ok',
  },
];

const graph: FlowGraph = {
  id: 'ml_pipeline_001',
  version: '1.0',
  name: 'ML Classification Pipeline',
  language: 'python',
  nodes,
  edges,
  metadata: {
    createdAt: '2026-02-01T00:00:00.000Z',
    updatedAt: '2026-02-01T00:00:00.000Z',
    description: 'End-to-end ML classification pipeline',
    tags: ['ml', 'classification'],
  },
};

// ============================================================
//  Integration Tests
// ============================================================

describe('5-node ML pipeline integration', () => {
  it('transpiles without errors', () => {
    const result = transpileGraph(graph);
    expect(result.code).toBeDefined();
    expect(result.code.length).toBeGreaterThan(0);
  });

  it('produces 5 block mappings', () => {
    const result = transpileGraph(graph);
    expect(result.blockMappings).toHaveLength(5);
  });

  it('block mappings have unique node IDs', () => {
    const result = transpileGraph(graph);
    const nodeIds = result.blockMappings.map((m) => m.nodeId);
    expect(new Set(nodeIds).size).toBe(5);
  });

  it('block mappings have ascending line numbers', () => {
    const result = transpileGraph(graph);
    for (let i = 1; i < result.blockMappings.length; i++) {
      const current = result.blockMappings[i];
      const previous = result.blockMappings[i - 1];
      expect(current).toBeDefined();
      expect(previous).toBeDefined();
      expect(current?.startLine).toBeGreaterThan(
        previous?.endLine ?? 0,
      );
    }
  });

  it('contains FlowCode header', () => {
    const result = transpileGraph(graph);
    expect(result.code).toContain('# Generated by FlowCode');
    expect(result.code).toContain('# Pipeline: ML Classification Pipeline');
  });

  it('contains imports for all used packages', () => {
    const result = transpileGraph(graph);
    // pandas has alias → import pandas as pd
    expect(result.code).toContain('import pandas as pd');
    // sklearn modules → from-imports (no alias for parent)
    expect(result.code).toContain('from sklearn.model_selection import train_test_split');
    expect(result.code).toContain('from sklearn.preprocessing import StandardScaler');
    expect(result.code).toContain('from sklearn.ensemble import RandomForestClassifier');
    expect(result.code).toContain('from sklearn.metrics import accuracy_score');
  });

  it('contains all 5 node blocks with comments', () => {
    const result = transpileGraph(graph);
    expect(result.code).toContain('# Load CSV (pandas.read_csv)');
    expect(result.code).toContain('# Train/Test Split (sklearn.model_selection.train_test_split)');
    expect(result.code).toContain('# Scale Features (sklearn.preprocessing.StandardScaler)');
    expect(result.code).toContain('# Random Forest (sklearn.ensemble.RandomForestClassifier)');
    expect(result.code).toContain('# Evaluate (sklearn.metrics.accuracy_score)');
  });

  it('wires node outputs to downstream inputs', () => {
    const result = transpileGraph(graph);
    const mappings = result.blockMappings;
    // n1 var should appear in n2's call
    const n1Var = mappings[0]?.variableName ?? '';
    const n2Var = mappings[1]?.variableName ?? '';
    const n3Var = mappings[2]?.variableName ?? '';
    const n4Var = mappings[3]?.variableName ?? '';

    expect(result.code).toContain(`train_test_split(${n1Var}`);
    expect(result.code).toContain(`StandardScaler(${n2Var}`);
    expect(result.code).toContain(`RandomForestClassifier(${n3Var}`);
    expect(result.code).toContain(`accuracy_score(${n4Var}`);
  });

  it('includes correct pip requirements', () => {
    const result = transpileGraph(graph);
    expect(result.requirements).toContain('pandas');
    expect(result.requirements).toContain('scikit-learn');
    // Should be sorted
    const sorted = [...result.requirements].sort();
    expect(result.requirements).toEqual(sorted);
  });

  it('generates readable variable names with prefixes', () => {
    const result = transpileGraph(graph);
    const mappings = result.blockMappings;
    // n1 (dataframe output) → df_read_csv_1
    expect(mappings[0]?.variableName).toContain('read_csv');
    // n4 (model output) → model_randomforestclassifier_1
    expect(mappings[3]?.variableName).toContain('model_');
    // n5 (number output) → val_accuracy_score_1
    expect(mappings[4]?.variableName).toContain('accuracy_score');
  });

  it('includes parameters as keyword arguments', () => {
    const result = transpileGraph(graph);
    expect(result.code).toContain('filepath_or_buffer="dataset.csv"');
    expect(result.code).toContain('test_size=0.2');
    expect(result.code).toContain('random_state=42');
    expect(result.code).toContain('n_estimators=100');
  });

  it('code ends with newline', () => {
    const result = transpileGraph(graph);
    expect(result.code.endsWith('\n')).toBe(true);
  });
});
