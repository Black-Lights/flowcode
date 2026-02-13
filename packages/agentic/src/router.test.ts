import { describe, expect, it } from 'vitest';

import type { RouterContext } from './router';
import {
  AI_TASK_TYPE,
  AI_TIER,
  isCloudOnly,
  isMediumComplexity,
  isRuleBasedTask,
  selectTier,
} from './router';

// ============================================================
//  Task Classification Tests
// ============================================================

describe('isRuleBasedTask', () => {
  it('returns true for validate-connection', () => {
    expect(isRuleBasedTask(AI_TASK_TYPE.VALIDATE_CONNECTION)).toBe(true);
  });

  it('returns true for search-modules', () => {
    expect(isRuleBasedTask(AI_TASK_TYPE.SEARCH_MODULES)).toBe(true);
  });

  it('returns false for nl-to-pipeline', () => {
    expect(isRuleBasedTask(AI_TASK_TYPE.NL_TO_PIPELINE)).toBe(false);
  });
});

describe('isMediumComplexity', () => {
  it('returns true for generate-block', () => {
    expect(isMediumComplexity(AI_TASK_TYPE.GENERATE_BLOCK)).toBe(true);
  });

  it('returns true for suggest-fix', () => {
    expect(isMediumComplexity(AI_TASK_TYPE.SUGGEST_FIX)).toBe(true);
  });

  it('returns false for nl-to-pipeline', () => {
    expect(isMediumComplexity(AI_TASK_TYPE.NL_TO_PIPELINE)).toBe(false);
  });
});

describe('isCloudOnly', () => {
  it('returns true for nl-to-pipeline', () => {
    expect(isCloudOnly(AI_TASK_TYPE.NL_TO_PIPELINE)).toBe(true);
  });

  it('returns true for generate-code', () => {
    expect(isCloudOnly(AI_TASK_TYPE.GENERATE_CODE)).toBe(true);
  });

  it('returns true for pipeline-refinement', () => {
    expect(isCloudOnly(AI_TASK_TYPE.PIPELINE_REFINEMENT)).toBe(true);
  });

  it('returns false for validate-connection', () => {
    expect(isCloudOnly(AI_TASK_TYPE.VALIDATE_CONNECTION)).toBe(false);
  });
});

// ============================================================
//  selectTier Tests
// ============================================================

describe('selectTier', () => {
  const noLocal: RouterContext = { localModelAvailable: false };
  const withLocal: RouterContext = { localModelAvailable: true };

  it('routes rule-based tasks to RULES tier', () => {
    expect(selectTier(AI_TASK_TYPE.VALIDATE_CONNECTION, noLocal)).toBe(AI_TIER.RULES);
    expect(selectTier(AI_TASK_TYPE.SEARCH_MODULES, noLocal)).toBe(AI_TIER.RULES);
    expect(selectTier(AI_TASK_TYPE.PREDICT_DATA_SHAPE, noLocal)).toBe(AI_TIER.RULES);
  });

  it('routes medium complexity tasks to CLOUD when no local model', () => {
    expect(selectTier(AI_TASK_TYPE.GENERATE_BLOCK, noLocal)).toBe(AI_TIER.CLOUD);
    expect(selectTier(AI_TASK_TYPE.SUGGEST_FIX, noLocal)).toBe(AI_TIER.CLOUD);
  });

  it('routes medium complexity tasks to LOCAL when local model available', () => {
    expect(selectTier(AI_TASK_TYPE.GENERATE_BLOCK, withLocal)).toBe(AI_TIER.LOCAL);
    expect(selectTier(AI_TASK_TYPE.SUGGEST_FIX, withLocal)).toBe(AI_TIER.LOCAL);
    expect(selectTier(AI_TASK_TYPE.SEMANTIC_OBSERVATION, withLocal)).toBe(AI_TIER.LOCAL);
  });

  it('routes complex tasks to CLOUD always', () => {
    expect(selectTier(AI_TASK_TYPE.NL_TO_PIPELINE, withLocal)).toBe(AI_TIER.CLOUD);
    expect(selectTier(AI_TASK_TYPE.GENERATE_CODE, withLocal)).toBe(AI_TIER.CLOUD);
    expect(selectTier(AI_TASK_TYPE.PIPELINE_REFINEMENT, withLocal)).toBe(AI_TIER.CLOUD);
  });

  it('uses default context when none provided', () => {
    expect(selectTier(AI_TASK_TYPE.VALIDATE_CONNECTION)).toBe(AI_TIER.RULES);
    expect(selectTier(AI_TASK_TYPE.GENERATE_BLOCK)).toBe(AI_TIER.CLOUD);
    expect(selectTier(AI_TASK_TYPE.NL_TO_PIPELINE)).toBe(AI_TIER.CLOUD);
  });

  it('respects prefer-local user preference for medium tasks', () => {
    const ctx: RouterContext = { localModelAvailable: true, userPreference: 'prefer-local' };
    expect(selectTier(AI_TASK_TYPE.GENERATE_BLOCK, ctx)).toBe(AI_TIER.LOCAL);
    expect(selectTier(AI_TASK_TYPE.SUGGEST_FIX, ctx)).toBe(AI_TIER.LOCAL);
  });

  it('prefer-local overrides rule-based tasks to LOCAL', () => {
    const ctx: RouterContext = { localModelAvailable: true, userPreference: 'prefer-local' };
    expect(selectTier(AI_TASK_TYPE.VALIDATE_CONNECTION, ctx)).toBe(AI_TIER.LOCAL);
  });

  it('prefer-local does not override cloud-only tasks', () => {
    const ctx: RouterContext = { localModelAvailable: true, userPreference: 'prefer-local' };
    expect(selectTier(AI_TASK_TYPE.NL_TO_PIPELINE, ctx)).toBe(AI_TIER.CLOUD);
    expect(selectTier(AI_TASK_TYPE.GENERATE_CODE, ctx)).toBe(AI_TIER.CLOUD);
  });

  it('prefer-local ignored when no local model available', () => {
    const ctx: RouterContext = { localModelAvailable: false, userPreference: 'prefer-local' };
    expect(selectTier(AI_TASK_TYPE.GENERATE_BLOCK, ctx)).toBe(AI_TIER.CLOUD);
    expect(selectTier(AI_TASK_TYPE.VALIDATE_CONNECTION, ctx)).toBe(AI_TIER.RULES);
  });
});
