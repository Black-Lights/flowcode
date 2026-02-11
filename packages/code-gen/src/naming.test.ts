import { describe, it, expect } from 'vitest';

import type { FlowNode } from '@flowcode/types';

import {
  extractBaseName,
  escapeKeyword,
  generateVariableName,
  inferPrefix,
  sanitizeName,
} from './naming';

// ============================================================
//  Test Helpers
// ============================================================

/** Creates a minimal FlowNode for naming tests. */
const makeNode = (moduleName: string, outputDataType = 'dataframe'): FlowNode => ({
  id: 'test_001',
  type: 'block',
  position: { x: 0, y: 0 },
  data: {
    moduleName,
    label: 'Test',
    description: '',
    category: 'utility',
    ports: [
      {
        id: 'out_0',
        label: 'output',
        direction: 'output',
        dataType: outputDataType as FlowNode['data']['ports'][number]['dataType'],
        required: true,
        description: '',
      },
    ],
    parameters: [],
    aiGenerated: false,
    cached: false,
  },
});

/** Creates a node with no output ports (sink node). */
const makeSinkNode = (moduleName: string): FlowNode => ({
  id: 'test_sink',
  type: 'block',
  position: { x: 0, y: 0 },
  data: {
    moduleName,
    label: 'Sink',
    description: '',
    category: 'visualization',
    ports: [
      {
        id: 'in_0',
        label: 'input',
        direction: 'input',
        dataType: 'dataframe',
        required: true,
        description: '',
      },
    ],
    parameters: [],
    aiGenerated: false,
    cached: false,
  },
});

// ============================================================
//  extractBaseName
// ============================================================

describe('extractBaseName', () => {
  it('extracts last segment from dotted module', () => {
    expect(extractBaseName('pandas.read_csv')).toBe('read_csv');
  });

  it('handles deeply nested modules', () => {
    expect(extractBaseName('sklearn.model_selection.train_test_split')).toBe('train_test_split');
  });

  it('returns single-segment names as-is', () => {
    expect(extractBaseName('numpy')).toBe('numpy');
  });

  it('handles two-segment modules', () => {
    expect(extractBaseName('sklearn.RandomForestClassifier')).toBe('RandomForestClassifier');
  });

  it('handles empty string gracefully', () => {
    expect(extractBaseName('')).toBe('');
  });
});

// ============================================================
//  sanitizeName
// ============================================================

describe('sanitizeName', () => {
  it('lowercases and cleans special characters', () => {
    expect(sanitizeName('RandomForest-Classifier!')).toBe('randomforest_classifier');
  });

  it('collapses multiple underscores', () => {
    expect(sanitizeName('a___b')).toBe('a_b');
  });

  it('prefixes digit-leading names', () => {
    expect(sanitizeName('3dplot')).toBe('_3dplot');
  });

  it('returns "var" for empty input', () => {
    expect(sanitizeName('')).toBe('var');
  });

  it('strips leading and trailing underscores', () => {
    expect(sanitizeName('__hello__')).toBe('hello');
  });

  it('handles all-special-character input', () => {
    expect(sanitizeName('!!!')).toBe('var');
  });

  it('preserves valid snake_case names', () => {
    expect(sanitizeName('read_csv')).toBe('read_csv');
  });

  it('handles mixed casing with numbers', () => {
    expect(sanitizeName('Layer2D_norm')).toBe('layer2d_norm');
  });
});

// ============================================================
//  inferPrefix
// ============================================================

describe('inferPrefix', () => {
  it('returns df_ for dataframe output', () => {
    expect(inferPrefix(makeNode('pandas.read_csv', 'dataframe'))).toBe('df_');
  });

  it('returns model_ for model output', () => {
    expect(inferPrefix(makeNode('sklearn.RandomForest', 'model'))).toBe('model_');
  });

  it('returns empty for "any" type', () => {
    expect(inferPrefix(makeNode('util.identity', 'any'))).toBe('');
  });

  it('returns arr_ for array output', () => {
    expect(inferPrefix(makeNode('numpy.array', 'array'))).toBe('arr_');
  });

  it('returns sr_ for series output', () => {
    expect(inferPrefix(makeNode('pandas.Series', 'series'))).toBe('sr_');
  });

  it('returns img_ for image output', () => {
    expect(inferPrefix(makeNode('cv2.imread', 'image'))).toBe('img_');
  });

  it('returns empty string for nodes with no output port', () => {
    expect(inferPrefix(makeSinkNode('matplotlib.pyplot.show'))).toBe('');
  });

  it('returns flag_ for boolean output', () => {
    expect(inferPrefix(makeNode('utils.check', 'boolean'))).toBe('flag_');
  });
});

// ============================================================
//  generateVariableName
// ============================================================

describe('generateVariableName', () => {
  it('generates df_read_csv_1 for pandas.read_csv', () => {
    expect(generateVariableName(makeNode('pandas.read_csv'), 1)).toBe('df_read_csv_1');
  });

  it('generates model_randomforestclassifier_2 for sklearn model node', () => {
    expect(
      generateVariableName(makeNode('sklearn.ensemble.RandomForestClassifier', 'model'), 2),
    ).toBe('model_randomforestclassifier_2');
  });

  it('generates arr_array_1 for numpy.array', () => {
    expect(generateVariableName(makeNode('numpy.array', 'array'), 1)).toBe('arr_array_1');
  });

  it('handles sink nodes with no output port', () => {
    const result = generateVariableName(makeSinkNode('matplotlib.pyplot.show'), 1);
    expect(result).toBe('show_1');
  });

  it('handles deeply nested module names', () => {
    const result = generateVariableName(
      makeNode('sklearn.model_selection.train_test_split', 'array'),
      1,
    );
    expect(result).toBe('arr_train_test_split_1');
  });

  it('generates unique names with different indices', () => {
    const name1 = generateVariableName(makeNode('pandas.read_csv'), 1);
    const name2 = generateVariableName(makeNode('pandas.read_csv'), 2);
    expect(name1).not.toBe(name2);
    expect(name1).toBe('df_read_csv_1');
    expect(name2).toBe('df_read_csv_2');
  });
});

// ============================================================
//  escapeKeyword
// ============================================================

describe('escapeKeyword', () => {
  it('appends underscore to Python keywords', () => {
    expect(escapeKeyword('class')).toBe('class_');
    expect(escapeKeyword('import')).toBe('import_');
    expect(escapeKeyword('return')).toBe('return_');
  });

  it('does not modify non-keywords', () => {
    expect(escapeKeyword('data')).toBe('data');
    expect(escapeKeyword('result')).toBe('result');
  });

  it('handles case-sensitive keywords correctly', () => {
    // Python keywords are case-sensitive: 'True' is keyword, 'true' is not
    expect(escapeKeyword('True')).toBe('True_');
    expect(escapeKeyword('true')).toBe('true');
  });

  it('handles None and False', () => {
    expect(escapeKeyword('None')).toBe('None_');
    expect(escapeKeyword('False')).toBe('False_');
  });
});
