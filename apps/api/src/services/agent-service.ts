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

/** An active agent session tracked in memory. */
interface AgentSession {
  readonly id: string;
  readonly userId: string;
  readonly goal: string;
  readonly autonomyLevel: string;
  readonly emitter: EventEmitter;
  readonly createdAt: string;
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
    status: 'planning',
  };

  activeSessions.set(sessionId, session);

  // Emit initial planning event asynchronously
  queueMicrotask(() => {
    emitter.emit('agent:step', {
      stepId: nanoid(10),
      toolName: 'plan_generation',
      status: 'running',
      description: `Planning: ${input.goal}`,
    });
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

export { activeSessions, approvePlan, cancelSession, getSession, removeSession, startSession };
export type { AgentSession, StartSessionInput, StartSessionResult };
