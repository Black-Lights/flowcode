import { beforeEach, describe, expect, it } from 'vitest';

import type { AgentPlan } from './agent-store';
import { AUTONOMY_LEVEL, EXECUTION_STATUS, PLAN_STATUS, useAgentStore } from './agent-store';

// ============================================================
//  Helpers
// ============================================================

const makePlan = (overrides?: Partial<AgentPlan>): AgentPlan => ({
  id: 'plan_abc123',
  goal: 'Build a sentiment analysis pipeline',
  steps: [
    {
      id: 's1',
      toolName: 'create_block',
      input: { moduleName: 'pandas.read_csv' },
      description: 'Load dataset',
      order: 0,
    },
    {
      id: 's2',
      toolName: 'connect_ports',
      input: { sourceNodeId: 'n1', targetNodeId: 'n2' },
      description: 'Connect',
      order: 1,
    },
  ],
  reasoning: 'The user wants to analyse sentiment',
  createdAt: '2026-02-01T00:00:00.000Z',
  estimatedCredits: 3,
  estimatedBlocks: 2,
  estimatedConnections: 1,
  ...overrides,
});

// ============================================================
//  Tests
// ============================================================

describe('agent-store', () => {
  beforeEach(() => {
    useAgentStore.getState().reset();
    // Also clear command history for isolation
    useAgentStore.setState({ commandHistory: [] });
  });

  // ─── Session ──────────────────────────────────────────────

  describe('session', () => {
    it('startSession initialises session state with null sessionId', () => {
      useAgentStore.getState().startSession('Build an ML pipeline');

      const s = useAgentStore.getState();
      expect(s.sessionId).toBeNull();
      expect(s.isActive).toBe(true);
      expect(s.goal).toBe('Build an ML pipeline');
      expect(s.planStatus).toBe(PLAN_STATUS.GENERATING);
      expect(s.executionStatus).toBe(EXECUTION_STATUS.IDLE);
    });

    it('setSessionId sets the server-provided session ID', () => {
      useAgentStore.getState().startSession('Build an ML pipeline');
      useAgentStore.getState().setSessionId('srv_abc123');

      expect(useAgentStore.getState().sessionId).toBe('srv_abc123');
    });

    it('startSession records command in history', () => {
      useAgentStore.getState().startSession('First goal');
      useAgentStore.getState().startSession('Second goal');

      const { commandHistory } = useAgentStore.getState();
      expect(commandHistory).toHaveLength(2);
      expect(commandHistory[0]?.goal).toBe('First goal');
      expect(commandHistory[1]?.goal).toBe('Second goal');
    });

    it('startSession clears previous plan and execution', () => {
      useAgentStore.getState().startSession('Old goal');
      useAgentStore.getState().setPlan(makePlan());
      useAgentStore.getState().completeStep('s1');
      useAgentStore.getState().addStreamedBlock('n1');

      useAgentStore.getState().startSession('New goal');

      const s = useAgentStore.getState();
      expect(s.plan).toBeNull();
      expect(s.completedSteps).toHaveLength(0);
      expect(s.streamedBlocks).toHaveLength(0);
    });

    it('endSession sets isActive to false', () => {
      useAgentStore.getState().startSession('Goal');
      useAgentStore.getState().endSession();

      expect(useAgentStore.getState().isActive).toBe(false);
      expect(useAgentStore.getState().currentStepId).toBeNull();
    });
  });

  // ─── Plan ─────────────────────────────────────────────────

  describe('plan', () => {
    it('setPlan stores the plan and sets status to pending-approval', () => {
      useAgentStore.getState().startSession('Goal');
      const plan = makePlan();
      useAgentStore.getState().setPlan(plan);

      const s = useAgentStore.getState();
      expect(s.plan).toEqual(plan);
      expect(s.planStatus).toBe(PLAN_STATUS.PENDING_APPROVAL);
    });

    it('approvePlan sets planStatus to approved', () => {
      useAgentStore.getState().startSession('Goal');
      useAgentStore.getState().setPlan(makePlan());
      useAgentStore.getState().approvePlan();

      expect(useAgentStore.getState().planStatus).toBe(PLAN_STATUS.APPROVED);
    });

    it('rejectPlan sets planStatus to rejected and deactivates session', () => {
      useAgentStore.getState().startSession('Goal');
      useAgentStore.getState().setPlan(makePlan());
      useAgentStore.getState().rejectPlan();

      const s = useAgentStore.getState();
      expect(s.planStatus).toBe(PLAN_STATUS.REJECTED);
      expect(s.isActive).toBe(false);
    });

    it('setPlanStatus allows arbitrary transitions', () => {
      useAgentStore.getState().startSession('Goal');
      useAgentStore.getState().setPlanStatus(PLAN_STATUS.MODIFIED);

      expect(useAgentStore.getState().planStatus).toBe(PLAN_STATUS.MODIFIED);
    });
  });

  // ─── Execution ────────────────────────────────────────────

  describe('execution', () => {
    it('setExecutionStatus updates execution state', () => {
      useAgentStore.getState().setExecutionStatus(EXECUTION_STATUS.RUNNING);

      expect(useAgentStore.getState().executionStatus).toBe(EXECUTION_STATUS.RUNNING);
    });

    it('setCurrentStep tracks the active step', () => {
      useAgentStore.getState().setCurrentStep('s1');

      expect(useAgentStore.getState().currentStepId).toBe('s1');
    });

    it('completeStep adds to completedSteps and clears currentStepId', () => {
      useAgentStore.getState().setCurrentStep('s1');
      useAgentStore.getState().completeStep('s1');

      const s = useAgentStore.getState();
      expect(s.completedSteps).toContain('s1');
      expect(s.currentStepId).toBeNull();
    });

    it('completeStep does not clear currentStepId for a different step', () => {
      useAgentStore.getState().setCurrentStep('s2');
      useAgentStore.getState().completeStep('s1');

      const s = useAgentStore.getState();
      expect(s.completedSteps).toContain('s1');
      expect(s.currentStepId).toBe('s2');
    });

    it('addStreamedBlock tracks materialised blocks', () => {
      useAgentStore.getState().addStreamedBlock('n1');
      useAgentStore.getState().addStreamedBlock('n2');

      expect(useAgentStore.getState().streamedBlocks).toEqual(['n1', 'n2']);
    });
  });

  // ─── Autonomy ─────────────────────────────────────────────

  describe('autonomy', () => {
    it('defaults to review-plan', () => {
      expect(useAgentStore.getState().autonomyLevel).toBe(AUTONOMY_LEVEL.REVIEW_PLAN);
    });

    it('setAutonomyLevel updates the level', () => {
      useAgentStore.getState().setAutonomyLevel(AUTONOMY_LEVEL.FULL_AUTO);

      expect(useAgentStore.getState().autonomyLevel).toBe(AUTONOMY_LEVEL.FULL_AUTO);
    });
  });

  // ─── Reset ────────────────────────────────────────────────

  describe('reset', () => {
    it('clears session state but preserves autonomyLevel and commandHistory', () => {
      useAgentStore.getState().setAutonomyLevel(AUTONOMY_LEVEL.STEP_BY_STEP);
      useAgentStore.getState().startSession('Goal');
      useAgentStore.getState().setPlan(makePlan());
      useAgentStore.getState().completeStep('s1');

      useAgentStore.getState().reset();

      const s = useAgentStore.getState();
      expect(s.sessionId).toBeNull();
      expect(s.isActive).toBe(false);
      expect(s.goal).toBe('');
      expect(s.plan).toBeNull();
      expect(s.planStatus).toBe(PLAN_STATUS.NONE);
      expect(s.executionStatus).toBe(EXECUTION_STATUS.IDLE);
      expect(s.completedSteps).toHaveLength(0);
      expect(s.streamedBlocks).toHaveLength(0);

      // Preserved
      expect(s.autonomyLevel).toBe(AUTONOMY_LEVEL.STEP_BY_STEP);
      expect(s.commandHistory).toHaveLength(1);
    });
  });
});
