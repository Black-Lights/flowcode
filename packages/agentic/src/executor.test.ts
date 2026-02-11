import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import type { AgentContext, Tool, ToolResult } from '@flowcode/types';

import { executeStep } from './executor';
import type { PlanStep } from './planner';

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

const makeStep = (toolName = 'create_block'): PlanStep => ({
  id: 'step_1',
  toolName,
  input: { moduleName: 'pandas.read_csv' },
  description: 'Create a block',
  order: 0,
});

const makeTool = (name: string, result?: unknown, shouldFail = false): Tool => ({
  name,
  description: `Tool: ${name}`,
  inputSchema: z.object({ moduleName: z.string() }),
  outputSchema: z.object({ name: z.string() }),
  execute: shouldFail
    ? vi.fn().mockRejectedValue(new Error('execute error'))
    : vi.fn().mockResolvedValue(result ?? { name: 'pandas.read_csv' }),
});

// ============================================================
//  Tests
// ============================================================

describe('executeStep', () => {
  it('returns a successful ToolResult for valid execution', async () => {
    const tool = makeTool('create_block');
    const result: ToolResult = await executeStep(makeStep(), [tool], makeContext());

    expect(result.success).toBe(true);
    expect(result.toolName).toBe('create_block');
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('returns failure when tool is not found', async () => {
    const result = await executeStep(makeStep('nonexistent_tool'), [], makeContext());

    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
    expect(result.toolName).toBe('nonexistent_tool');
  });

  it('returns failure when tool execution throws', async () => {
    const tool = makeTool('create_block', undefined, true);
    const result = await executeStep(makeStep(), [tool], makeContext());

    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });

  it('passes step input to the tool', async () => {
    const executeMock = vi.fn().mockResolvedValue({ name: 'pandas.read_csv' });
    const tool: Tool = {
      name: 'create_block',
      description: 'Tool: create_block',
      inputSchema: z.object({ moduleName: z.string() }),
      outputSchema: z.object({ name: z.string() }),
      execute: executeMock,
    };
    await executeStep(makeStep(), [tool], makeContext());

    expect(executeMock).toHaveBeenCalledWith(
      { moduleName: 'pandas.read_csv' },
      expect.objectContaining({ userId: 'u1' }),
    );
  });
});
