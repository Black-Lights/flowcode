// /api/v1/execute routes — execution API + WebSocket streaming

import { EventEmitter } from 'node:events';

import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';

import { transpileGraph } from '@flowcode/code-gen';
import type { FlowGraph } from '@flowcode/types';
import { FlowGraphSchema } from '@flowcode/types';

import type {
  ExecutionCompleteEvent,
  ExecutionErrorEvent,
  ExecutionOutputEvent,
} from '../services/execution-service';
import { executePipeline, stopExecution } from '../services/execution-service';

// ============================================================
//  Active executions tracked by ID (for WS + stop)
// ============================================================

interface ActiveExecution {
  readonly emitter: EventEmitter;
}

const activeExecutions = new Map<string, ActiveExecution>();

// ============================================================
//  Route registration
// ============================================================

export const registerExecutionRoutes = (app: FastifyInstance): void => {
  // ── POST /api/v1/execute — Start pipeline execution ──────────
  app.post('/api/v1/execute', {
    handler: async (request, reply) => {
      const body = request.body as { graph: unknown } | undefined;
      if (!body || !('graph' in body)) {
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Request body must contain "graph"' },
        });
      }

      const parsed = FlowGraphSchema.safeParse(body.graph);
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID_GRAPH', message: parsed.error.message },
        });
      }

      // Transpile the graph to Python code
      const graph = parsed.data as unknown as FlowGraph;
      const transpiled = transpileGraph(graph);
      const emitter = new EventEmitter();

      // Start execution (non-blocking — result delivered via WebSocket)
      const executionPromise = executePipeline(transpiled.code, transpiled.requirements, emitter);

      // Cleanup active map when execution finishes
      executionPromise
        .then((result) => {
          activeExecutions.delete(result.executionId);
        })
        .catch(() => {
          /* errors already handled via emitter */
        });

      // Wait briefly for the 'start' event so we know the executionId
      const executionId = await new Promise<string | null>((resolve) => {
        const timeout = setTimeout(() => {
          resolve(null);
        }, 5_000);

        emitter.once('start', (data: { executionId: string }) => {
          clearTimeout(timeout);
          activeExecutions.set(data.executionId, { emitter });
          resolve(data.executionId);
        });
      });

      if (!executionId) {
        return reply.status(500).send({
          success: false,
          error: { code: 'EXECUTION_START_FAILED', message: 'Execution did not start in time' },
        });
      }

      return reply.send({
        success: true,
        data: {
          executionId,
          code: transpiled.code,
          blockMappings: transpiled.blockMappings,
        },
      });
    },
  });

  // ── POST /api/v1/execute/stop — Stop a running execution ────
  app.post('/api/v1/execute/stop', {
    handler: async (request, reply) => {
      const body = request.body as { executionId: string } | undefined;
      if (!body || !body.executionId) {
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Request body must contain "executionId"' },
        });
      }

      const stopped = await stopExecution(body.executionId);
      if (!stopped) {
        return reply.status(404).send({
          success: false,
          error: {
            code: 'EXECUTION_NOT_FOUND',
            message: 'No active execution with that ID',
          },
        });
      }

      activeExecutions.delete(body.executionId);

      return reply.send({
        success: true,
        data: { executionId: body.executionId, stopped: true },
      });
    },
  });

  // ── GET /api/v1/execute/stream (WebSocket) ──────────────────
  app.get('/api/v1/execute/stream', { websocket: true }, (socket: WebSocket, request) => {
    const query = request.query as { executionId?: string };
    if (!query.executionId) {
      socket.send(JSON.stringify({ type: 'error', message: 'Missing executionId query param' }));
      socket.close();
      return;
    }

    const execution = activeExecutions.get(query.executionId);
    if (!execution) {
      socket.send(JSON.stringify({ type: 'error', message: 'Execution not found' }));
      socket.close();
      return;
    }

    const { emitter } = execution;

    const onOutput = (data: ExecutionOutputEvent): void => {
      socket.send(JSON.stringify({ type: 'execution:output', ...data }));
    };

    const onError = (data: ExecutionErrorEvent): void => {
      socket.send(JSON.stringify({ type: 'execution:error', ...data }));
    };

    const onComplete = (data: ExecutionCompleteEvent): void => {
      socket.send(JSON.stringify({ type: 'execution:complete', ...data }));
      cleanup();
      socket.close();
    };

    const cleanup = (): void => {
      emitter.off('output', onOutput);
      emitter.off('error', onError);
      emitter.off('complete', onComplete);
    };

    emitter.on('output', onOutput);
    emitter.on('error', onError);
    emitter.on('complete', onComplete);

    socket.on('close', cleanup);
  });
};
