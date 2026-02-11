import { describe, expect, it } from 'vitest';

import type { AIProvider } from '@flowcode/types';

import {
  AI_TASK,
  AI_TIER,
  classifyBlockGenTask,
  classifyConnectionTask,
  createModelRouter,
  selectTier,
} from './router';

// ── mock provider ─────────────────────────────────────────

const mockProvider: AIProvider = {
  id: 'test-cloud',
  name: 'Test Cloud',
  tier: 'cloud',
  costPerToken: 0.000_003,
  generateBlock: () =>
    Promise.resolve({
      ports: [],
      description: '',
      suggestedConnections: [],
      confidence: 0.5,
    }),
  validateConnection: () =>
    Promise.resolve({
      valid: true,
      level: 'ok' as const,
      message: 'OK',
      reasoning: 'Test',
    }),
  generatePipeline: () => Promise.resolve({ nodes: [], edges: [] }) as never,
  analyzePipeline: () => Promise.resolve({ issues: [], score: 1 }) as never,
  generateCode: () => Promise.resolve(''),
};

// ── selectTier ────────────────────────────────────────────

describe('selectTier', () => {
  it('routes simple connection validation to RULES', () => {
    expect(selectTier(AI_TASK.VALIDATE_CONNECTION_SIMPLE)).toBe(AI_TIER.RULES);
  });

  it('routes complex connection validation to CLOUD', () => {
    expect(selectTier(AI_TASK.VALIDATE_CONNECTION_COMPLEX)).toBe(AI_TIER.CLOUD);
  });

  it('routes known block generation to RULES', () => {
    expect(selectTier(AI_TASK.GENERATE_BLOCK_KNOWN)).toBe(AI_TIER.RULES);
  });

  it('routes unknown block generation to CLOUD', () => {
    expect(selectTier(AI_TASK.GENERATE_BLOCK_UNKNOWN)).toBe(AI_TIER.CLOUD);
  });

  it('routes NL-to-pipeline to CLOUD', () => {
    expect(selectTier(AI_TASK.NL_TO_PIPELINE)).toBe(AI_TIER.CLOUD);
  });

  it('routes suggest-fix to CLOUD', () => {
    expect(selectTier(AI_TASK.SUGGEST_FIX)).toBe(AI_TIER.CLOUD);
  });

  it('routes generate-code to CLOUD', () => {
    expect(selectTier(AI_TASK.GENERATE_CODE)).toBe(AI_TIER.CLOUD);
  });

  it('routes analyze-pipeline to CLOUD', () => {
    expect(selectTier(AI_TASK.ANALYZE_PIPELINE)).toBe(AI_TIER.CLOUD);
  });
});

// ── classifyConnectionTask ────────────────────────────────

describe('classifyConnectionTask', () => {
  it('returns simple when types match', () => {
    expect(classifyConnectionTask('string', 'string')).toBe(AI_TASK.VALIDATE_CONNECTION_SIMPLE);
  });

  it('returns simple when source is "any"', () => {
    expect(classifyConnectionTask('any', 'dataframe')).toBe(AI_TASK.VALIDATE_CONNECTION_SIMPLE);
  });

  it('returns simple when target is "any"', () => {
    expect(classifyConnectionTask('number', 'any')).toBe(AI_TASK.VALIDATE_CONNECTION_SIMPLE);
  });

  it('returns simple for known safe conversion number→string', () => {
    expect(classifyConnectionTask('number', 'string')).toBe(AI_TASK.VALIDATE_CONNECTION_SIMPLE);
  });

  it('returns simple for known safe conversion series→dataframe', () => {
    expect(classifyConnectionTask('series', 'dataframe')).toBe(AI_TASK.VALIDATE_CONNECTION_SIMPLE);
  });

  it('returns complex for unknown conversion dataframe→model', () => {
    expect(classifyConnectionTask('dataframe', 'model')).toBe(AI_TASK.VALIDATE_CONNECTION_COMPLEX);
  });

  it('returns complex for reverse of safe conversion string→number', () => {
    expect(classifyConnectionTask('string', 'number')).toBe(AI_TASK.VALIDATE_CONNECTION_COMPLEX);
  });
});

// ── classifyBlockGenTask ──────────────────────────────────

describe('classifyBlockGenTask', () => {
  const knownModules = new Set(['pandas.read_csv', 'sklearn.train_test_split']);

  it('returns known for module in the set', () => {
    expect(classifyBlockGenTask('pandas.read_csv', knownModules)).toBe(
      AI_TASK.GENERATE_BLOCK_KNOWN,
    );
  });

  it('returns unknown for module not in the set', () => {
    expect(classifyBlockGenTask('obscure_package.func', knownModules)).toBe(
      AI_TASK.GENERATE_BLOCK_UNKNOWN,
    );
  });

  it('returns unknown for empty set', () => {
    expect(classifyBlockGenTask('pandas.read_csv', new Set())).toBe(AI_TASK.GENERATE_BLOCK_UNKNOWN);
  });
});

// ── createModelRouter ─────────────────────────────────────

describe('createModelRouter', () => {
  it('returns cloud provider for CLOUD tier', () => {
    const router = createModelRouter({ cloudProvider: mockProvider });
    expect(router.getProvider(AI_TIER.CLOUD)).toBe(mockProvider);
  });

  it('returns null for LOCAL tier when no local provider', () => {
    const router = createModelRouter({ cloudProvider: mockProvider });
    expect(router.getProvider(AI_TIER.LOCAL)).toBeNull();
  });

  it('returns null for RULES tier', () => {
    const router = createModelRouter({ cloudProvider: mockProvider });
    expect(router.getProvider(AI_TIER.RULES)).toBeNull();
  });

  it('returns local provider when provided', () => {
    const localProvider = { ...mockProvider, id: 'local', tier: 'local' as const };
    const router = createModelRouter({
      cloudProvider: mockProvider,
      localProvider,
    });
    expect(router.getProvider(AI_TIER.LOCAL)).toBe(localProvider);
  });

  it('exposes cloudProvider on the router', () => {
    const router = createModelRouter({ cloudProvider: mockProvider });
    expect(router.cloudProvider).toBe(mockProvider);
  });

  it('delegates selectTier to the module function', () => {
    const router = createModelRouter({ cloudProvider: mockProvider });
    expect(router.selectTier(AI_TASK.NL_TO_PIPELINE)).toBe(AI_TIER.CLOUD);
  });
});
