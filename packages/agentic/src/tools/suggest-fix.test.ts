import { describe, expect, it, vi } from 'vitest';

import type { AgentContext } from '@flowcode/types';

import { createSuggestFixTool, suggestFixInputSchema, suggestFixOutputSchema } from './suggest-fix';

// ============================================================
//  Helpers
// ============================================================

const makeContext = (): AgentContext => ({
  graph: {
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
  },
  artifacts: [],
  userId: 'u1',
  sessionId: 's1',
});

const makeInput = (
  overrides?: Partial<{
    sourceBlock: string;
    sourcePort: string;
    sourcePortType: string;
    targetBlock: string;
    targetPort: string;
    targetPortType: string;
    validationMessage: string;
  }>,
) => ({
  sourceBlock: 'Read CSV',
  sourcePort: 'output',
  sourcePortType: 'dataframe',
  targetBlock: 'Train Model',
  targetPort: 'features',
  targetPortType: 'array',
  validationMessage: 'Type mismatch: dataframe is not compatible with array.',
  ...overrides,
});

const makeMockAiService = (
  result?: Partial<{
    fixType: string;
    suggestion: string;
    intermediateModule: string;
    autoFixAvailable: boolean;
  }>,
) => ({
  suggestFix: vi.fn().mockResolvedValue({
    fixType: 'add-intermediate-block',
    suggestion: 'Add a DataFrame to Array converter block between these nodes.',
    intermediateModule: 'pandas.DataFrame.to_numpy',
    autoFixAvailable: true,
    ...result,
  }),
});

// ============================================================
//  Tests
// ============================================================

describe('createSuggestFixTool', () => {
  it('should return a tool with correct name', () => {
    const tool = createSuggestFixTool({ aiService: makeMockAiService() });
    expect(tool.name).toBe('suggest_fix');
  });

  it('should return add-intermediate-block fix type with intermediateModule', async () => {
    const tool = createSuggestFixTool({ aiService: makeMockAiService() });

    const result = await tool.execute(makeInput(), makeContext());
    const output = result as {
      fixType: string;
      intermediateModule: string | null;
      autoFixAvailable: boolean;
    };

    expect(output.fixType).toBe('add-intermediate-block');
    expect(output.intermediateModule).toBe('pandas.DataFrame.to_numpy');
    expect(output.autoFixAvailable).toBe(true);
  });

  it('should return change-parameter fix type', async () => {
    const mockAi = makeMockAiService({
      fixType: 'change-parameter',
      suggestion: 'Change the output format parameter to array.',
      intermediateModule: undefined,
      autoFixAvailable: false,
    });
    const tool = createSuggestFixTool({ aiService: mockAi });

    const result = await tool.execute(makeInput(), makeContext());
    const output = result as { fixType: string; intermediateModule: string | null };

    expect(output.fixType).toBe('change-parameter');
    expect(output.intermediateModule).toBeNull();
  });

  it('should return use-different-port fix type', async () => {
    const mockAi = makeMockAiService({
      fixType: 'use-different-port',
      suggestion: 'Use the "raw_data" output port instead.',
      intermediateModule: undefined,
      autoFixAvailable: true,
    });
    const tool = createSuggestFixTool({ aiService: mockAi });

    const result = await tool.execute(makeInput(), makeContext());
    const output = result as { fixType: string; suggestion: string };

    expect(output.fixType).toBe('use-different-port');
    expect(output.suggestion).toContain('raw_data');
  });

  it('should pass all input fields to AI service', async () => {
    const mockAi = makeMockAiService();
    const tool = createSuggestFixTool({ aiService: mockAi });
    const input = makeInput();

    await tool.execute(input, makeContext());

    expect(mockAi.suggestFix).toHaveBeenCalledWith({
      sourceBlock: 'Read CSV',
      sourcePort: 'output',
      sourcePortType: 'dataframe',
      targetBlock: 'Train Model',
      targetPort: 'features',
      targetPortType: 'array',
      validationMessage: 'Type mismatch: dataframe is not compatible with array.',
    });
  });

  it('should validate input against schema', () => {
    const valid = suggestFixInputSchema.safeParse(makeInput());
    expect(valid.success).toBe(true);
  });

  it('should reject invalid input', () => {
    const invalid = suggestFixInputSchema.safeParse({ sourceBlock: 'only one field' });
    expect(invalid.success).toBe(false);
  });

  it('should validate output against schema', () => {
    const output = {
      fixType: 'add-intermediate-block' as const,
      suggestion: 'Add converter.',
      intermediateModule: 'some-module',
      autoFixAvailable: true,
    };
    expect(suggestFixOutputSchema.safeParse(output).success).toBe(true);
  });
});
