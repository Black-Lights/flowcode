import { useCallback, useRef } from 'react';

import type { FlowGraph } from '@flowcode/types';

import { useCanvasStore } from '../stores/canvas-store';
import type { RunMode } from '../stores/execution-store';
import { useExecutionStore } from '../stores/execution-store';
import { useProjectStore } from '../stores/project-store';

// ============================================================
//  Types
// ============================================================

interface UseExecutionReturn {
  readonly isRunning: boolean;
  readonly runPipeline: (mode: RunMode) => void;
  readonly stopPipeline: () => void;
}

// ============================================================
//  Hook
// ============================================================

/**
 * Connects the execution store to the backend API + WebSocket.
 *
 * @returns Helpers to run/stop the pipeline and the running state.
 */
export const useExecution = (): UseExecutionReturn => {
  const isRunning = useExecutionStore((s) => s.isRunning);
  const startExecution = useExecutionStore((s) => s.startExecution);
  const appendOutput = useExecutionStore((s) => s.appendOutput);
  const completeExecution = useExecutionStore((s) => s.completeExecution);
  const failExecution = useExecutionStore((s) => s.failExecution);
  const stopExecution = useExecutionStore((s) => s.stopExecution);

  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
  const projectId = useProjectStore((s) => s.projectId);
  const projectName = useProjectStore((s) => s.projectName);

  const wsRef = useRef<WebSocket | null>(null);

  const runPipeline = useCallback(
    (mode: RunMode) => {
      if (isRunning) return;
      if (nodes.length === 0) return;

      // Build the graph
      const graph: FlowGraph = {
        id: projectId,
        version: '1.0',
        name: projectName,
        language: 'python',
        nodes,
        edges,
        metadata: {
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          description: '',
          tags: [],
        },
      };

      // Determine which node IDs are in scope
      const nodeIds = mode === 'selected' ? selectedNodeIds : nodes.map((n) => n.id);

      // POST to start execution
      void (async () => {
        try {
          const response = await fetch('/api/v1/execute', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ graph }),
          });

          // Guard against empty / non-JSON responses
          const text = await response.text();
          if (!text) {
            failExecution('Server returned an empty response — is the API running?');
            return;
          }

          let result: {
            success: boolean;
            data?: { executionId: string };
            error?: { code: string; message: string };
          };
          try {
            result = JSON.parse(text) as typeof result;
          } catch {
            failExecution(`Server error (${String(response.status)}): ${text.slice(0, 200)}`);
            return;
          }

          if (!result.success || !result.data) {
            failExecution(result.error?.message ?? 'Execution failed to start');
            return;
          }

          const { executionId } = result.data;
          startExecution(executionId, mode, nodeIds);

          // Connect WebSocket for streaming output
          const wsProto = window.location.protocol === 'https:' ? 'wss' : 'ws';
          const ws = new WebSocket(
            `${wsProto}://${window.location.host}/api/v1/execute/stream?executionId=${executionId}`,
          );
          wsRef.current = ws;

          ws.onmessage = (event) => {
            try {
              const msg = JSON.parse(event.data as string) as {
                type: string;
                text?: string;
                stream?: 'stdout' | 'stderr';
                exitCode?: number;
                durationMs?: number;
                error?: string;
              };

              if (msg.type === 'execution:output' && msg.text) {
                appendOutput(msg.text, msg.stream ?? 'stdout');
              } else if (msg.type === 'execution:error' && msg.error) {
                failExecution(msg.error);
              } else if (msg.type === 'execution:complete') {
                completeExecution(msg.durationMs ?? 0, msg.exitCode ?? 0);
              }
            } catch {
              // Ignore non-JSON messages
            }
          };

          ws.onerror = () => {
            failExecution('WebSocket connection error');
          };

          ws.onclose = () => {
            wsRef.current = null;
          };
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : 'Unknown execution error';
          failExecution(message);
        }
      })();
    },
    [
      isRunning,
      nodes,
      edges,
      selectedNodeIds,
      projectId,
      projectName,
      startExecution,
      appendOutput,
      completeExecution,
      failExecution,
    ],
  );

  const stopPipeline = useCallback(() => {
    if (!isRunning) return;
    const executionId = useExecutionStore.getState().executionId;
    if (!executionId) return;

    // Close WebSocket
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    // POST to stop execution
    void fetch('/api/v1/execute/stop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ executionId }),
    });

    stopExecution();
  }, [isRunning, stopExecution]);

  return { isRunning, runPipeline, stopPipeline };
};
