import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';

// ============================================================
//  Constants
// ============================================================

const AUTONOMY_LEVEL = {
  FULL_AUTO: 'full-auto',
  REVIEW_PLAN: 'review-plan',
  STEP_BY_STEP: 'step-by-step',
  MANUAL_WITH_SUGGESTIONS: 'manual-with-suggestions',
} as const;

type AutonomyLevel = (typeof AUTONOMY_LEVEL)[keyof typeof AUTONOMY_LEVEL];

const PLAN_STATUS = {
  NONE: 'none',
  GENERATING: 'generating',
  PENDING_APPROVAL: 'pending-approval',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  MODIFIED: 'modified',
} as const;

type PlanStatus = (typeof PLAN_STATUS)[keyof typeof PLAN_STATUS];

const EXECUTION_STATUS = {
  IDLE: 'idle',
  RUNNING: 'running',
  PAUSED: 'paused',
  COMPLETED: 'completed',
  FAILED: 'failed',
} as const;

type ExecutionStatus = (typeof EXECUTION_STATUS)[keyof typeof EXECUTION_STATUS];

// ============================================================
//  Browser-safe plan types (mirrored from @flowcode/agentic)
// ============================================================

/** A single step in an agent plan, as received from the API. */
interface AgentPlanStep {
  readonly id: string;
  readonly toolName: string;
  readonly input: Record<string, unknown>;
  readonly description: string;
  readonly order: number;
}

/** Agent plan as received from the API via WebSocket. */
interface AgentPlan {
  readonly id: string;
  readonly goal: string;
  readonly steps: readonly AgentPlanStep[];
  readonly reasoning: string;
  readonly createdAt: string;
  readonly estimatedCredits: number;
  readonly estimatedBlocks: number;
  readonly estimatedConnections: number;
}

// ============================================================
//  Command history entry
// ============================================================

interface CommandEntry {
  readonly goal: string;
  readonly timestamp: string;
}

// ============================================================
//  State + Actions
// ============================================================

interface AgentState {
  // Session
  readonly sessionId: string | null;
  readonly isActive: boolean;
  readonly goal: string;

  // Plan
  readonly plan: AgentPlan | null;
  readonly planStatus: PlanStatus;

  // Execution
  readonly executionStatus: ExecutionStatus;
  readonly completedSteps: readonly string[];
  readonly currentStepId: string | null;
  readonly streamedBlocks: readonly string[];

  // Autonomy
  readonly autonomyLevel: AutonomyLevel;

  // History
  readonly commandHistory: readonly CommandEntry[];

  // Actions — Session
  readonly startSession: (goal: string) => void;
  readonly setSessionId: (sessionId: string) => void;
  readonly endSession: () => void;

  // Actions — Plan
  readonly setPlan: (plan: AgentPlan) => void;
  readonly setPlanStatus: (status: PlanStatus) => void;
  readonly approvePlan: () => void;
  readonly rejectPlan: () => void;

  // Actions — Execution
  readonly setExecutionStatus: (status: ExecutionStatus) => void;
  readonly setCurrentStep: (stepId: string | null) => void;
  readonly completeStep: (stepId: string) => void;
  readonly addStreamedBlock: (nodeId: string) => void;

  // Actions — Autonomy
  readonly setAutonomyLevel: (level: AutonomyLevel) => void;

  // Actions — Reset
  readonly reset: () => void;
}

// ============================================================
//  Initial state
// ============================================================

const INITIAL_STATE = {
  sessionId: null,
  isActive: false,
  goal: '',
  plan: null,
  planStatus: PLAN_STATUS.NONE,
  executionStatus: EXECUTION_STATUS.IDLE,
  completedSteps: [] as readonly string[],
  currentStepId: null,
  streamedBlocks: [] as readonly string[],
  autonomyLevel: AUTONOMY_LEVEL.REVIEW_PLAN,
  commandHistory: [] as readonly CommandEntry[],
} as const;

// ============================================================
//  Store
// ============================================================

export const useAgentStore = create<AgentState>()(
  persist(
    immer((set) => ({
      ...INITIAL_STATE,

      // ─── Session ──────────────────────────────────────────────
      startSession: (goal) => {
        set((state) => {
          state.sessionId = null;
          state.isActive = true;
          state.goal = goal;
          state.plan = null;
          state.planStatus = PLAN_STATUS.GENERATING;
          state.executionStatus = EXECUTION_STATUS.IDLE;
          state.completedSteps = [];
          state.currentStepId = null;
          state.streamedBlocks = [];
          (state.commandHistory as CommandEntry[]).push({
            goal,
            timestamp: new Date().toISOString(),
          });
        });
      },

      setSessionId: (sessionId) => {
        set((state) => {
          state.sessionId = sessionId;
        });
      },

      endSession: () => {
        set((state) => {
          state.isActive = false;
          state.currentStepId = null;
        });
      },

      // ─── Plan ─────────────────────────────────────────────────
      setPlan: (plan) => {
        set((state) => {
          // Spread to convert readonly arrays to mutable for immer's WritableDraft
          state.plan = { ...plan, steps: [...plan.steps] };
          state.planStatus = PLAN_STATUS.PENDING_APPROVAL;
        });
      },

      setPlanStatus: (status) => {
        set((state) => {
          state.planStatus = status;
        });
      },

      approvePlan: () => {
        set((state) => {
          state.planStatus = PLAN_STATUS.APPROVED;
        });
      },

      rejectPlan: () => {
        set((state) => {
          state.planStatus = PLAN_STATUS.REJECTED;
          state.isActive = false;
        });
      },

      // ─── Execution ────────────────────────────────────────────
      setExecutionStatus: (status) => {
        set((state) => {
          state.executionStatus = status;
        });
      },

      setCurrentStep: (stepId) => {
        set((state) => {
          state.currentStepId = stepId;
        });
      },

      completeStep: (stepId) => {
        set((state) => {
          state.completedSteps.push(stepId);
          if (state.currentStepId === stepId) {
            state.currentStepId = null;
          }
        });
      },

      addStreamedBlock: (nodeId) => {
        set((state) => {
          state.streamedBlocks.push(nodeId);
        });
      },

      // ─── Autonomy ─────────────────────────────────────────────
      setAutonomyLevel: (level) => {
        set((state) => {
          state.autonomyLevel = level;
        });
      },

      // ─── Reset ────────────────────────────────────────────────
      reset: () => {
        set((state) => {
          Object.assign(state, {
            sessionId: null,
            isActive: false,
            goal: '',
            plan: null,
            planStatus: PLAN_STATUS.NONE,
            executionStatus: EXECUTION_STATUS.IDLE,
            completedSteps: [],
            currentStepId: null,
            streamedBlocks: [],
            // Preserve autonomyLevel and commandHistory across resets
          });
        });
      },
    })),
    {
      name: 'flowcode-agent',
      partialize: (state) => ({ autonomyLevel: state.autonomyLevel }),
    },
  ),
);

export { AUTONOMY_LEVEL, EXECUTION_STATUS, PLAN_STATUS };
export type {
  AgentPlan,
  AgentPlanStep,
  AgentState,
  AutonomyLevel,
  CommandEntry,
  ExecutionStatus,
  PlanStatus,
};
