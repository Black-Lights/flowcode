// /api/v1/execute routes — execution API + WebSocket streaming

import { EventEmitter } from 'node:events';

import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';

import { transpileGraph } from '@flowcode/code-gen';
import type { FlowGraph } from '@flowcode/types';
import { FlowGraphSchema } from '@flowcode/types';

import type {
    DataFile,
    ExecutionCompleteEvent,
    ExecutionErrorEvent,
    ExecutionOutputEvent,
} from '../services/execution-service';
import { executePipeline, stopExecution } from '../services/execution-service';
import type { FileService } from '../services/file-service';

// ============================================================
//  Active executions tracked by ID (for WS + stop)
// ============================================================

/** Buffered event from the execution emitter. */
interface BufferedEvent {
  readonly event: 'output' | 'error' | 'complete';
  readonly data: ExecutionOutputEvent | ExecutionErrorEvent | ExecutionCompleteEvent;
}

interface ActiveExecution {
  readonly emitter: EventEmitter;
  /** Events buffered before a WebSocket client attaches. */
  readonly buffer: BufferedEvent[];
  /** Whether a WebSocket client has attached and drained the buffer. */
  drained: boolean;
}

const activeExecutions = new Map<string, ActiveExecution>();

// ============================================================
//  Helpers
// ============================================================

/** Extracts workspace file references from graph node parameters. */
const extractDataFilePaths = (graph: FlowGraph): string[] => {
  const paths: string[] = [];
  for (const node of graph.nodes) {
    for (const param of node.data.parameters) {
      if (
        typeof param.value === 'string' &&
        param.value.startsWith('/workspace/data/')
      ) {
        paths.push(param.value);
      }
    }
    // Also check input port defaultValues
    for (const port of node.data.ports) {
      if (
        port.direction === 'input' &&
        typeof port.defaultValue === 'string' &&
        port.defaultValue.startsWith('/workspace/data/')
      ) {
        paths.push(port.defaultValue);
      }
    }
  }
  return [...new Set(paths)];
};

/** Downloads workspace files referenced in the graph from S3. */
const downloadDataFiles = async (
  userId: string,
  graph: FlowGraph,
  fileService: FileService,
): Promise<DataFile[]> => {
  const dataPaths = extractDataFilePaths(graph);
  if (dataPaths.length === 0) return [];

  // Get user's file list to match filenames
  const userFiles = await fileService.list(userId);
  const dataFiles: DataFile[] = [];

  for (const dataPath of dataPaths) {
    const filename = dataPath.replace('/workspace/data/', '');
    const wsFile = userFiles.find((f) => f.originalName === filename);
    if (wsFile) {
      try {
        const { data } = await fileService.download(userId, wsFile.id);
        dataFiles.push({ filename, data });
      } catch {
        // Non-critical: file might have been deleted
      }
    }
  }

  return dataFiles;
};

// ============================================================
//  Route registration
// ============================================================

export const registerExecutionRoutes = (
  app: FastifyInstance,
  fileService: FileService,
): void => {
  // ── POST /api/v1/execute — Start pipeline execution ──────────
  app.post('/api/v1/execute', {
    handler: async (request, reply) => {
      const user = (request as unknown as { user?: { id: string } }).user;
      const userId = user?.id ?? 'anonymous';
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

      // Download workspace data files referenced in the graph
      let dataFiles: DataFile[] = [];
      try {
        dataFiles = await downloadDataFiles(userId, graph, fileService);
      } catch {
        // Non-critical — execution may still work without data files
        request.log.warn('Failed to download some workspace data files');
      }

      // Start execution (non-blocking — result delivered via WebSocket)
      const executionPromise = executePipeline(transpiled.code, transpiled.requirements, emitter, {}, dataFiles);

      // Wait briefly for the 'start' event so we know the executionId
      const executionId = await new Promise<string | null>((resolve) => {
        const timeout = setTimeout(() => {
          resolve(null);
        }, 5_000);

        emitter.once('start', (data: { executionId: string }) => {
          clearTimeout(timeout);

          // Register with event buffer — WS may not be connected yet
          const execution: ActiveExecution = { emitter, buffer: [], drained: false };
          activeExecutions.set(data.executionId, execution);

          // Buffer events until a WebSocket client drains them
          const bufferOutput = (evt: ExecutionOutputEvent): void => {
            if (!execution.drained) execution.buffer.push({ event: 'output', data: evt });
          };
          const bufferError = (evt: ExecutionErrorEvent): void => {
            if (!execution.drained) execution.buffer.push({ event: 'error', data: evt });
          };
          const bufferComplete = (evt: ExecutionCompleteEvent): void => {
            if (!execution.drained) execution.buffer.push({ event: 'complete', data: evt });
          };

          emitter.on('output', bufferOutput);
          emitter.on('error', bufferError);
          emitter.on('complete', bufferComplete);

          resolve(data.executionId);
        });
      });

      // Cleanup active map when execution finishes (delayed to allow WS drain)
      executionPromise
        .then((result) => {
          // Keep the entry alive for 30s so late-connecting WS clients can drain
          setTimeout(() => {
            activeExecutions.delete(result.executionId);
          }, 30_000);
        })
        .catch(() => {
          /* errors already handled via emitter */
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

    // Drain buffered events that arrived before this WS connected
    execution.drained = true;
    for (const buffered of execution.buffer) {
      if (buffered.event === 'output') onOutput(buffered.data as ExecutionOutputEvent);
      else if (buffered.event === 'error') onError(buffered.data as ExecutionErrorEvent);
      else if (buffered.event === 'complete') onComplete(buffered.data as ExecutionCompleteEvent);
    }
    execution.buffer.length = 0;

    // Attach live listeners for future events
    emitter.on('output', onOutput);
    emitter.on('error', onError);
    emitter.on('complete', onComplete);

    socket.on('close', cleanup);
  });
};
