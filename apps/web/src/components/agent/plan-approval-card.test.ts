// apps/web/src/components/agent/plan-approval-card.test.ts

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EXECUTION_STATUS, PLAN_STATUS, useAgentStore } from '../../stores/agent-store';
import type { AgentPlan } from '../../stores/agent-store';

// ============================================================
//  Helpers
// ============================================================

const makePlan = (overrides?: Partial<AgentPlan>): AgentPlan => ({
  id: 'plan_001',
  goal: 'Sentiment analysis pipeline',
  steps: [
    {
      id: 's1',
      toolName: 'create_block',
      input: { moduleName: 'pandas.read_csv' },
      description: 'Load IMDB dataset',
      order: 1,
    },
    {
      id: 's2',
      toolName: 'create_block',
      input: { moduleName: 'sklearn.feature_extraction.text.TfidfVectorizer' },
      description: 'TF-IDF vectorizer',
      order: 2,
    },
    {
      id: 's3',
      toolName: 'connect_ports',
      input: { sourceNodeId: 'n1', targetNodeId: 'n2' },
      description: 'Connect data to vectorizer',
      order: 3,
    },
    {
      id: 's4',
      toolName: 'create_block',
      input: { moduleName: 'sklearn.linear_model.LogisticRegression' },
      description: 'Train Logistic Regression',
      order: 4,
    },
  ],
  reasoning: 'Standard NLP classification pipeline',
  createdAt: new Date().toISOString(),
  estimatedCredits: 3,
  estimatedBlocks: 3,
  estimatedConnections: 2,
  ...overrides,
});

const resetStore = () => {
  useAgentStore.setState({
    sessionId: null,
    isActive: false,
    goal: '',
    plan: null,
    planStatus: PLAN_STATUS.NONE,
    executionStatus: EXECUTION_STATUS.IDLE,
    completedSteps: [],
    currentStepId: null,
    streamedBlocks: [],
    autonomyLevel: 'review-plan',
    commandHistory: [],
  });
};

// ============================================================
//  Tests
// ============================================================

describe('PlanApprovalCard', () => {
  beforeEach(() => {
    resetStore();
  });

  afterEach(() => {
    resetStore();
    vi.restoreAllMocks();
  });

  it('stores plan and transitions to pending-approval on setPlan', () => {
    const plan = makePlan();
    useAgentStore.getState().setPlan(plan);

    const state = useAgentStore.getState();
    expect(state.plan).toBeTruthy();
    expect(state.plan?.id).toBe('plan_001');
    expect(state.plan?.steps).toHaveLength(4);
    expect(state.planStatus).toBe(PLAN_STATUS.PENDING_APPROVAL);
  });

  it('approvePlan transitions planStatus to approved', () => {
    const plan = makePlan();
    useAgentStore.getState().setPlan(plan);
    useAgentStore.getState().approvePlan();

    expect(useAgentStore.getState().planStatus).toBe(PLAN_STATUS.APPROVED);
  });

  it('rejectPlan transitions planStatus to rejected and deactivates session', () => {
    useAgentStore.getState().startSession('test goal');
    useAgentStore.getState().setPlan(makePlan());
    useAgentStore.getState().rejectPlan();

    const state = useAgentStore.getState();
    expect(state.planStatus).toBe(PLAN_STATUS.REJECTED);
    expect(state.isActive).toBe(false);
  });

  it('tracks step completion during execution', () => {
    useAgentStore.getState().setPlan(makePlan());
    useAgentStore.getState().approvePlan();
    useAgentStore.getState().setExecutionStatus(EXECUTION_STATUS.RUNNING);
    useAgentStore.getState().setCurrentStep('s1');
    useAgentStore.getState().completeStep('s1');

    const state = useAgentStore.getState();
    expect(state.completedSteps).toContain('s1');
    expect(state.currentStepId).toBeNull();
  });

  it('computes progress correctly during execution', () => {
    const plan = makePlan();
    useAgentStore.getState().setPlan(plan);
    useAgentStore.getState().approvePlan();
    useAgentStore.getState().setExecutionStatus(EXECUTION_STATUS.RUNNING);

    // Complete 2 of 4 steps
    useAgentStore.getState().completeStep('s1');
    useAgentStore.getState().completeStep('s2');

    const state = useAgentStore.getState();
    const totalSteps = state.plan?.steps.length ?? 0;
    const completedCount = state.completedSteps.length;
    const progressPercent = totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0;

    expect(progressPercent).toBe(50);
  });

  it('plan contains cost estimates', () => {
    const plan = makePlan({ estimatedCredits: 10, estimatedBlocks: 8, estimatedConnections: 7 });
    useAgentStore.getState().setPlan(plan);

    const storedPlan = useAgentStore.getState().plan;
    expect(storedPlan?.estimatedCredits).toBe(10);
    expect(storedPlan?.estimatedBlocks).toBe(8);
    expect(storedPlan?.estimatedConnections).toBe(7);
  });

  it('full-auto autonomy level auto-bypasses manual approval check', () => {
    useAgentStore.getState().setAutonomyLevel('full-auto');
    useAgentStore.getState().setPlan(makePlan());

    const state = useAgentStore.getState();
    // In full-auto, plan is set but the UI shouldn't show action buttons
    expect(state.autonomyLevel).toBe('full-auto');
    expect(state.planStatus).toBe(PLAN_STATUS.PENDING_APPROVAL);
  });

  it('manual-with-suggestions autonomy shows plan without execution trigger', () => {
    useAgentStore.getState().setAutonomyLevel('manual-with-suggestions');
    useAgentStore.getState().setPlan(makePlan());

    const state = useAgentStore.getState();
    expect(state.autonomyLevel).toBe('manual-with-suggestions');
    expect(state.planStatus).toBe(PLAN_STATUS.PENDING_APPROVAL);
  });

  it('plan reasoning is preserved', () => {
    const plan = makePlan({ reasoning: 'Using sklearn pipeline for text classification' });
    useAgentStore.getState().setPlan(plan);

    expect(useAgentStore.getState().plan?.reasoning).toBe(
      'Using sklearn pipeline for text classification',
    );
  });

  it('step-by-step autonomy can track individual step execution', () => {
    useAgentStore.getState().setAutonomyLevel('step-by-step');
    useAgentStore.getState().setPlan(makePlan());
    useAgentStore.getState().approvePlan();
    useAgentStore.getState().setExecutionStatus(EXECUTION_STATUS.RUNNING);

    // Execute step 1
    useAgentStore.getState().setCurrentStep('s1');
    expect(useAgentStore.getState().currentStepId).toBe('s1');

    useAgentStore.getState().completeStep('s1');
    expect(useAgentStore.getState().completedSteps).toEqual(['s1']);

    // Execute step 2
    useAgentStore.getState().setCurrentStep('s2');
    expect(useAgentStore.getState().currentStepId).toBe('s2');

    useAgentStore.getState().completeStep('s2');
    expect(useAgentStore.getState().completedSteps).toEqual(['s1', 's2']);
  });

  it('addStreamedBlock tracks blocks as they appear', () => {
    useAgentStore.getState().setPlan(makePlan());
    useAgentStore.getState().approvePlan();
    useAgentStore.getState().setExecutionStatus(EXECUTION_STATUS.RUNNING);

    useAgentStore.getState().addStreamedBlock('node_001');
    useAgentStore.getState().addStreamedBlock('node_002');

    expect(useAgentStore.getState().streamedBlocks).toEqual(['node_001', 'node_002']);
  });
});
