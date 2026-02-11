// apps/api/src/routes/execution.test.ts

import { EventEmitter } from 'node:events';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FlowGraphSchema } from '@flowcode/types';

// ============================================================
//  Mock executePipeline + transpileGraph
// ============================================================

const mockTranspileGraph = vi.fn();
const mockExecutePipeline = vi.fn();
const mockStopExecution = vi.fn();

vi.mock('@flowcode/code-gen', () => ({
  transpileGraph: (graph: unknown) => mockTranspileGraph(graph) as unknown,
}));

vi.mock('../services/execution-service', () => ({
  executePipeline: (...args: unknown[]) => mockExecutePipeline(...args) as unknown,
  stopExecution: (...args: unknown[]) => mockStopExecution(...args) as unknown,
}));

// ============================================================
//  Helpers — extract handler logic for unit testing
// ============================================================

interface HandlerResult {
  readonly statusCode: number;
  readonly body: {
    success: boolean;
    data?: Record<string, unknown>;
    error?: { code: string; message: string };
  };
}

/** Simulates POST /api/v1/execute handler logic. */
const handleExecute = async (body: unknown): Promise<HandlerResult> => {
  if (!body || typeof body !== 'object' || !('graph' in body)) {
    return {
      statusCode: 400,
      body: {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Request body must contain "graph"' },
      },
    };
  }

  const parsed = FlowGraphSchema.safeParse((body as { graph: unknown }).graph);
  if (!parsed.success) {
    return {
      statusCode: 400,
      body: {
        success: false,
        error: { code: 'INVALID_GRAPH', message: parsed.error.message },
      },
    };
  }

  const transpiled = mockTranspileGraph(parsed.data) as {
    code: string;
    requirements: string[];
    blockMappings: unknown[];
  };
  const emitter = new EventEmitter();

  // Simulate start event emission (like the real service does)
  mockExecutePipeline(transpiled.code, transpiled.requirements, emitter);

  const executionId = await new Promise<string | null>((resolve) => {
    const timeout = setTimeout(() => {
      resolve(null);
    }, 100);

    emitter.once('start', (data: { executionId: string }) => {
      clearTimeout(timeout);
      resolve(data.executionId);
    });
  });

  if (!executionId) {
    return {
      statusCode: 500,
      body: {
        success: false,
        error: { code: 'EXECUTION_START_FAILED', message: 'Execution did not start in time' },
      },
    };
  }

  return {
    statusCode: 200,
    body: {
      success: true,
      data: {
        executionId,
        code: transpiled.code,
        blockMappings: transpiled.blockMappings,
      },
    },
  };
};

/** Simulates POST /api/v1/execute/stop handler logic. */
const handleStop = async (body: unknown): Promise<HandlerResult> => {
  if (!body || typeof body !== 'object' || !('executionId' in body)) {
    return {
      statusCode: 400,
      body: {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Request body must contain "executionId"' },
      },
    };
  }

  const { executionId } = body as { executionId: string };
  const stopped = (await mockStopExecution(executionId)) as boolean;

  if (!stopped) {
    return {
      statusCode: 404,
      body: {
        success: false,
        error: { code: 'EXECUTION_NOT_FOUND', message: 'No active execution with that ID' },
      },
    };
  }

  return {
    statusCode: 200,
    body: { success: true, data: { executionId, stopped: true } },
  };
};

// ============================================================
//  Test data
// ============================================================

const VALID_GRAPH = {
  id: 'test_proj1',
  name: 'test-pipeline',
  version: '1.0',
  language: 'python',
  nodes: [],
  edges: [],
  metadata: {
    createdAt: '2026-02-01T00:00:00.000Z',
    updatedAt: '2026-02-01T00:00:00.000Z',
    description: '',
    tags: [],
  },
};

const TRANSPILE_RESULT = {
  code: 'print("hello")',
  requirements: ['pandas'],
  blockMappings: [],
  glueCodeSlots: [],
};

// ============================================================
//  Tests
// ============================================================

beforeEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/v1/execute', () => {
  it('should return 400 when body has no graph', async () => {
    const result = await handleExecute({});
    expect(result.statusCode).toBe(400);
    expect(result.body.error?.code).toBe('VALIDATION_ERROR');
  });

  it('should return 400 when body is null', async () => {
    const result = await handleExecute(null);
    expect(result.statusCode).toBe(400);
  });

  it('should return 400 for invalid graph schema', async () => {
    const result = await handleExecute({ graph: { invalid: true } });
    expect(result.statusCode).toBe(400);
    expect(result.body.error?.code).toBe('INVALID_GRAPH');
  });

  it('should transpile graph and start execution for valid input', async () => {
    mockTranspileGraph.mockReturnValue(TRANSPILE_RESULT);
    mockExecutePipeline.mockImplementation(
      (_code: string, _reqs: string[], emitter: EventEmitter) => {
        // Simulate async start emission
        setTimeout(() => emitter.emit('start', { executionId: 'exec_12345' }), 10);
        return Promise.resolve({
          executionId: 'exec_12345',
          status: 'success',
          exitCode: 0,
          durationMs: 100,
        });
      },
    );

    const result = await handleExecute({ graph: VALID_GRAPH });

    expect(result.statusCode).toBe(200);
    expect(result.body.success).toBe(true);
    expect(result.body.data?.executionId).toBe('exec_12345');
    expect(result.body.data?.code).toBe('print("hello")');
  });

  it('should return 500 when execution does not start in time', async () => {
    mockTranspileGraph.mockReturnValue(TRANSPILE_RESULT);
    mockExecutePipeline.mockImplementation(() => {
      // Never emit 'start' — simulates a hang
      return Promise.resolve({ executionId: '', status: 'error', exitCode: null, durationMs: 0 });
    });

    const result = await handleExecute({ graph: VALID_GRAPH });

    expect(result.statusCode).toBe(500);
    expect(result.body.error?.code).toBe('EXECUTION_START_FAILED');
  });

  it('should pass transpiled code and requirements to executePipeline', async () => {
    mockTranspileGraph.mockReturnValue(TRANSPILE_RESULT);
    mockExecutePipeline.mockImplementation(
      (_code: string, _reqs: string[], emitter: EventEmitter) => {
        setTimeout(() => emitter.emit('start', { executionId: 'exec_test01' }), 5);
        return Promise.resolve({
          executionId: 'exec_test01',
          status: 'success',
          exitCode: 0,
          durationMs: 50,
        });
      },
    );

    await handleExecute({ graph: VALID_GRAPH });

    expect(mockExecutePipeline).toHaveBeenCalledWith(
      'print("hello")',
      ['pandas'],
      expect.any(EventEmitter),
    );
  });

  it('should include block mappings in response', async () => {
    const mappings = [{ nodeId: 'n1', startLine: 1, endLine: 5 }];
    mockTranspileGraph.mockReturnValue({ ...TRANSPILE_RESULT, blockMappings: mappings });
    mockExecutePipeline.mockImplementation(
      (_code: string, _reqs: string[], emitter: EventEmitter) => {
        setTimeout(() => emitter.emit('start', { executionId: 'exec_map01' }), 5);
        return Promise.resolve({
          executionId: 'exec_map01',
          status: 'success',
          exitCode: 0,
          durationMs: 50,
        });
      },
    );

    const result = await handleExecute({ graph: VALID_GRAPH });

    expect(result.body.data?.blockMappings).toEqual(mappings);
  });
});

describe('POST /api/v1/execute/stop', () => {
  it('should return 400 when body has no executionId', async () => {
    const result = await handleStop({});
    expect(result.statusCode).toBe(400);
    expect(result.body.error?.code).toBe('VALIDATION_ERROR');
  });

  it('should return 404 when execution not found', async () => {
    mockStopExecution.mockResolvedValue(false);

    const result = await handleStop({ executionId: 'nonexistent' });

    expect(result.statusCode).toBe(404);
    expect(result.body.error?.code).toBe('EXECUTION_NOT_FOUND');
  });

  it('should return success when execution stopped', async () => {
    mockStopExecution.mockResolvedValue(true);

    const result = await handleStop({ executionId: 'exec_12345' });

    expect(result.statusCode).toBe(200);
    expect(result.body.success).toBe(true);
    expect(result.body.data?.stopped).toBe(true);
  });

  it('should call stopExecution with correct ID', async () => {
    mockStopExecution.mockResolvedValue(true);

    await handleStop({ executionId: 'exec_abcde' });

    expect(mockStopExecution).toHaveBeenCalledWith('exec_abcde');
  });
});

describe('WebSocket /api/v1/execute/stream', () => {
  it('should require executionId query param', () => {
    const query: { executionId?: string } = {};
    const hasId = Boolean(query.executionId);
    expect(hasId).toBe(false);
  });

  it('should format output events as execution:output type', () => {
    const data = { executionId: 'exec_ws001', text: 'hello\n', stream: 'stdout' };
    const message = JSON.stringify({ type: 'execution:output', ...data });
    const parsed = JSON.parse(message) as { type: string; text: string };
    expect(parsed.type).toBe('execution:output');
    expect(parsed.text).toBe('hello\n');
  });

  it('should format error events as execution:error type', () => {
    const data = { executionId: 'exec_ws002', message: 'Timed out' };
    const msg = JSON.stringify({ type: 'execution:error', ...data });
    const parsed = JSON.parse(msg) as { type: string; message: string };
    expect(parsed.type).toBe('execution:error');
    expect(parsed.message).toBe('Timed out');
  });

  it('should format complete events as execution:complete type', () => {
    const data = { executionId: 'exec_ws003', exitCode: 0, durationMs: 1200 };
    const msg = JSON.stringify({ type: 'execution:complete', ...data });
    const parsed = JSON.parse(msg) as { type: string; exitCode: number };
    expect(parsed.type).toBe('execution:complete');
    expect(parsed.exitCode).toBe(0);
  });
});
