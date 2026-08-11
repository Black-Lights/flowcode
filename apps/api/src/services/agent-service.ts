// Agent Service — framework-agnostic service for NL pipeline builder sessions.
//
// Manages agent sessions: create, approve/reject plans, cancel sessions.
// Uses real AI provider (Claude) and agentic tools for pipeline generation.
//
// Flow:  startSession() → plan only → user approves → approvePlan() → execute steps

import { EventEmitter } from 'node:events';

import { nanoid } from 'nanoid';

import type { AgentLoopResult, AgentPlan } from '@flowcode/agentic';
import {
  connectPortsTool,
  createCreateBlockTool,
  createKnowledgeBaseTool,
  createKnowledgeStore,
  createPlan,
  disconnectPortsTool,
  executeStep,
  generateCodeTool,
  observe,
  predictDataShapeTool,
  removeBlockTool,
  updateParametersTool,
  validatePipelineTool,
} from '@flowcode/agentic';
import type { AgentContext, AIProvider, Tool, ToolResult } from '@flowcode/types';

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
  loopResult?: AgentLoopResult;
  // Stored for deferred execution after approval
  plan?: AgentPlan;
  tools?: Tool[];
  context?: AgentContext;
  aiProvider?: AIProvider;
}

/** Result from starting a session. */
interface StartSessionResult {
  readonly sessionId: string;
  readonly status: string;
}

// ============================================================
//  AI Provider (lazy-init singleton)
// ============================================================

let _aiProvider: AIProvider | null = null;

const getAIProvider = async (): Promise<AIProvider | null> => {
  if (_aiProvider) return _aiProvider;

  const apiKey = process.env['FLOWCODE_CLAUDE_API_KEY'];
  if (!apiKey) {
    console.warn('[agent-service] No FLOWCODE_CLAUDE_API_KEY set — AI planning disabled');
    return null;
  }

  const { createClaudeProvider } = await import('@flowcode/ai-client/server');
  _aiProvider = createClaudeProvider({
    apiKey,
    model: process.env['FLOWCODE_CLAUDE_MODEL'] || undefined,
  });
  return _aiProvider;
};

// ============================================================
//  Tool Assembly
// ============================================================

const buildTools = (aiProvider: AIProvider | null): Tool[] => {
  const tools: Tool[] = [
    connectPortsTool,
    disconnectPortsTool,
    removeBlockTool,
    updateParametersTool,
    validatePipelineTool,
    predictDataShapeTool,
    generateCodeTool,
  ];

  const knowledgeStore = createKnowledgeStore();
  tools.push(createKnowledgeBaseTool(knowledgeStore));

  if (aiProvider) {
    const blockCache = new Map<string, unknown>();
    tools.push(
      createCreateBlockTool({
        staticModules: new Map(),
        aiService: {
          generateBlock: async (params) => {
            const resp = await aiProvider.generateBlock({
              moduleName: params.moduleName,
              context: { nodes: [], edges: [] } as never,
              language: 'python',
            });
            return resp as unknown;
          },
        },
        cache: {
          get: (key) => blockCache.get(key),
          set: (key, data) => {
            blockCache.set(key, data);
          },
          blockKey: (name, version) => `${name}@${version ?? 'latest'}`,
        },
      }),
    );
  }

  return tools;
};

// ============================================================
//  Active sessions (in-memory for now)
// ============================================================

const activeSessions = new Map<string, AgentSession>();

// ============================================================
//  Service helpers
// ============================================================

const emitSessionEvent = (session: AgentSession, type: string, data: unknown): void => {
  if (session.wsConnected) {
    session.emitter.emit(type, data);
  } else {
    session.eventBuffer.push({ type, data });
  }
};

const drainBuffer = (session: AgentSession): void => {
  session.wsConnected = true;
  for (const evt of session.eventBuffer) {
    session.emitter.emit(evt.type, evt.data);
  }
  session.eventBuffer.length = 0;
};

// ============================================================
//  Step Execution (called after approval)
// ============================================================

const MAX_ITERATIONS = 10;

/**
 * Execute the plan steps sequentially, emitting events as each completes.
 * Called by `approvePlan` after the user approves the generated plan.
 */
const executePlanSteps = async (session: AgentSession): Promise<void> => {
  const { plan, tools, context, aiProvider } = session;
  if (!plan || !tools || !context) return;

  const allToolResults: ToolResult[] = [];
  let iterations = 0;

  try {
    for (const step of plan.steps) {
      if (iterations >= MAX_ITERATIONS) break;
      iterations++;

      // Emit step-starting event
      emitSessionEvent(session, 'agent:step', {
        stepId: step.id,
        toolName: step.toolName,
        status: 'running',
        description: step.description,
      });

      // Execute the step
      const toolResult = await executeStep(step, tools, context);
      allToolResults.push(toolResult);

      // Emit step-completed event
      emitSessionEvent(session, 'agent:step', {
        stepId: step.id,
        toolName: step.toolName,
        status: toolResult.success ? 'completed' : 'failed',
        description: step.description,
        output: toolResult.output,
        error: toolResult.error,
      });

      // Observe the result
      const observation = await observe(toolResult, step, context);
      if (!observation.success && !observation.shouldRetry) {
        // Non-recoverable failure — stop execution
        session.status = 'failed';
        emitSessionEvent(session, 'agent:complete', {
          success: false,
          iterations,
          artifacts: [],
          toolResults: allToolResults,
          finalOutput: toolResult.output,
          error: observation.reason,
          plan,
        });
        return;
      }

      if (!observation.success && observation.shouldRetry && iterations < MAX_ITERATIONS) {
        // Re-plan and continue
        const newPlan = await createPlan(
          `${session.goal} (retry: ${observation.reason})`,
          context,
          tools,
          aiProvider,
        );
        // Replace remaining steps with new plan
        session.plan = newPlan;
        emitSessionEvent(session, 'agent:plan', newPlan);
      }
    }

    // All steps completed
    session.status = 'completed';
    const lastResult =
      allToolResults.length > 0 ? allToolResults[allToolResults.length - 1] : undefined;
    emitSessionEvent(session, 'agent:complete', {
      success: true,
      iterations,
      artifacts: [],
      toolResults: allToolResults,
      finalOutput: lastResult?.output ?? null,
      plan,
    });

    // Cleanup after 60s
    setTimeout(() => {
      activeSessions.delete(session.id);
    }, 60_000);
  } catch (error) {
    session.status = 'failed';
    emitSessionEvent(session, 'agent:complete', {
      success: false,
      iterations,
      artifacts: [],
      toolResults: allToolResults,
      finalOutput: null,
      error: error instanceof Error ? error.message : String(error),
      plan,
    });
  }
};

// ============================================================
//  Service functions
// ============================================================

/**
 * Start a new agent session — PLANNING PHASE ONLY.
 * Creates the plan via AI (or rule-based fallback) and emits it for user review.
 * Execution happens later when `approvePlan()` is called.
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
    eventBuffer: [],
    wsConnected: false,
    status: 'planning',
  };

  activeSessions.set(sessionId, session);

  // Run PLANNING ONLY asynchronously — do NOT execute steps
  void (async () => {
    try {
      const aiProvider = await getAIProvider();
      const tools = buildTools(aiProvider);

      const snapshot = input.graphSnapshot as {
        nodes?: unknown[];
        edges?: unknown[];
      } | null;

      const context: AgentContext = {
        graph: {
          id: sessionId,
          version: '1.0',
          name: 'user-pipeline',
          language: 'python',
          nodes: (snapshot?.nodes ?? []) as AgentContext['graph']['nodes'],
          edges: (snapshot?.edges ?? []) as AgentContext['graph']['edges'],
          metadata: {
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            description: input.goal,
            tags: [],
          },
        },
        artifacts: [],
        userId: input.userId,
        sessionId,
      };

      // Emit initial planning step
      emitSessionEvent(session, 'agent:step', {
        stepId: nanoid(10),
        toolName: 'plan_generation',
        status: 'running',
        description: `Planning: ${input.goal}`,
      });

      // Create plan only (AI-powered if provider is available)
      const plan = await createPlan(input.goal, context, tools, aiProvider ?? undefined);

      // Complete the planning step
      emitSessionEvent(session, 'agent:step', {
        stepId: nanoid(10),
        toolName: 'plan_generation',
        status: 'completed',
        description: `Plan generated for: ${input.goal}`,
      });

      // Emit the plan for user review
      emitSessionEvent(session, 'agent:plan', plan);

      // Store everything on the session for deferred execution
      session.plan = plan;
      session.tools = tools;
      session.context = context;
      session.aiProvider = aiProvider ?? undefined;
      session.status = 'pending-approval';
    } catch (error) {
      session.status = 'failed';
      emitSessionEvent(session, 'agent:complete', {
        success: false,
        iterations: 0,
        artifacts: [],
        error: error instanceof Error ? error.message : String(error),
      });
    }
  })();

  return { sessionId, status: 'planning' };
};

/** Retrieve an active session by ID. */
const getSession = (sessionId: string): AgentSession | undefined => activeSessions.get(sessionId);

/**
 * Approve a plan — triggers EXECUTION PHASE.
 * Steps are executed sequentially and events are streamed via WebSocket.
 */
const approvePlan = (sessionId: string): boolean => {
  const session = activeSessions.get(sessionId);
  if (!session || session.status !== 'pending-approval') return false;

  session.status = 'executing';
  emitSessionEvent(session, 'agent:step', {
    stepId: nanoid(10),
    toolName: 'plan_approval',
    status: 'completed',
    description: 'Plan approved by user',
  });

  // Execute the plan steps asynchronously
  void executePlanSteps(session);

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
