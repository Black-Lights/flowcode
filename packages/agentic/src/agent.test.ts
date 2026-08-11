import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';

import { MAX_ITERATIONS, runReActLoop, STEP_TIMEOUT_MS } from './agent';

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

const makeCreateBlockTool = (result?: unknown, shouldFail = false): Tool => ({
  name: 'create_block',
  description: 'Creates a block',
  inputSchema: z.object({ moduleName: z.string() }),
  outputSchema: z.object({
    moduleDefinition: z.object({ name: z.string() }),
    confidence: z.number(),
    source: z.string(),
  }),
  execute: shouldFail
    ? vi.fn().mockRejectedValue(new Error('AI failed'))
    : vi.fn().mockResolvedValue(
        result ?? {
          moduleDefinition: { name: 'pandas.read_csv' },
          confidence: 100,
          source: 'static',
        },
      ),
});

// ============================================================
//  Tests
// ============================================================

describe('runReActLoop', () => {
  it('exports MAX_ITERATIONS as 10', () => {
    expect(MAX_ITERATIONS).toBe(10);
  });

  it('exports STEP_TIMEOUT_MS as 30000', () => {
    expect(STEP_TIMEOUT_MS).toBe(30_000);
  });

  it('completes a create_block goal successfully', async () => {
    const tool = makeCreateBlockTool();
    const result = await runReActLoop({
      goal: 'generate block for pandas.read_csv',
      tools: [tool],
      context: makeContext(),
    });

    expect(result.success).toBe(true);
    expect(result.iterations).toBeGreaterThan(0);
    expect(result.toolResults.length).toBeGreaterThan(0);
    expect(result.toolResults[0]?.success).toBe(true);
  });

  it('returns error when no tools match the goal', async () => {
    const result = await runReActLoop({
      goal: 'generate block for pandas.read_csv',
      tools: [],
      context: makeContext(),
    });

    // No steps generated → success with 0 iterations
    expect(result.success).toBe(true);
    expect(result.iterations).toBe(0);
    expect(result.toolResults).toHaveLength(0);
  });

  it('handles tool execution failure gracefully', async () => {
    const tool = makeCreateBlockTool(undefined, true);
    const result = await runReActLoop({
      goal: 'generate block for pandas.read_csv',
      tools: [tool],
      context: makeContext(),
    });

    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });

  it('returns partial results on failure', async () => {
    const tool = makeCreateBlockTool(undefined, true);
    const result = await runReActLoop({
      goal: 'generate block for pandas.read_csv',
      tools: [tool],
      context: makeContext(),
    });

    expect(result.toolResults.length).toBeGreaterThan(0);
    expect(result.iterations).toBeGreaterThan(0);
  });

  it('result includes all required fields', async () => {
    const tool = makeCreateBlockTool();
    const result = await runReActLoop({
      goal: 'generate block for pandas.read_csv',
      tools: [tool],
      context: makeContext(),
    });

    expect(result).toHaveProperty('success');
    expect(result).toHaveProperty('iterations');
    expect(result).toHaveProperty('artifacts');
    expect(result).toHaveProperty('toolResults');
    expect(result).toHaveProperty('finalOutput');
  });

  it('handles unknown goal with empty plan', async () => {
    const tool = makeCreateBlockTool();
    const result = await runReActLoop({
      goal: 'do something completely unknown',
      tools: [tool],
      context: makeContext(),
    });

    expect(result.success).toBe(true);
    expect(result.iterations).toBe(0);
  });
});
