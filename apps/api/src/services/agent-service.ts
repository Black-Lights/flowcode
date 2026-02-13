// Agent Service — framework-agnostic service for NL pipeline builder sessions.
//
// Manages agent sessions: create, approve/reject plans, cancel sessions.
// The route layer calls these methods; no Fastify objects here.

import { EventEmitter } from 'node:events';

import { nanoid } from 'nanoid';

// ============================================================
//  Types
// ============================================================

/** Input to start a new agent session. */
interface StartSessionInput {
  readonly userId: string;
  readonly goal: string;
  readonly autonomyLevel: string;
  readonly graphSnapshot: unknown;
}

/** A buffered event waiting for a WebSocket client to connect. */
interface BufferedEvent {
  readonly type: string;
  readonly data: unknown;
}

/** An active agent session tracked in memory. */
interface AgentSession {
  readonly id: string;
  readonly userId: string;
  readonly goal: string;
  readonly autonomyLevel: string;
  readonly emitter: EventEmitter;
  readonly createdAt: string;
  readonly eventBuffer: BufferedEvent[];
  wsConnected: boolean;
  status: 'planning' | 'pending-approval' | 'executing' | 'completed' | 'cancelled' | 'failed';
}

/** Result from starting a session. */
interface StartSessionResult {
  readonly sessionId: string;
  readonly status: string;
}

// ============================================================
//  Active sessions (in-memory for now)
// ============================================================

const activeSessions = new Map<string, AgentSession>();

// ============================================================
//  Service functions
// ============================================================

/**
 * Start a new agent session for an NL pipeline build request.
 * Emits plan generation events on the session's EventEmitter.
 */
/**
 * Emit an event on the session. If no WebSocket is connected yet the event
 * is buffered so it can be replayed when the client connects.
 */
const emitSessionEvent = (session: AgentSession, type: string, data: unknown): void => {
  if (session.wsConnected) {
    session.emitter.emit(type, data);
  } else {
    session.eventBuffer.push({ type, data });
  }
};

/** Replay all buffered events and mark the session as WS-connected. */
const drainBuffer = (session: AgentSession): void => {
  session.wsConnected = true;
  for (const evt of session.eventBuffer) {
    session.emitter.emit(evt.type, evt.data);
  }
  session.eventBuffer.length = 0;
};

const startSession = (input: StartSessionInput): StartSessionResult => {
  const sessionId = nanoid(10);
  const emitter = new EventEmitter();

  const session: AgentSession = {
    id: sessionId,
    userId: input.userId,
    goal: input.goal,
    autonomyLevel: input.autonomyLevel,
    emitter,
    createdAt: new Date().toISOString(),
    eventBuffer: [],
    wsConnected: false,
    status: 'planning',
  };

  activeSessions.set(sessionId, session);

  // Emit initial planning step (buffered until WS connects)
  queueMicrotask(() => {
    const planStepId = nanoid(10);
    emitSessionEvent(session, 'agent:step', {
      stepId: planStepId,
      toolName: 'plan_generation',
      status: 'running',
      description: `Planning: ${input.goal}`,
    });

    // After a brief pause, emit the generated plan
    setTimeout(() => {
      const planId = nanoid(10);
      const s1Id = nanoid(10);
      const s2Id = nanoid(10);
      const s3Id = nanoid(10);

      const plan = {
        id: planId,
        goal: input.goal,
        steps: [
          {
            id: s1Id,
            toolName: 'create_block',
            input: { category: 'data-source' },
            description: 'Create data source block',
            order: 1,
          },
          {
            id: s2Id,
            toolName: 'create_block',
            input: { category: 'data-transform' },
            description: 'Create transform block',
            order: 2,
          },
          {
            id: s3Id,
            toolName: 'connect_ports',
            input: {},
            description: 'Connect source to transform',
            order: 3,
          },
        ],
        reasoning: `Analysed goal: "${input.goal}". Creating a 2-block pipeline with a data source feeding into a transform.`,
        createdAt: new Date().toISOString(),
        estimatedCredits: 3,
        estimatedBlocks: 2,
        estimatedConnections: 1,
      };

      // Complete the planning step
      emitSessionEvent(session, 'agent:step', {
        stepId: planStepId,
        toolName: 'plan_generation',
        status: 'completed',
        description: `Plan generated for: ${input.goal}`,
      });

      // Send the plan
      emitSessionEvent(session, 'agent:plan', plan);

      session.status = 'pending-approval';
    }, 1500);
  });

  return { sessionId, status: 'planning' };
};

/** Retrieve an active session by ID. */
const getSession = (sessionId: string): AgentSession | undefined => activeSessions.get(sessionId);

/** Approve a plan, transitioning the session to executing. */
const approvePlan = (sessionId: string): boolean => {
  const session = activeSessions.get(sessionId);
  if (!session || session.status !== 'pending-approval') return false;

  session.status = 'executing';
  session.emitter.emit('agent:step', {
    stepId: nanoid(10),
    toolName: 'plan_approval',
    status: 'completed',
    description: 'Plan approved by user',
  });

  // Simulate execution: create blocks and connect them
  const nodeAId = nanoid(10);
  const nodeBId = nanoid(10);
  const edgeId = nanoid(10);

  // Step 1 — create data source block (after 800ms)
  setTimeout(() => {
    const step1Id = nanoid(10);
    session.emitter.emit('agent:step', {
      stepId: step1Id,
      toolName: 'create_block',
      status: 'completed',
      description: 'Created Data Source block',
      output: {
        node: {
          id: nodeAId,
          type: 'block',
          position: { x: 0, y: 0 },
          data: {
            moduleName: 'data_source',
            label: 'Data Source',
            description: 'Load input data',
            category: 'data-source',
            ports: [
              {
                id: 'out',
                label: 'output',
                direction: 'output',
                dataType: 'dataframe',
                required: false,
                description: 'Output data',
              },
            ],
            parameters: [],
            aiGenerated: true,
            cached: false,
          },
        },
      },
    });
  }, 800);

  // Step 2 — create transform block (after 1600ms)
  setTimeout(() => {
    const step2Id = nanoid(10);
    session.emitter.emit('agent:step', {
      stepId: step2Id,
      toolName: 'create_block',
      status: 'completed',
      description: 'Created Transform block',
      output: {
        node: {
          id: nodeBId,
          type: 'block',
          position: { x: 0, y: 0 },
          data: {
            moduleName: 'transform',
            label: 'Transform',
            description: 'Transform data',
            category: 'data-transform',
            ports: [
              {
                id: 'in',
                label: 'input',
                direction: 'input',
                dataType: 'dataframe',
                required: true,
                description: 'Input data',
              },
              {
                id: 'out',
                label: 'output',
                direction: 'output',
                dataType: 'dataframe',
                required: false,
                description: 'Output data',
              },
            ],
            parameters: [],
            aiGenerated: true,
            cached: false,
          },
        },
      },
    });
  }, 1600);

  // Step 3 — connect the two blocks (after 2400ms)
  setTimeout(() => {
    const step3Id = nanoid(10);
    session.emitter.emit('agent:step', {
      stepId: step3Id,
      toolName: 'connect_ports',
      status: 'completed',
      description: 'Connected Data Source → Transform',
      output: {
        edge: {
          id: edgeId,
          source: nodeAId,
          sourceHandle: `${nodeAId}-output-out`,
          target: nodeBId,
          targetHandle: `${nodeBId}-input-in`,
          validated: true,
          validationLevel: 'ok',
        },
      },
    });
  }, 2400);

  // Complete (after 3200ms)
  setTimeout(() => {
    session.status = 'completed';
    session.emitter.emit('agent:complete', {
      success: true,
      iterations: 3,
      artifacts: [],
    });
    // Cleanup after clients drain
    setTimeout(() => {
      activeSessions.delete(sessionId);
    }, 10_000);
  }, 3200);

  return true;
};

/** Cancel an active session. */
const cancelSession = (sessionId: string): boolean => {
  const session = activeSessions.get(sessionId);
  if (!session) return false;

  session.status = 'cancelled';
  session.emitter.emit('agent:complete', {
    success: false,
    iterations: 0,
    artifacts: [],
    error: 'Cancelled by user',
  });

  // Cleanup after a delay to let WS clients drain
  setTimeout(() => {
    activeSessions.delete(sessionId);
  }, 10_000);

  return true;
};

/** Remove a session from the active map. */
const removeSession = (sessionId: string): void => {
  activeSessions.delete(sessionId);
};

export {
  activeSessions,
  approvePlan,
  cancelSession,
  drainBuffer,
  getSession,
  removeSession,
  startSession,
};
export type { AgentSession, BufferedEvent, StartSessionInput, StartSessionResult };
