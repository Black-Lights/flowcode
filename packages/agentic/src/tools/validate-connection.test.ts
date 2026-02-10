import { describe, expect, it, vi } from 'vitest';

import type { AgentContext } from '@flowcode/types';

import {
  createValidateConnectionTool,
  validateConnectionInputSchema,
  validateConnectionOutputSchema,
} from './validate-connection';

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

const makeInput = (sourceType: string, targetType: string) => ({
  sourcePortType: sourceType,
  targetPortType: targetType,
  sourceBlock: { displayName: 'Source Block', moduleName: 'source-module' },
  targetBlock: { displayName: 'Target Block', moduleName: 'target-module' },
  sourcePort: { name: 'output', dataType: sourceType },
  targetPort: { name: 'input', dataType: targetType },
});

const makeTypeCompatMatrix = () =>
  new Map([
    ['number→string', { level: 'ok', message: 'Number can be safely converted to string.' }],
    ['array→series', { level: 'ok', message: 'Array is structurally compatible with Series.' }],
    [
      'series→dataframe',
      { level: 'warning', message: 'Series will be wrapped as a single-column DataFrame.' },
    ],
  ]);

const makeMockAiService = (
  result?: Partial<{ level: string; message: string; suggestedFix: string; confidence: number }>,
) => ({
  validateConnection: vi.fn().mockResolvedValue({
    level: 'warning',
    message: 'AI determined partial compatibility.',
    suggestedFix: 'Add a type converter block.',
    confidence: 0.7,
    ...result,
  }),
});

// ============================================================
//  Tests
// ============================================================

describe('createValidateConnectionTool', () => {
  it('should return a tool with correct name and description', () => {
    const tool = createValidateConnectionTool({
      aiService: makeMockAiService(),
      typeCompatMatrix: new Map(),
    });

    expect(tool.name).toBe('validate_connection');
    expect(tool.description).toContain('Validates');
  });

  // ---- Rules Tier: Same Type ----

  it('should return ok from rules tier for same-type connections', async () => {
    const tool = createValidateConnectionTool({
      aiService: makeMockAiService(),
      typeCompatMatrix: makeTypeCompatMatrix(),
    });

    const result = await tool.execute(makeInput('dataframe', 'dataframe'), makeContext());
    const output = result as { level: string; confidence: number; tier: string };

    expect(output.level).toBe('ok');
    expect(output.confidence).toBe(1.0);
    expect(output.tier).toBe('rules');
  });

  // ---- Rules Tier: 'any' on source side ----

  it('should return ok from rules tier when source type is any', async () => {
    const tool = createValidateConnectionTool({
      aiService: makeMockAiService(),
      typeCompatMatrix: makeTypeCompatMatrix(),
    });

    const result = await tool.execute(makeInput('any', 'dataframe'), makeContext());
    const output = result as { level: string; tier: string };

    expect(output.level).toBe('ok');
    expect(output.tier).toBe('rules');
  });

  // ---- Rules Tier: 'any' on target side ----

  it('should return ok from rules tier when target type is any', async () => {
    const tool = createValidateConnectionTool({
      aiService: makeMockAiService(),
      typeCompatMatrix: makeTypeCompatMatrix(),
    });

    const result = await tool.execute(makeInput('string', 'any'), makeContext());
    const output = result as { level: string; tier: string };

    expect(output.level).toBe('ok');
    expect(output.tier).toBe('rules');
  });

  // ---- Rules Tier: Known conversion (number→string) ----

  it('should use type compat matrix for known conversions', async () => {
    const tool = createValidateConnectionTool({
      aiService: makeMockAiService(),
      typeCompatMatrix: makeTypeCompatMatrix(),
    });

    const result = await tool.execute(makeInput('number', 'string'), makeContext());
    const output = result as { level: string; message: string; tier: string };

    expect(output.level).toBe('ok');
    expect(output.message).toContain('safely converted');
    expect(output.tier).toBe('rules');
  });

  // ---- Rules Tier: Known conversion with warning (series→dataframe) ----

  it('should return warning for known conversions that produce warnings', async () => {
    const tool = createValidateConnectionTool({
      aiService: makeMockAiService(),
      typeCompatMatrix: makeTypeCompatMatrix(),
    });

    const result = await tool.execute(makeInput('series', 'dataframe'), makeContext());
    const output = result as { level: string; tier: string };

    expect(output.level).toBe('warning');
    expect(output.tier).toBe('rules');
  });

  // ---- Cloud Tier: Unknown type combination ----

  it('should route to cloud AI for unknown type combinations', async () => {
    const mockAi = makeMockAiService();
    const tool = createValidateConnectionTool({
      aiService: mockAi,
      typeCompatMatrix: makeTypeCompatMatrix(),
    });

    const result = await tool.execute(makeInput('image', 'model'), makeContext());
    const output = result as { tier: string; level: string };

    expect(mockAi.validateConnection).toHaveBeenCalledOnce();
    expect(output.tier).toBe('cloud');
  });

  // ---- Cloud Tier: Result forwarded correctly ----

  it('should forward cloud AI result with tier field', async () => {
    const mockAi = makeMockAiService({
      level: 'error',
      message: 'Incompatible types.',
      suggestedFix: 'Use a converter.',
      confidence: 0.3,
    });

    const tool = createValidateConnectionTool({
      aiService: mockAi,
      typeCompatMatrix: makeTypeCompatMatrix(),
    });

    const result = await tool.execute(makeInput('boolean', 'dataframe'), makeContext());
    const output = result as {
      level: string;
      message: string;
      tier: string;
      suggestedFix: string | null;
    };

    expect(output.level).toBe('error');
    expect(output.message).toBe('Incompatible types.');
    expect(output.suggestedFix).toBe('Use a converter.');
    expect(output.tier).toBe('cloud');
  });

  // ---- Cloud Tier: AI service called with correct params ----

  it('should pass block and port info to AI service', async () => {
    const mockAi = makeMockAiService();
    const tool = createValidateConnectionTool({
      aiService: mockAi,
      typeCompatMatrix: new Map(),
    });

    const input = makeInput('dict', 'file');
    await tool.execute(input, makeContext());

    expect(mockAi.validateConnection).toHaveBeenCalledWith({
      sourceBlock: { displayName: 'Source Block', moduleName: 'source-module' },
      sourcePort: { name: 'output', dataType: 'dict' },
      targetBlock: { displayName: 'Target Block', moduleName: 'target-module' },
      targetPort: { name: 'input', dataType: 'file' },
    });
  });

  // ---- Schema validation ----

  it('should validate input against schema', () => {
    const valid = validateConnectionInputSchema.safeParse(makeInput('string', 'number'));
    expect(valid.success).toBe(true);
  });

  it('should reject invalid input missing required fields', () => {
    const invalid = validateConnectionInputSchema.safeParse({ sourcePortType: 'string' });
    expect(invalid.success).toBe(false);
  });

  it('should validate output against schema', () => {
    const output = {
      level: 'ok' as const,
      message: 'Compatible.',
      suggestedFix: null,
      confidence: 1.0,
      tier: 'rules' as const,
    };
    expect(validateConnectionOutputSchema.safeParse(output).success).toBe(true);
  });

  // ---- Both sides 'any' ----

  it('should return ok from rules when both sides are any', async () => {
    const tool = createValidateConnectionTool({
      aiService: makeMockAiService(),
      typeCompatMatrix: new Map(),
    });

    const result = await tool.execute(makeInput('any', 'any'), makeContext());
    const output = result as { level: string; tier: string };

    expect(output.level).toBe('ok');
    expect(output.tier).toBe('rules');
  });

  // ---- Null suggestedFix when AI omits it ----

  it('should return null suggestedFix when AI does not provide one', async () => {
    const mockAi = makeMockAiService({ suggestedFix: undefined as unknown as string });
    const tool = createValidateConnectionTool({
      aiService: mockAi,
      typeCompatMatrix: new Map(),
    });

    // Use a type combo that falls to cloud
    const result = await tool.execute(makeInput('image', 'string'), makeContext());
    const output = result as { suggestedFix: string | null };

    expect(output.suggestedFix).toBeNull();
  });
});
