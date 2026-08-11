// apps/api/src/routes/agent.test.ts

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { createAIPlan, createPlan, executeStep, matchWorkspaceFiles } from '@flowcode/agentic';
import type { AgentContext, AIProvider, Tool, WorkspaceFile } from '@flowcode/types';

import {
  activeSessions,
  approvePlan,
  cancelSession,
  getSession,
  startSession,
} from '../services/agent-service';

// ============================================================
//  Request Schemas (mirrored from route for validation testing)
// ============================================================

const StartAgentSchema = z.object({
  goal: z.string().min(1).max(2000),
  autonomyLevel: z
    .enum(['full-auto', 'review-plan', 'step-by-step', 'manual-with-suggestions'])
    .default('review-plan'),
  graphSnapshot: z.unknown().optional(),
});

const AgentActionSchema = z.object({
  sessionId: z.string().min(1),
});

// ============================================================
//  Simulated handler logic (mirrors route handlers)
// ============================================================

interface HandlerResult {
  readonly statusCode: number;
  readonly body: {
    success: boolean;
    data?: Record<string, unknown>;
    error?: { code: string; message: string };
  };
}

const handleStartSession = (body: unknown, userId = 'user_123'): HandlerResult => {
  const parsed = StartAgentSchema.safeParse(body);
  if (!parsed.success) {
    return {
      statusCode: 400,
      body: { success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.message } },
    };
  }

  const result = startSession({
    userId,
    goal: parsed.data.goal,
    autonomyLevel: parsed.data.autonomyLevel,
    graphSnapshot: parsed.data.graphSnapshot,
  });

  return {
    statusCode: 200,
    body: { success: true, data: result as unknown as Record<string, unknown> },
  };
};

const handleApprove = (body: unknown): HandlerResult => {
  const parsed = AgentActionSchema.safeParse(body);
  if (!parsed.success) {
    return {
      statusCode: 400,
      body: { success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.message } },
    };
  }

  const approved = approvePlan(parsed.data.sessionId);
  if (!approved) {
    return {
      statusCode: 404,
      body: {
        success: false,
        error: {
          code: 'SESSION_NOT_FOUND',
          message: 'Session not found or not in pending-approval state',
        },
      },
    };
  }

  return { statusCode: 200, body: { success: true, data: { approved: true } } };
};

const handleCancel = (body: unknown): HandlerResult => {
  const parsed = AgentActionSchema.safeParse(body);
  if (!parsed.success) {
    return {
      statusCode: 400,
      body: { success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.message } },
    };
  }

  const cancelled = cancelSession(parsed.data.sessionId);
  if (!cancelled) {
    return {
      statusCode: 404,
      body: {
        success: false,
        error: { code: 'SESSION_NOT_FOUND', message: 'No active session with that ID' },
      },
    };
  }

  return { statusCode: 200, body: { success: true, data: { cancelled: true } } };
};

// ============================================================
//  Tests
// ============================================================

describe('agent routes', () => {
  beforeEach(() => {
    activeSessions.clear();
  });

  // ─── POST /api/v1/agent/run ────────────────────────────

  describe('POST /api/v1/agent/run', () => {
    it('creates a new session with valid input', () => {
      const result = handleStartSession({
        goal: 'Build a sentiment analysis pipeline',
      });

      expect(result.statusCode).toBe(200);
      expect(result.body.success).toBe(true);
      expect(result.body.data?.['sessionId']).toBeTruthy();
      expect(result.body.data?.['status']).toBe('planning');
    });

    it('uses default autonomyLevel when not provided', () => {
      const result = handleStartSession({ goal: 'Build something' });

      expect(result.statusCode).toBe(200);
      const sessionId = result.body.data?.['sessionId'] as string;
      const session = getSession(sessionId);
      expect(session?.autonomyLevel).toBe('review-plan');
    });

    it('rejects empty goal', () => {
      const result = handleStartSession({ goal: '' });

      expect(result.statusCode).toBe(400);
      expect(result.body.success).toBe(false);
      expect(result.body.error?.code).toBe('VALIDATION_ERROR');
    });

    it('rejects missing body', () => {
      const result = handleStartSession(undefined);

      expect(result.statusCode).toBe(400);
      expect(result.body.success).toBe(false);
    });

    it('rejects invalid autonomy level', () => {
      const result = handleStartSession({
        goal: 'Build',
        autonomyLevel: 'invalid-level',
      });

      expect(result.statusCode).toBe(400);
      expect(result.body.success).toBe(false);
    });
  });

  // ─── POST /api/v1/agent/approve ────────────────────────

  describe('POST /api/v1/agent/approve', () => {
    it('returns 404 for non-existent session', () => {
      const result = handleApprove({ sessionId: 'nonexistent' });

      expect(result.statusCode).toBe(404);
      expect(result.body.error?.code).toBe('SESSION_NOT_FOUND');
    });

    it('returns 404 when session is not in pending-approval state', () => {
      // Create a session (starts in 'planning')
      const startResult = handleStartSession({ goal: 'Build' });
      const sessionId = startResult.body.data?.['sessionId'] as string;

      const result = handleApprove({ sessionId });
      expect(result.statusCode).toBe(404);
    });

    it('rejects missing sessionId', () => {
      const result = handleApprove({});

      expect(result.statusCode).toBe(400);
    });
  });

  // ─── POST /api/v1/agent/cancel ─────────────────────────

  describe('POST /api/v1/agent/cancel', () => {
    it('cancels an active session', () => {
      vi.useFakeTimers();

      const startResult = handleStartSession({ goal: 'Build' });
      const sessionId = startResult.body.data?.['sessionId'] as string;

      const result = handleCancel({ sessionId });
      expect(result.statusCode).toBe(200);
      expect(result.body.data?.['cancelled']).toBe(true);

      // Session status should be cancelled
      const session = getSession(sessionId);
      expect(session?.status).toBe('cancelled');

      vi.useRealTimers();
    });

    it('returns 404 for non-existent session', () => {
      const result = handleCancel({ sessionId: 'nonexistent' });

      expect(result.statusCode).toBe(404);
    });

    it('rejects missing sessionId', () => {
      const result = handleCancel({});

      expect(result.statusCode).toBe(400);
    });
  });

  // ─── Agent Service ─────────────────────────────────────

  describe('agent-service', () => {
    it('startSession generates a session with nanoid', () => {
      const result = startSession({
        userId: 'u1',
        goal: 'Build ML pipeline',
        autonomyLevel: 'review-plan',
        graphSnapshot: null,
      });

      expect(result.sessionId).toHaveLength(10);
      expect(result.status).toBe('planning');
      expect(getSession(result.sessionId)).toBeDefined();
    });

    it('getSession returns undefined for unknown ID', () => {
      expect(getSession('nonexistent')).toBeUndefined();
    });

    it('cancelSession emits agent:complete event', () => {
      vi.useFakeTimers();

      const result = startSession({
        userId: 'u1',
        goal: 'Build',
        autonomyLevel: 'full-auto',
        graphSnapshot: null,
      });

      const onComplete = vi.fn();
      const session = getSession(result.sessionId);
      session?.emitter.on('agent:complete', onComplete);

      cancelSession(result.sessionId);

      expect(onComplete).toHaveBeenCalledWith(
        expect.objectContaining({ success: false, error: 'Cancelled by user' }),
      );

      vi.useRealTimers();
    });
  });
});
// ============================================================
//  Integration Tests — NL → Plan → Execute → Result
// ============================================================

const makeContext = (): AgentContext => ({
  graph: {
    id: 'g1',
    version: '1.0',
    name: 'test',
    language: 'python',
    nodes: [],
    edges: [],
    metadata: {
      createdAt: '2024-01-01T00:00:00Z',
      updatedAt: '2024-01-01T00:00:00Z',
      description: '',
      tags: [],
    },
  },
  artifacts: [],
  userId: 'u1',
  sessionId: 's1',
});

const makeTool = (name: string, executeFn?: Tool['execute']): Tool => ({
  name,
  description: `Tool: ${name}`,
  inputSchema: z.object({}),
  outputSchema: z.object({}),
  execute: executeFn ?? (() => Promise.resolve({ success: true })),
});

const makeMockAIProvider = (response: unknown): AIProvider => ({
  id: 'mock',
  name: 'Mock Provider',
  tier: 'cloud',
  costPerToken: 0,
  generateBlock: vi.fn(),
  validateConnection: vi.fn(),
  generatePipeline: vi.fn().mockResolvedValue(response),
  analyzePipeline: vi.fn(),
  generateCode: vi.fn(),
});

const makeFile = (id: string, originalName: string): WorkspaceFile => ({
  id,
  userId: 'u1',
  filename: `${id}_${originalName}`,
  originalName,
  mimeType: 'text/csv',
  sizeBytes: 1024,
  s3Key: `uploads/${id}/${originalName}`,
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
});

describe('NL → Plan → Execute integration', () => {
  beforeEach(() => {
    activeSessions.clear();
  });

  it('full flow: NL text → plan → execution → blocks created', async () => {
    // 1. Start session
    const sessionResult = startSession({
      userId: 'u1',
      goal: 'Load CSV and train random forest',
      autonomyLevel: 'review-plan',
      graphSnapshot: null,
    });
    expect(sessionResult.status).toBe('planning');

    // 2. Create plan (rule-based won't match, so AI path needed)
    const aiResponse = {
      goal: 'Load CSV and train random forest',
      reasoning: 'Load data, then train model',
      steps: [
        {
          toolName: 'create_block',
          input: { moduleName: 'pandas.read_csv' },
          description: 'Create CSV reader block',
        },
        {
          toolName: 'create_block',
          input: { moduleName: 'sklearn.ensemble.RandomForestClassifier' },
          description: 'Create Random Forest block',
        },
        {
          toolName: 'connect_ports',
          input: { sourceNodeId: 'n1', targetNodeId: 'n2' },
          description: 'Wire data to model',
        },
      ],
      estimatedCredits: 3,
      estimatedBlocks: 2,
      estimatedConnections: 1,
    };

    const provider = makeMockAIProvider(aiResponse);
    const tools = [makeTool('create_block'), makeTool('connect_ports')];
    const plan = await createAIPlan(
      'Load CSV and train random forest',
      makeContext(),
      tools,
      provider,
    );

    expect(plan.steps).toHaveLength(3);
    expect(plan.estimatedBlocks).toBe(2);
    expect(plan.estimatedConnections).toBe(1);

    // 3. Approve the plan
    const session = getSession(sessionResult.sessionId);
    if (session) session.status = 'pending-approval';
    const approved = approvePlan(sessionResult.sessionId);
    expect(approved).toBe(true);
    expect(['executing', 'completed']).toContain(session?.status);

    // 4. Execute each step
    const results = [];
    for (const step of plan.steps) {
      const result = await executeStep(step, tools, makeContext());
      results.push(result);
    }

    expect(results).toHaveLength(3);
    expect(results.every((r) => r.success)).toBe(true);
  });

  it('cancel during execution stops the session', () => {
    vi.useFakeTimers();

    const sessionResult = startSession({
      userId: 'u1',
      goal: 'Build pipeline',
      autonomyLevel: 'review-plan',
      graphSnapshot: null,
    });

    const onComplete = vi.fn();
    const session = getSession(sessionResult.sessionId);
    session?.emitter.on('agent:complete', onComplete);

    // Cancel before execution starts
    const cancelled = cancelSession(sessionResult.sessionId);
    expect(cancelled).toBe(true);
    expect(session?.status).toBe('cancelled');
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, error: 'Cancelled by user' }),
    );

    vi.useRealTimers();
  });

  it('complex pipeline (5+ blocks) produces valid plan', async () => {
    const aiResponse = {
      goal: 'Load CSV, clean data, encode categoricals, train model, evaluate',
      reasoning: 'Full ML pipeline',
      steps: [
        { toolName: 'create_block', input: { moduleName: 'pandas.read_csv' }, description: 'Load' },
        { toolName: 'create_block', input: { moduleName: 'data.dropna' }, description: 'Clean' },
        {
          toolName: 'create_block',
          input: { moduleName: 'sklearn.preprocessing.LabelEncoder' },
          description: 'Encode',
        },
        {
          toolName: 'create_block',
          input: { moduleName: 'sklearn.ensemble.RandomForestClassifier' },
          description: 'Train',
        },
        {
          toolName: 'create_block',
          input: { moduleName: 'sklearn.metrics.accuracy_score' },
          description: 'Evaluate',
        },
        {
          toolName: 'connect_ports',
          input: { sourceNodeId: 'n1', targetNodeId: 'n2' },
          description: 'Connect 1→2',
        },
        {
          toolName: 'connect_ports',
          input: { sourceNodeId: 'n2', targetNodeId: 'n3' },
          description: 'Connect 2→3',
        },
        {
          toolName: 'connect_ports',
          input: { sourceNodeId: 'n3', targetNodeId: 'n4' },
          description: 'Connect 3→4',
        },
        {
          toolName: 'connect_ports',
          input: { sourceNodeId: 'n4', targetNodeId: 'n5' },
          description: 'Connect 4→5',
        },
      ],
      estimatedCredits: 5,
      estimatedBlocks: 5,
      estimatedConnections: 4,
    };

    const provider = makeMockAIProvider(aiResponse);
    const tools = [makeTool('create_block'), makeTool('connect_ports')];
    const plan = await createAIPlan(
      'Load CSV, clean data, encode categoricals, train model, evaluate',
      makeContext(),
      tools,
      provider,
    );

    expect(plan.steps).toHaveLength(9);
    expect(plan.estimatedBlocks).toBe(5);
    expect(plan.estimatedConnections).toBe(4);

    // All steps should execute successfully
    const results = [];
    for (const step of plan.steps) {
      results.push(await executeStep(step, tools, makeContext()));
    }
    expect(results.every((r) => r.success)).toBe(true);
  });

  it('workspace file reference wired into Data Source block', async () => {
    const files = [makeFile('f1', 'sales_data.csv')];

    const contextWithFiles = {
      ...makeContext(),
      workspaceFiles: files,
    };

    // File matching identifies the file
    const matches = matchWorkspaceFiles('load my sales data', files);
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(matches[0]?.file.id).toBe('f1');

    // AI planner would include file reference in the plan
    const aiResponse = {
      goal: 'load my sales data',
      reasoning: 'Matched sales_data.csv from workspace',
      steps: [
        {
          toolName: 'create_block',
          input: { moduleName: 'pandas.read_csv', fileId: 'f1', fileName: 'sales_data.csv' },
          description: 'Create CSV loader for sales_data.csv',
        },
      ],
      estimatedCredits: 1,
      estimatedBlocks: 1,
      estimatedConnections: 0,
    };

    const provider = makeMockAIProvider(aiResponse);
    const plan = await createAIPlan(
      'load my sales data',
      contextWithFiles,
      [makeTool('create_block')],
      provider,
    );

    // Plan step should include the file reference
    expect(plan.steps[0]?.input).toHaveProperty('fileId', 'f1');
    expect(plan.steps[0]?.input).toHaveProperty('fileName', 'sales_data.csv');
  });

  it('AI failure surfaces as expected error', async () => {
    const failingProvider = makeMockAIProvider({ garbage: true });

    await expect(
      createAIPlan('Build something', makeContext(), [makeTool('create_block')], failingProvider),
    ).rejects.toThrow();
  });

  it('tool failure returns unsuccessful result', async () => {
    const failingTool = makeTool('create_block', () => {
      throw new Error('Tool execution failed');
    });

    const step = {
      id: 'step1',
      toolName: 'create_block',
      input: { moduleName: 'pandas.read_csv' },
      description: 'Create block',
      order: 0,
    };

    const result = await executeStep(step, [failingTool], makeContext());
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });

  it('missing tool returns unsuccessful result', async () => {
    const step = {
      id: 'step1',
      toolName: 'nonexistent_tool',
      input: {},
      description: 'Do something',
      order: 0,
    };

    const result = await executeStep(step, [makeTool('create_block')], makeContext());
    expect(result.success).toBe(false);
    expect(result.error).toContain('Tool not found');
  });

  it('hybrid planner prefers rules over AI for known patterns', async () => {
    const aiProvider = makeMockAIProvider({});
    const plan = await createPlan(
      'generate block for pandas.read_csv',
      makeContext(),
      [makeTool('create_block')],
      aiProvider,
    );

    // Should use rule-based (no AI call), and generate 1 step
    expect(plan.steps).toHaveLength(1);
    expect(plan.steps[0]?.toolName).toBe('create_block');
    expect(plan.estimatedCredits).toBe(0); // Rule-based = free
  });

  it('session lifecycle: start → plan → approve → execute → complete', () => {
    vi.useFakeTimers();

    // 1. Start
    const { sessionId } = startSession({
      userId: 'u1',
      goal: 'Build ML pipeline',
      autonomyLevel: 'review-plan',
      graphSnapshot: null,
    });

    let session = getSession(sessionId);
    expect(session?.status).toBe('planning');

    // 2. Transition to pending-approval (simulating plan generation)
    if (session) session.status = 'pending-approval';
    expect(session?.status).toBe('pending-approval');

    // 3. Approve
    const approved = approvePlan(sessionId);
    expect(approved).toBe(true);

    session = getSession(sessionId);
    expect(['executing', 'completed']).toContain(session?.status);

    // 4. Complete (simulated)
    if (session) session.status = 'completed';
    expect(session?.status).toBe('completed');

    vi.useRealTimers();
  });

  it('multiple concurrent sessions are isolated', () => {
    const result1 = startSession({
      userId: 'u1',
      goal: 'Pipeline A',
      autonomyLevel: 'review-plan',
      graphSnapshot: null,
    });

    const result2 = startSession({
      userId: 'u1',
      goal: 'Pipeline B',
      autonomyLevel: 'full-auto',
      graphSnapshot: null,
    });

    expect(result1.sessionId).not.toBe(result2.sessionId);

    const session1 = getSession(result1.sessionId);
    const session2 = getSession(result2.sessionId);

    expect(session1?.goal).toBe('Pipeline A');
    expect(session2?.goal).toBe('Pipeline B');
    expect(session1?.autonomyLevel).toBe('review-plan');
    expect(session2?.autonomyLevel).toBe('full-auto');
  });
});
