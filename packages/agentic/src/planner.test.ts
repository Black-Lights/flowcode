import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';

import { createPlan } from './planner';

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

const makeTool = (name: string): Tool => ({
  name,
  description: `Tool: ${name}`,
  inputSchema: z.object({}),
  outputSchema: z.object({}),
  execute: () => Promise.resolve({}),
});

// ============================================================
//  Tests
// ============================================================

describe('createPlan', () => {
  it('creates a plan with the given goal', async () => {
    const plan = await createPlan('generate block for pandas.read_csv', makeContext(), [
      makeTool('create_block'),
    ]);

    expect(plan.goal).toBe('generate block for pandas.read_csv');
    expect(typeof plan.id).toBe('string');
    expect(plan.id.length).toBe(10);
  });

  it('produces steps for "generate block" goals', async () => {
    const plan = await createPlan('generate block for pandas.read_csv', makeContext(), [
      makeTool('create_block'),
    ]);

    expect(plan.steps.length).toBeGreaterThan(0);
    expect(plan.steps[0]?.toolName).toBe('create_block');
  });

  it('extracts module name from the goal', async () => {
    const plan = await createPlan('generate block for numpy.array', makeContext(), [
      makeTool('create_block'),
    ]);

    const step = plan.steps[0];
    expect(step?.input).toHaveProperty('moduleName');
    expect((step?.input as Record<string, unknown>).moduleName).toBe('numpy.array');
  });

  it('produces steps for "validate connection" goals', async () => {
    const plan = await createPlan('validate connection between A and B', makeContext(), [
      makeTool('validate_connection'),
    ]);

    expect(plan.steps.length).toBeGreaterThan(0);
    expect(plan.steps[0]?.toolName).toBe('validate_connection');
  });

  it('produces steps for "fix" goals', async () => {
    const plan = await createPlan('fix the broken pipeline stage', makeContext(), [
      makeTool('suggest_fix'),
    ]);

    expect(plan.steps.length).toBeGreaterThan(0);
    expect(plan.steps[0]?.toolName).toBe('suggest_fix');
  });

  it('returns an empty plan for unrecognised goals', async () => {
    const plan = await createPlan('play chess with the user', makeContext(), [
      makeTool('create_block'),
    ]);

    expect(plan.steps).toHaveLength(0);
    expect(plan.reasoning).toBeTruthy();
  });

  it('plan has required shape', async () => {
    const plan = await createPlan('generate block for pandas.read_csv', makeContext(), [
      makeTool('create_block'),
    ]);

    expect(plan).toHaveProperty('id');
    expect(plan).toHaveProperty('goal');
    expect(plan).toHaveProperty('steps');
    expect(plan).toHaveProperty('reasoning');
    expect(plan).toHaveProperty('createdAt');
  });

  it('step has required fields', async () => {
    const plan = await createPlan('generate block for pandas.read_csv', makeContext(), [
      makeTool('create_block'),
    ]);

    const step = plan.steps[0];
    expect(step).toHaveProperty('id');
    expect(step).toHaveProperty('toolName');
    expect(step).toHaveProperty('input');
    expect(step).toHaveProperty('description');
    expect(step).toHaveProperty('order');
  });
});
