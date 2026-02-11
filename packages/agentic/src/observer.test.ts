import { describe, expect, it } from 'vitest';

import type { AgentContext, ToolResult } from '@flowcode/types';

import type { Observation } from './observer';
import { observe } from './observer';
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

const makeStep = (): PlanStep => ({
  id: 'step_1',
  toolName: 'create_block',
  input: { moduleName: 'pandas.read_csv' },
  description: 'Create a block',
  order: 0,
});

const makeResult = (overrides?: Partial<ToolResult>): ToolResult => ({
  toolName: 'create_block',
  success: true,
  output: { name: 'pandas.read_csv' },
  durationMs: 42,
  ...overrides,
});

// ============================================================
//  Tests
// ============================================================

describe('observe', () => {
  it('reports success for a successful result', async () => {
    const obs: Observation = await observe(makeResult(), makeStep(), makeContext());

    expect(obs.success).toBe(true);
    expect(obs.shouldRetry).toBe(false);
  });

  it('sets shouldRetry for timeout errors', async () => {
    const obs = await observe(
      makeResult({ success: false, error: 'STEP_TIMEOUT: took too long' }),
      makeStep(),
      makeContext(),
    );

    expect(obs.success).toBe(false);
    expect(obs.shouldRetry).toBe(true);
  });

  it('sets shouldRetry for rate limit errors', async () => {
    const obs = await observe(
      makeResult({ success: false, error: 'AI_RATE_LIMITED' }),
      makeStep(),
      makeContext(),
    );

    expect(obs.success).toBe(false);
    expect(obs.shouldRetry).toBe(true);
  });

  it('does not retry permanent errors', async () => {
    const obs = await observe(
      makeResult({ success: false, error: 'VALIDATION_FAILED: bad schema' }),
      makeStep(),
      makeContext(),
    );

    expect(obs.success).toBe(false);
    expect(obs.shouldRetry).toBe(false);
  });

  it('observation always has a reason', async () => {
    const obs = await observe(makeResult(), makeStep(), makeContext());
    expect(obs.reason).toBeTruthy();
  });

  it('treats unknown non-transient error as permanent', async () => {
    const obs = await observe(
      makeResult({ success: false, error: 'something unexpected' }),
      makeStep(),
      makeContext(),
    );

    expect(obs.shouldRetry).toBe(false);
  });
});
