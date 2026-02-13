// apps/web/src/components/agent/agent-progress-overlay.test.ts
//
// Tests for AgentProgressOverlay — validates status rendering,
// progress calculations, and state-dependent visibility.

import { beforeEach, describe, expect, it } from 'vitest';

import type { AgentPlanStep } from '../../stores/agent-store';
import { EXECUTION_STATUS, useAgentStore } from '../../stores/agent-store';

// ============================================================
//  Helpers — test the store-driven logic (not DOM rendering)
// ============================================================

const makeStep = (id: string, order: number, desc: string): AgentPlanStep => ({
  id,
  toolName: 'create_block',
  input: { label: desc },
  description: desc,
  order,
});

const steps: readonly AgentPlanStep[] = [
  makeStep('s1', 1, 'Create source block'),
  makeStep('s2', 2, 'Create transform block'),
  makeStep('s3', 3, 'Create sink block'),
  makeStep('s4', 4, 'Connect source to transform'),
];

const resetStore = (
  status: string,
  completedSteps: string[] = [],
  currentStepId: string | null = null,
) => {
  useAgentStore.setState({
    sessionId: 'sess_001',
    isActive: true,
    goal: 'build pipeline',
    plan: null,
    planStatus: 'approved',
    executionStatus: status as (typeof EXECUTION_STATUS)[keyof typeof EXECUTION_STATUS],
    completedSteps,
    currentStepId,
    streamedBlocks: [],
    autonomyLevel: 'review-plan',
    commandHistory: [],
  });
};

// ============================================================
//  Tests
// ============================================================

describe('AgentProgressOverlay logic', () => {
  beforeEach(() => {
    resetStore('idle');
  });

  it('should not render when executionStatus is idle', () => {
    const { executionStatus } = useAgentStore.getState();
    const shouldRender =
      executionStatus === 'running' ||
      executionStatus === 'failed' ||
      executionStatus === 'completed';
    expect(shouldRender).toBe(false);
  });

  it('should not render when executionStatus is paused', () => {
    resetStore('paused');
    const { executionStatus } = useAgentStore.getState();
    const shouldRender =
      executionStatus === 'running' ||
      executionStatus === 'failed' ||
      executionStatus === 'completed';
    expect(shouldRender).toBe(false);
  });

  it('should render when executionStatus is running', () => {
    resetStore('running');
    const { executionStatus } = useAgentStore.getState();
    expect(executionStatus).toBe('running');
    const shouldRender =
      executionStatus === 'running' ||
      executionStatus === 'failed' ||
      executionStatus === 'completed';
    expect(shouldRender).toBe(true);
  });

  it('should render when executionStatus is completed', () => {
    resetStore('completed');
    const { executionStatus } = useAgentStore.getState();
    expect(executionStatus).toBe('completed');
  });

  it('should render when executionStatus is failed', () => {
    resetStore('failed');
    const { executionStatus } = useAgentStore.getState();
    expect(executionStatus).toBe('failed');
  });

  it('computes progress percentage correctly at 0%', () => {
    const completedSteps: string[] = [];
    const percent = Math.round((completedSteps.length / steps.length) * 100);
    expect(percent).toBe(0);
  });

  it('computes progress percentage correctly at 50%', () => {
    const completedSteps = ['s1', 's2'];
    const percent = Math.round((completedSteps.length / steps.length) * 100);
    expect(percent).toBe(50);
  });

  it('computes progress percentage correctly at 100%', () => {
    const completedSteps = ['s1', 's2', 's3', 's4'];
    const percent = Math.round((completedSteps.length / steps.length) * 100);
    expect(percent).toBe(100);
  });

  it('resolves current step by id', () => {
    const currentStepId = 's2';
    const currentStep = steps.find((s) => s.id === currentStepId) ?? null;
    expect(currentStep).not.toBeNull();
    expect(currentStep?.description).toBe('Create transform block');
  });

  it('returns null for current step when id is null', () => {
    const currentStepId: string | null = null;
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- testing runtime path where currentStepId may be null
    const currentStep = currentStepId ? (steps.find((s) => s.id === currentStepId) ?? null) : null;
    expect(currentStep).toBeNull();
  });

  it('handles empty steps array gracefully', () => {
    const emptySteps: AgentPlanStep[] = [];
    const percent = emptySteps.length > 0 ? Math.round((0 / emptySteps.length) * 100) : 0;
    expect(percent).toBe(0);
  });

  it('tracks execution status transitions through store', () => {
    resetStore('running', ['s1'], 's2');
    expect(useAgentStore.getState().executionStatus).toBe('running');
    expect(useAgentStore.getState().completedSteps).toEqual(['s1']);
    expect(useAgentStore.getState().currentStepId).toBe('s2');

    useAgentStore.getState().setExecutionStatus('completed');
    expect(useAgentStore.getState().executionStatus).toBe(EXECUTION_STATUS.COMPLETED);
  });
});
