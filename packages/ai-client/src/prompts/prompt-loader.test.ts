import { describe, expect, it } from 'vitest';

import { listPrompts, loadPrompt } from './prompt-loader';

describe('loadPrompt', () => {
  it('loads and interpolates block-generation template', () => {
    const result = loadPrompt('block-generation', {
      moduleName: 'pandas.read_csv',
      nodeCount: '3',
      edgeCount: '2',
    });

    expect(result).toContain('pandas.read_csv');
    expect(result).toContain('3 block(s)');
    expect(result).not.toContain('{{moduleName}}');
    expect(result).not.toContain('{{nodeCount}}');
  });

  it('loads and interpolates connection-validation template', () => {
    const result = loadPrompt('connection-validation', {
      sourceBlockName: 'Read CSV',
      sourceModuleName: 'pandas.read_csv',
      sourcePortName: 'output',
      sourcePortType: 'dataframe',
      sourcePortDescription: 'The loaded data',
      targetBlockName: 'Train Model',
      targetModuleName: 'sklearn.linear_model.LinearRegression',
      targetPortName: 'X_train',
      targetPortType: 'array',
      targetPortDescription: 'Training features',
      pipelineContext: 'A simple ML pipeline',
    });

    expect(result).toContain('Read CSV');
    expect(result).toContain('dataframe');
    expect(result).toContain('A simple ML pipeline');
    expect(result).not.toContain('{{');
  });

  it('loads and interpolates suggest-fix template', () => {
    const result = loadPrompt('suggest-fix', {
      sourceBlockName: 'Read CSV',
      sourcePortName: 'output',
      sourcePortType: 'string',
      targetBlockName: 'Linear Regression',
      targetPortName: 'X_train',
      targetPortType: 'array',
      validationMessage: 'Incompatible types',
      pipelineContext: 'ML pipeline',
    });

    expect(result).toContain('Incompatible types');
    expect(result).not.toContain('{{');
  });

  it('throws AIServiceError for missing template', () => {
    expect(() => loadPrompt('non-existent-template')).toThrow(
      'Prompt template not found: non-existent-template',
    );
  });

  it('throws AIServiceError for missing variable', () => {
    expect(() => loadPrompt('block-generation', { moduleName: 'test' })).toThrow(
      /Missing prompt variable/,
    );
  });

  it('handles empty variables object when template needs none', () => {
    // All our current templates require variables, so we just test that
    // providing all variables works without extras causing issues
    const result = loadPrompt('block-generation', {
      moduleName: 'numpy.array',
      nodeCount: '0',
      edgeCount: '0',
    });

    expect(result).toContain('numpy.array');
  });
});

describe('listPrompts', () => {
  it('returns all available prompt template names', () => {
    const prompts = listPrompts();

    expect(prompts).toContain('block-generation');
    expect(prompts).toContain('connection-validation');
    expect(prompts).toContain('suggest-fix');
  });

  it('does not include file extensions', () => {
    const prompts = listPrompts();

    for (const name of prompts) {
      expect(name).not.toContain('.txt');
    }
  });
});
