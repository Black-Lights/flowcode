import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import type { AgentContext, AIProvider, Tool } from '@flowcode/types';

import { createAIPlan, createPlan, createRuleBasedPlan } from './planner';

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

  it('plan includes cost estimate fields', async () => {
    const plan = await createPlan('generate block for pandas.read_csv', makeContext(), [
      makeTool('create_block'),
    ]);

    expect(plan).toHaveProperty('estimatedCredits');
    expect(plan).toHaveProperty('estimatedBlocks');
    expect(plan).toHaveProperty('estimatedConnections');
    expect(typeof plan.estimatedCredits).toBe('number');
    expect(typeof plan.estimatedBlocks).toBe('number');
    expect(typeof plan.estimatedConnections).toBe('number');
  });
});

// ============================================================
//  createRuleBasedPlan Tests
// ============================================================

describe('createRuleBasedPlan', () => {
  it('returns a synchronous plan object', () => {
    const plan = createRuleBasedPlan('generate block for pandas.read_csv', makeContext(), [
      makeTool('create_block'),
    ]);
    expect(plan.steps).toHaveLength(1);
    expect(plan.steps[0]?.toolName).toBe('create_block');
  });

  it('counts estimated blocks from create_block steps', () => {
    const plan = createRuleBasedPlan('generate block for pandas.read_csv', makeContext(), [
      makeTool('create_block'),
    ]);
    expect(plan.estimatedBlocks).toBe(1);
    expect(plan.estimatedCredits).toBe(0);
  });

  it('returns zero estimates for unrecognised goals', () => {
    const plan = createRuleBasedPlan('do something random', makeContext(), [
      makeTool('create_block'),
    ]);
    expect(plan.steps).toHaveLength(0);
    expect(plan.estimatedBlocks).toBe(0);
    expect(plan.estimatedConnections).toBe(0);
  });
});

// ============================================================
//  AI Planner Tests
// ============================================================

interface MockAIProviderResult {
  provider: AIProvider;
  generatePipelineFn: ReturnType<typeof vi.fn>;
}

const makeMockAIProvider = (response: unknown): MockAIProviderResult => {
  const generatePipelineFn = vi.fn().mockResolvedValue(response);
  return {
    provider: {
      id: 'mock',
      name: 'Mock Provider',
      tier: 'cloud',
      costPerToken: 0,
      generateBlock: vi.fn(),
      validateConnection: vi.fn(),
      generatePipeline: generatePipelineFn,
      analyzePipeline: vi.fn(),
      generateCode: vi.fn(),
    },
    generatePipelineFn,
  };
};

describe('createAIPlan', () => {
  const validAIResponse = {
    goal: 'Load CSV and train model',
    reasoning: 'Need to load data first, then train',
    steps: [
      {
        toolName: 'create_block',
        input: { moduleName: 'pandas.read_csv' },
        description: 'Create CSV loader block',
      },
      {
        toolName: 'create_block',
        input: { moduleName: 'sklearn.ensemble.RandomForestClassifier' },
        description: 'Create model block',
      },
      {
        toolName: 'connect_ports',
        input: { sourceNodeId: 'n1', targetNodeId: 'n2' },
        description: 'Wire data to model',
      },
    ],
    estimatedCredits: 3,
    estimatedBlocks: 2,
    estimatedConnections: 1,
  };

  it('produces a valid AgentPlan from AI response', async () => {
    const { provider } = makeMockAIProvider(validAIResponse);
    const plan = await createAIPlan(
      'Load CSV and train model',
      makeContext(),
      [makeTool('create_block'), makeTool('connect_ports')],
      provider,
    );

    expect(plan.goal).toBe('Load CSV and train model');
    expect(plan.steps).toHaveLength(3);
    expect(plan.estimatedCredits).toBe(3);
    expect(plan.estimatedBlocks).toBe(2);
    expect(plan.estimatedConnections).toBe(1);
    expect(plan.reasoning).toBe('Need to load data first, then train');
  });

  it('preserves step order from AI response', async () => {
    const { provider } = makeMockAIProvider(validAIResponse);
    const plan = await createAIPlan(
      'Load CSV and train model',
      makeContext(),
      [makeTool('create_block')],
      provider,
    );

    expect(plan.steps[0]?.order).toBe(0);
    expect(plan.steps[1]?.order).toBe(1);
    expect(plan.steps[2]?.order).toBe(2);
  });

  it('assigns unique IDs to each step', async () => {
    const { provider } = makeMockAIProvider(validAIResponse);
    const plan = await createAIPlan(
      'Load CSV and train model',
      makeContext(),
      [makeTool('create_block')],
      provider,
    );

    const ids = plan.steps.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('calls generatePipeline with prompt containing tool list', async () => {
    const { provider, generatePipelineFn } = makeMockAIProvider(validAIResponse);
    await createAIPlan(
      'Load CSV and train model',
      makeContext(),
      [makeTool('create_block'), makeTool('connect_ports')],
      provider,
    );

    expect(generatePipelineFn).toHaveBeenCalledTimes(1);
    const callArg = generatePipelineFn.mock.calls[0]?.[0] as { prompt: string } | undefined;
    expect(callArg?.prompt).toContain('create_block');
    expect(callArg?.prompt).toContain('connect_ports');
  });

  it('rejects when AI returns invalid response', async () => {
    const { provider } = makeMockAIProvider({ garbage: true });
    await expect(
      createAIPlan('bad plan', makeContext(), [makeTool('create_block')], provider),
    ).rejects.toThrow();
  });

  it('rejects when AI returns empty steps', async () => {
    const { provider } = makeMockAIProvider({ ...validAIResponse, steps: [] });
    await expect(
      createAIPlan('empty plan', makeContext(), [makeTool('create_block')], provider),
    ).rejects.toThrow();
  });
});

// ============================================================
//  Hybrid createPlan Tests (rules + AI fallback)
// ============================================================

describe('createPlan (hybrid)', () => {
  it('uses rule-based plan when rules match (even with AI provider)', async () => {
    const { provider, generatePipelineFn } = makeMockAIProvider({});
    const plan = await createPlan(
      'generate block for pandas.read_csv',
      makeContext(),
      [makeTool('create_block')],
      provider,
    );

    // Should use rules, not call AI
    expect(plan.steps).toHaveLength(1);
    expect(plan.steps[0]?.toolName).toBe('create_block');
    expect(generatePipelineFn).not.toHaveBeenCalled();
  });

  it('falls back to AI when no rule matches', async () => {
    const aiResponse = {
      goal: 'Build a REST API',
      reasoning: 'Complex multi-step pipeline',
      steps: [
        { toolName: 'search_modules', input: { query: 'flask' }, description: 'Find Flask module' },
      ],
      estimatedCredits: 3,
      estimatedBlocks: 1,
      estimatedConnections: 0,
    };
    const { provider, generatePipelineFn } = makeMockAIProvider(aiResponse);
    const plan = await createPlan(
      'Build a REST API with Flask',
      makeContext(),
      [makeTool('search_modules'), makeTool('create_block')],
      provider,
    );

    expect(plan.steps).toHaveLength(1);
    expect(plan.steps[0]?.toolName).toBe('search_modules');
    expect(generatePipelineFn).toHaveBeenCalledTimes(1);
  });

  it('returns empty plan when no rules match and no AI provider', async () => {
    const plan = await createPlan('Build a REST API with Flask', makeContext(), [
      makeTool('create_block'),
    ]);

    expect(plan.steps).toHaveLength(0);
    expect(plan.reasoning).toContain('No applicable tools');
  });
});
