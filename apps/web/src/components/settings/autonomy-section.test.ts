// apps/web/src/components/settings/autonomy-section.test.ts
//
// Tests for AutonomySection — autonomy level selection + persistence.

import { describe, expect, it, beforeEach } from 'vitest';

import { AUTONOMY_LEVEL, useAgentStore } from '../../stores/agent-store';

describe('AutonomySection', () => {
  beforeEach(() => {
    useAgentStore.getState().reset();
    // Reset autonomy back to default after each test
    useAgentStore.getState().setAutonomyLevel(AUTONOMY_LEVEL.REVIEW_PLAN);
  });

  it('default autonomy level is review-plan', () => {
    const level = useAgentStore.getState().autonomyLevel;
    expect(level).toBe(AUTONOMY_LEVEL.REVIEW_PLAN);
  });

  it('setAutonomyLevel updates the store', () => {
    useAgentStore.getState().setAutonomyLevel(AUTONOMY_LEVEL.FULL_AUTO);
    expect(useAgentStore.getState().autonomyLevel).toBe('full-auto');
  });

  it('supports all 4 autonomy levels', () => {
    const levels = Object.values(AUTONOMY_LEVEL);
    expect(levels).toHaveLength(4);

    for (const level of levels) {
      useAgentStore.getState().setAutonomyLevel(level);
      expect(useAgentStore.getState().autonomyLevel).toBe(level);
    }
  });

  it('autonomy level survives reset', () => {
    useAgentStore.getState().setAutonomyLevel(AUTONOMY_LEVEL.STEP_BY_STEP);
    useAgentStore.getState().reset();
    expect(useAgentStore.getState().autonomyLevel).toBe(AUTONOMY_LEVEL.STEP_BY_STEP);
  });

  it('AUTONOMY_LEVEL constants match expected values', () => {
    expect(AUTONOMY_LEVEL.FULL_AUTO).toBe('full-auto');
    expect(AUTONOMY_LEVEL.REVIEW_PLAN).toBe('review-plan');
    expect(AUTONOMY_LEVEL.STEP_BY_STEP).toBe('step-by-step');
    expect(AUTONOMY_LEVEL.MANUAL_WITH_SUGGESTIONS).toBe('manual-with-suggestions');
  });

  it('each level value is unique', () => {
    const values = Object.values(AUTONOMY_LEVEL);
    expect(new Set(values).size).toBe(values.length);
  });
});
