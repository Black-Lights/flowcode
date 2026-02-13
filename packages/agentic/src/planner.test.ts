import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import type { AgentContext, AIProvider, Tool, WorkspaceFile } from '@flowcode/types';

import { createAIPlan, createPlan, createRuleBasedPlan, matchWorkspaceFiles } from './planner';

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
// ============================================================
//  Workspace File Matching Tests
// ============================================================

const makeFile = (id: string, originalName: string, mimeType = 'text/csv'): WorkspaceFile => ({
  id,
  userId: 'u1',
  filename: `${id}_${originalName}`,
  originalName,
  mimeType,
  sizeBytes: 1024,
  s3Key: `uploads/${id}/${originalName}`,
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
});

describe('matchWorkspaceFiles', () => {
  const files: WorkspaceFile[] = [
    makeFile('f1', 'sales_data.csv'),
    makeFile('f2', 'customer_reviews.json', 'application/json'),
    makeFile('f3', 'model_weights.h5', 'application/octet-stream'),
    makeFile('f4', 'training-set.csv'),
  ];

  it('exact filename match scores 1.0', () => {
    const matches = matchWorkspaceFiles('load sales_data.csv and train', files);
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(matches[0]?.file.id).toBe('f1');
    expect(matches[0]?.score).toBe(1.0);
  });

  it('filename without extension match scores 0.8', () => {
    const matches = matchWorkspaceFiles('load sales_data and analyse it', files);
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(matches[0]?.file.id).toBe('f1');
    expect(matches[0]?.score).toBe(0.8);
  });

  it('normalised name match (underscores → spaces) scores 0.8', () => {
    const matches = matchWorkspaceFiles('load sales data and process', files);
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(matches[0]?.file.id).toBe('f1');
    expect(matches[0]?.score).toBe(0.8);
  });

  it('normalised name match with hyphens (training-set → training set)', () => {
    const matches = matchWorkspaceFiles('use the training set', files);
    expect(matches.length).toBeGreaterThanOrEqual(1);
    const trainingMatch = matches.find((m) => m.file.id === 'f4');
    expect(trainingMatch).toBeDefined();
    expect(trainingMatch?.score).toBeGreaterThanOrEqual(0.8);
  });

  it('returns empty array when no files provided', () => {
    const matches = matchWorkspaceFiles('load something', undefined);
    expect(matches).toHaveLength(0);
  });

  it('returns empty array when no files match', () => {
    const matches = matchWorkspaceFiles('run the quantum simulation', files);
    expect(matches).toHaveLength(0);
  });

  it('matches are sorted by score descending', () => {
    // "customer_reviews" should match token-based, "customer_reviews.json" exact if in goal
    const matches = matchWorkspaceFiles('load customer_reviews.json', files);
    expect(matches.length).toBeGreaterThanOrEqual(1);
    for (let i = 1; i < matches.length; i++) {
      expect(matches[i - 1]!.score).toBeGreaterThanOrEqual(matches[i]!.score);
    }
  });

  it('matches multiple files when goal references several', () => {
    const matches = matchWorkspaceFiles(
      'load sales_data.csv and customer_reviews.json then train',
      files,
    );
    expect(matches.length).toBeGreaterThanOrEqual(2);
    const ids = matches.map((m) => m.file.id);
    expect(ids).toContain('f1');
    expect(ids).toContain('f2');
  });

  it('case-insensitive matching', () => {
    const matches = matchWorkspaceFiles('Load SALES_DATA.CSV for analysis', files);
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(matches[0]?.file.id).toBe('f1');
  });

  it('planner prompt includes workspace files when context has them', async () => {
    const contextWithFiles = {
      ...makeContext(),
      workspaceFiles: files,
    };

    const validAIResponse = {
      goal: 'load my sales data',
      reasoning: 'Found sales_data.csv in workspace',
      steps: [
        {
          toolName: 'create_block',
          input: { moduleName: 'pandas.read_csv', fileId: 'f1' },
          description: 'Create CSV loader for sales_data.csv',
        },
      ],
      estimatedCredits: 1,
      estimatedBlocks: 1,
      estimatedConnections: 0,
    };

    const generatePipelineFn = vi.fn().mockResolvedValue(validAIResponse);
    const provider: AIProvider = {
      id: 'mock',
      name: 'Mock Provider',
      tier: 'cloud',
      costPerToken: 0,
      generateBlock: vi.fn(),
      validateConnection: vi.fn(),
      generatePipeline: generatePipelineFn,
      analyzePipeline: vi.fn(),
      generateCode: vi.fn(),
    };

    await createAIPlan(
      'load my sales data',
      contextWithFiles,
      [makeTool('create_block')],
      provider,
    );

    const callArg = generatePipelineFn.mock.calls[0]?.[0] as { prompt: string } | undefined;
    // Prompt should include the workspace file info
    expect(callArg?.prompt).toContain('sales_data.csv');
    // And the matched file context (since "sales data" matches sales_data.csv)
    expect(callArg?.prompt).toContain('Matched workspace files');
  });
});
