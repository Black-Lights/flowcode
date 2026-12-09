import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

// ============================================================
//  Constants
// ============================================================

const RUN_MODE = {
  ALL: 'all',
  SELECTED: 'selected',
  FROM_HERE: 'from-here',
} as const;

type RunMode = (typeof RUN_MODE)[keyof typeof RUN_MODE];

const BLOCK_STATUS = {
  IDLE: 'idle',
  PENDING: 'pending',
  RUNNING: 'running',
  DONE: 'done',
  ERROR: 'error',
} as const;

type BlockStatus = (typeof BLOCK_STATUS)[keyof typeof BLOCK_STATUS];

// ============================================================
//  Output line
// ============================================================

interface OutputLine {
  readonly text: string;
  readonly stream: 'stdout' | 'stderr';
  readonly timestamp: number;
}

// ============================================================
//  Block statuses as plain record (avoids Immer MapSet plugin)
// ============================================================

type BlockStatusRecord = Record<string, BlockStatus>;

// ============================================================
//  State + Actions
// ============================================================

interface ExecutionState {
  readonly isRunning: boolean;
  readonly executionId: string | null;
  readonly runMode: RunMode;
  readonly output: readonly OutputLine[];
  readonly blockStatuses: Readonly<BlockStatusRecord>;
  readonly error: string | null;
  readonly durationMs: number | null;
  /** How the last run ended: 0 when the pipeline ran through, null before any run ended. */
  readonly exitCode: number | null;

  readonly startExecution: (
    executionId: string,
    runMode: RunMode,
    nodeIds: readonly string[],
  ) => void;
  readonly appendOutput: (text: string, stream: 'stdout' | 'stderr') => void;
  readonly setBlockStatus: (nodeId: string, status: BlockStatus) => void;
  readonly completeExecution: (durationMs: number, exitCode?: number) => void;
  readonly failExecution: (error: string) => void;
  readonly stopExecution: () => void;
  readonly clearOutput: () => void;
}

// ============================================================
//  Store
// ============================================================

export const useExecutionStore = create<ExecutionState>()(
  immer((set) => ({
    isRunning: false,
    executionId: null,
    runMode: RUN_MODE.ALL,
    output: [],
    blockStatuses: {} as BlockStatusRecord,
    error: null,
    durationMs: null,
    exitCode: null,

    startExecution: (executionId, runMode, nodeIds) => {
      set((state) => {
        state.isRunning = true;
        state.executionId = executionId;
        state.runMode = runMode;
        state.output = [];
        state.error = null;
        state.durationMs = null;
        state.exitCode = null;
        const statuses: BlockStatusRecord = {};
        for (const id of nodeIds) {
          statuses[id] = BLOCK_STATUS.PENDING;
        }
        state.blockStatuses = statuses;
      });
    },

    appendOutput: (text, stream) => {
      set((state) => {
        (state.output as OutputLine[]).push({
          text,
          stream,
          timestamp: Date.now(),
        });
      });
    },

    setBlockStatus: (nodeId, status) => {
      set((state) => {
        (state.blockStatuses as BlockStatusRecord)[nodeId] = status;
      });
    },

    completeExecution: (durationMs, exitCode = 0) => {
      set((state) => {
        state.isRunning = false;
        state.durationMs = durationMs;
        state.exitCode = exitCode;
        // A run that ended with an error did not finish its blocks, and nothing says which
        // one stopped it: they get no mark, where a tick would say "done".
        const ended = exitCode === 0 ? BLOCK_STATUS.DONE : BLOCK_STATUS.IDLE;
        for (const id of Object.keys(state.blockStatuses)) {
          const current = state.blockStatuses[id];
          if (current === BLOCK_STATUS.PENDING || current === BLOCK_STATUS.RUNNING) {
            (state.blockStatuses as BlockStatusRecord)[id] = ended;
          }
        }
      });
    },

    failExecution: (error) => {
      set((state) => {
        state.isRunning = false;
        state.error = error;
      });
    },

    stopExecution: () => {
      set((state) => {
        state.isRunning = false;
        state.executionId = null;
      });
    },

    clearOutput: () => {
      set((state) => {
        state.output = [];
        state.error = null;
        state.durationMs = null;
        state.blockStatuses = {};
      });
    },
  })),
);

export { BLOCK_STATUS, RUN_MODE };
export type { BlockStatus, RunMode };
