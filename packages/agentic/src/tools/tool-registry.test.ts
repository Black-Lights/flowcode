import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import type { AgentContext, Tool, ToolResult } from '@flowcode/types';

import { executeToolSafe } from './tool-registry';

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

const makeTool = (overrides?: Partial<Tool>): Tool => ({
  name: 'test_tool',
  description: 'A test tool',
  inputSchema: z.object({ value: z.string() }),
  outputSchema: z.object({ result: z.string() }),
  execute: vi.fn().mockResolvedValue({ result: 'ok' }),
  ...overrides,
});

// ============================================================
//  Tests
// ============================================================

describe('executeToolSafe', () => {
  it('returns success result for valid input and output', async () => {
    const tool = makeTool();
    const result: ToolResult = await executeToolSafe(tool, { value: 'hello' }, makeContext());

    expect(result.success).toBe(true);
    expect(result.toolName).toBe('test_tool');
    expect(result.output).toEqual({ result: 'ok' });
    expect(result.error).toBeUndefined();
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('returns failure for invalid input', async () => {
    const tool = makeTool();
    const result = await executeToolSafe(tool, { value: 123 }, makeContext());

    expect(result.success).toBe(false);
    expect(result.error).toContain('Invalid input');
    expect(result.output).toBeNull();
  });

  it('returns failure when input is missing required fields', async () => {
    const tool = makeTool();
    const result = await executeToolSafe(tool, {}, makeContext());

    expect(result.success).toBe(false);
    expect(result.error).toContain('Invalid input');
  });

  it('returns failure when output does not match schema', async () => {
    const tool = makeTool({
      execute: vi.fn().mockResolvedValue({ wrong: 'shape' }),
    });
    const result = await executeToolSafe(tool, { value: 'hello' }, makeContext());

    expect(result.success).toBe(false);
    expect(result.error).toContain('Output schema mismatch');
    expect(result.output).toEqual({ wrong: 'shape' });
  });

  it('catches errors thrown by tool.execute', async () => {
    const tool = makeTool({
      execute: vi.fn().mockRejectedValue(new Error('Tool crashed')),
    });
    const result = await executeToolSafe(tool, { value: 'hello' }, makeContext());

    expect(result.success).toBe(false);
    expect(result.error).toBe('Tool crashed');
    expect(result.output).toBeNull();
  });

  it('catches non-Error thrown values', async () => {
    const tool = makeTool({
      execute: vi.fn().mockRejectedValue('string error'),
    });
    const result = await executeToolSafe(tool, { value: 'hello' }, makeContext());

    expect(result.success).toBe(false);
    expect(result.error).toBe('string error');
  });

  it('tracks execution duration', async () => {
    const tool = makeTool({
      execute: vi.fn().mockImplementation(
        () =>
          new Promise((resolve) => {
            setTimeout(() => {
              resolve({ result: 'delayed' });
            }, 50);
          }),
      ),
    });
    const result = await executeToolSafe(tool, { value: 'hello' }, makeContext());

    expect(result.success).toBe(true);
    expect(result.durationMs).toBeGreaterThanOrEqual(40);
  });

  it('passes validated input to tool.execute', async () => {
    const executeFn = vi.fn().mockResolvedValue({ result: 'ok' });
    const tool = makeTool({ execute: executeFn });

    await executeToolSafe(tool, { value: 'test' }, makeContext());

    expect(executeFn).toHaveBeenCalledWith(
      { value: 'test' },
      expect.objectContaining({ userId: 'u1' }),
    );
  });
});
