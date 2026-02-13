import { describe, expect, it, vi } from 'vitest';

import type { AgentContext, AIProvider, ToolResult } from '@flowcode/types';

import type { Observation } from './observer';
import { observe, observeAI, observeRuleBased } from './observer';
import type { AgentPlan, PlanStep } from './planner';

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

  it('observation includes confidence and suggestedAction fields', async () => {
    const obs = await observe(makeResult(), makeStep(), makeContext());
    expect(obs.confidence).toBeDefined();
    expect(obs.suggestedAction).toBeDefined();
    expect(typeof obs.confidence).toBe('number');
  });
});

// ============================================================
//  observeRuleBased Tests
// ============================================================

describe('observeRuleBased', () => {
  it('returns continue action for success', () => {
    const obs = observeRuleBased(makeResult(), makeStep(), makeContext());
    expect(obs.suggestedAction).toBe('continue');
    expect(obs.confidence).toBe(1.0);
  });

  it('returns retry action for transient errors', () => {
    const obs = observeRuleBased(
      makeResult({ success: false, error: 'timeout exceeded' }),
      makeStep(),
      makeContext(),
    );
    expect(obs.suggestedAction).toBe('retry');
    expect(obs.confidence).toBe(0.8);
  });

  it('returns abort action for permanent errors', () => {
    const obs = observeRuleBased(
      makeResult({ success: false, error: 'VALIDATION_FAILED: bad schema' }),
      makeStep(),
      makeContext(),
    );
    expect(obs.suggestedAction).toBe('abort');
    expect(obs.confidence).toBe(0.9);
  });
});

// ============================================================
//  AI Observer Tests
// ============================================================

const makePlan = (): AgentPlan => ({
  id: 'plan_1',
  goal: 'Load CSV and train model',
  steps: [
    {
      id: 's1',
      toolName: 'create_block',
      input: { moduleName: 'pandas.read_csv' },
      description: 'Create loader',
      order: 0,
    },
    {
      id: 's2',
      toolName: 'create_block',
      input: { moduleName: 'sklearn.RandomForest' },
      description: 'Create model',
      order: 1,
    },
  ],
  reasoning: 'Standard ML pipeline',
  createdAt: '2024-01-01T00:00:00Z',
  estimatedCredits: 3,
  estimatedBlocks: 2,
  estimatedConnections: 1,
});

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

describe('observeAI', () => {
  it('returns AI semantic observation for a successful result', async () => {
    const { provider } = makeMockAIProvider({
      success: true,
      reasoning: 'The block was created with correct ports matching pandas.read_csv',
      confidence: 0.95,
      suggestedAction: 'continue',
    });

    const obs = await observeAI(makeResult(), makeStep(), makeContext(), makePlan(), provider);

    expect(obs.success).toBe(true);
    expect(obs.confidence).toBe(0.95);
    expect(obs.suggestedAction).toBe('continue');
  });

  it('returns modify-plan with recovery hint', async () => {
    const { provider } = makeMockAIProvider({
      success: false,
      reasoning: 'The module was not found in the module index',
      confidence: 0.85,
      suggestedAction: 'modify-plan',
      recoveryHint: 'Use search_modules to find an alternative',
    });

    const obs = await observeAI(
      makeResult({ success: false, error: 'Module not found' }),
      makeStep(),
      makeContext(),
      makePlan(),
      provider,
    );

    expect(obs.success).toBe(false);
    expect(obs.suggestedAction).toBe('modify-plan');
    expect(obs.recoveryHint).toBe('Use search_modules to find an alternative');
  });

  it('maps retry suggestedAction to shouldRetry=true', async () => {
    const { provider } = makeMockAIProvider({
      success: false,
      reasoning: 'Transient API failure',
      confidence: 0.7,
      suggestedAction: 'retry',
    });

    const obs = await observeAI(
      makeResult({ success: false, error: 'API error' }),
      makeStep(),
      makeContext(),
      makePlan(),
      provider,
    );

    expect(obs.shouldRetry).toBe(true);
  });

  it('rejects when AI returns invalid response', async () => {
    const { provider } = makeMockAIProvider({ garbage: true });
    await expect(
      observeAI(makeResult(), makeStep(), makeContext(), makePlan(), provider),
    ).rejects.toThrow();
  });
});

// ============================================================
//  Hybrid observe Tests
// ============================================================

describe('observe (hybrid)', () => {
  it('uses rule-based for success (even with AI provider)', async () => {
    const { provider, generatePipelineFn } = makeMockAIProvider({});
    const obs = await observe(makeResult(), makeStep(), makeContext(), makePlan(), provider);

    expect(obs.success).toBe(true);
    expect(obs.suggestedAction).toBe('continue');
    expect(generatePipelineFn).not.toHaveBeenCalled();
  });

  it('uses AI for failures when provider is available', async () => {
    const { provider, generatePipelineFn } = makeMockAIProvider({
      success: false,
      reasoning: 'Semantic failure detected',
      confidence: 0.9,
      suggestedAction: 'modify-plan',
    });

    const obs = await observe(
      makeResult({ success: false, error: 'Something failed' }),
      makeStep(),
      makeContext(),
      makePlan(),
      provider,
    );

    expect(obs.suggestedAction).toBe('modify-plan');
    expect(generatePipelineFn).toHaveBeenCalledTimes(1);
  });

  it('falls back to rule-based when AI observation fails', async () => {
    const { provider } = makeMockAIProvider(null);
    const generatePipelineFn = vi.fn().mockRejectedValue(new Error('AI unavailable'));
    Object.assign(provider, { generatePipeline: generatePipelineFn });

    const obs = await observe(
      makeResult({ success: false, error: 'Something failed' }),
      makeStep(),
      makeContext(),
      makePlan(),
      provider,
    );

    // Should fall back to rule-based abort
    expect(obs.success).toBe(false);
    expect(obs.suggestedAction).toBe('abort');
  });

  it('uses rule-based when no AI provider given', async () => {
    const obs = await observe(
      makeResult({ success: false, error: 'timeout occurred' }),
      makeStep(),
      makeContext(),
    );

    expect(obs.shouldRetry).toBe(true);
    expect(obs.suggestedAction).toBe('retry');
  });
});
