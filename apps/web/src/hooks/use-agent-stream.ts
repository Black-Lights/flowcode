// apps/web/src/hooks/use-agent-stream.ts
//
// Hook that connects to the agent WebSocket and applies incoming
// events (agent:step, agent:artifact, agent:complete) to the
// canvas, agent, and artifact stores.

import { useCallback, useEffect, useRef } from 'react';

import type { FlowEdge, FlowNode } from '@flowcode/types';
import { WS_MESSAGE_TYPE } from '@flowcode/types';

import { useAgentStore } from '../stores/agent-store';
import { useArtifactStore } from '../stores/artifact-store';
import { useCanvasStore } from '../stores/canvas-store';
import { useUiStore } from '../stores/ui-store';

import { AGENT_ERROR_MESSAGES } from './use-agent-errors';

// ============================================================
//  Payload type narrowing
// ============================================================

interface AgentStepPayload {
  readonly stepId: string;
  readonly toolName: string;
  readonly status: string;
  readonly description: string;
  readonly output?: {
    readonly node?: FlowNode;
    readonly edge?: FlowEdge;
    readonly nodeId?: string;
    readonly edgeId?: string;
    readonly [key: string]: unknown;
  };
}

interface AgentArtifactPayload {
  readonly artifactId: string;
  readonly type: string;
  readonly data: Record<string, unknown>;
}

interface AgentCompletePayload {
  readonly success: boolean;
  readonly iterations: number;
  readonly artifacts: readonly string[];
  readonly error?: string;
}

// ============================================================
//  Constants
// ============================================================

const LAYOUT_X_START = 100;
const LAYOUT_Y_START = 100;
const LAYOUT_X_GAP = 320;
const LAYOUT_Y_GAP = 160;
const BLOCKS_PER_ROW = 4;

// ============================================================
//  Hook
// ============================================================

export const useAgentStream = (sessionId: string | null) => {
  const wsRef = useRef<WebSocket | null>(null);
  const blockCountRef = useRef(0);

  // ── Store actions (stable references) ────────────────────
  const addNode = useCanvasStore((s) => s.addNode);
  const addEdge = useCanvasStore((s) => s.addEdge);
  const completeStep = useAgentStore((s) => s.completeStep);
  const setCurrentStep = useAgentStore((s) => s.setCurrentStep);
  const setExecutionStatus = useAgentStore((s) => s.setExecutionStatus);
  const addStreamedBlock = useAgentStore((s) => s.addStreamedBlock);
  const endSession = useAgentStore((s) => s.endSession);
  const setPlan = useAgentStore((s) => s.setPlan);
  const createArtifact = useArtifactStore((s) => s.createArtifact);
  const addToast = useUiStore((s) => s.addToast);

  // ── Auto-layout position calculator ──────────────────────
  const getNextPosition = useCallback(() => {
    const index = blockCountRef.current;
    blockCountRef.current += 1;
    const col = index % BLOCKS_PER_ROW;
    const row = Math.floor(index / BLOCKS_PER_ROW);
    return {
      x: LAYOUT_X_START + col * LAYOUT_X_GAP,
      y: LAYOUT_Y_START + row * LAYOUT_Y_GAP,
    };
  }, []);

  // ── Message handler ──────────────────────────────────────
  const handleMessage = useCallback(
    (event: MessageEvent) => {
      let parsed: { type: string; payload: unknown };
      try {
        parsed = JSON.parse(String(event.data)) as { type: string; payload: unknown };
      } catch {
        return; // Ignore malformed messages
      }

      const { type, payload } = parsed;

      switch (type) {
        case WS_MESSAGE_TYPE.AGENT_STEP: {
          const step = payload as AgentStepPayload;
          setCurrentStep(step.stepId);

          if (step.status === 'completed') {
            completeStep(step.stepId);

            // Apply tool result to canvas
            if (step.toolName === 'create_block' && step.output?.node) {
              const node = {
                ...step.output.node,
                position:
                  step.output.node.position.x === 0 && step.output.node.position.y === 0
                    ? getNextPosition()
                    : step.output.node.position,
              };
              addNode(node);
              addStreamedBlock(node.id);
            }

            if (step.toolName === 'connect_ports' && step.output?.edge) {
              addEdge(step.output.edge);
            }
          }
          break;
        }

        case WS_MESSAGE_TYPE.AGENT_PLAN: {
          setPlan(payload as Parameters<typeof setPlan>[0]);
          break;
        }

        case WS_MESSAGE_TYPE.AGENT_ARTIFACT: {
          const artifact = payload as AgentArtifactPayload;
          // The artifact store expects a full artifact object
          createArtifact(artifact.data as unknown as Parameters<typeof createArtifact>[0]);
          break;
        }

        case WS_MESSAGE_TYPE.AGENT_COMPLETE: {
          const result = payload as AgentCompletePayload;
          setExecutionStatus(result.success ? 'completed' : 'failed');

          // Surface quota exceeded as a dedicated toast
          if (!result.success && result.error?.includes('QUOTA_EXCEEDED')) {
            addToast({
              type: 'error',
              message: AGENT_ERROR_MESSAGES.QUOTA_EXCEEDED,
              durationMs: 10_000,
            });
          }

          endSession();
          break;
        }
      }
    },
    [
      addNode,
      addEdge,
      completeStep,
      setCurrentStep,
      setExecutionStatus,
      addStreamedBlock,
      endSession,
      setPlan,
      createArtifact,
      addToast,
      getNextPosition,
    ],
  );

  // ── Send message to server ───────────────────────────────
  const sendMessage = useCallback((type: string, payload: Record<string, unknown> = {}) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type, ...payload }));
    }
  }, []);

  const approvePlan = useCallback(() => {
    sendMessage('agent:approve', { sessionId: sessionId ?? '' });
  }, [sendMessage, sessionId]);

  const cancelSession = useCallback(() => {
    sendMessage('agent:cancel', { sessionId: sessionId ?? '' });
  }, [sendMessage, sessionId]);

  // ── WebSocket lifecycle ──────────────────────────────────
  useEffect(() => {
    if (!sessionId) return;

    blockCountRef.current = 0;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const url = `${protocol}//${host}/api/v1/agent/stream?sessionId=${sessionId}`;
    const ws = new WebSocket(url);

    ws.addEventListener('message', handleMessage);
    ws.addEventListener('open', () => {
      setExecutionStatus('running');
    });
    ws.addEventListener('error', () => {
      setExecutionStatus('failed');
      addToast({
        type: 'error',
        message: AGENT_ERROR_MESSAGES.WS_DISCONNECTED,
        durationMs: 6_000,
      });
    });
    ws.addEventListener('close', () => {
      // Only mark failed if not already completed
      const currentStatus = useAgentStore.getState().executionStatus;
      if (currentStatus === 'running') {
        setExecutionStatus('failed');
        addToast({
          type: 'warning',
          message: AGENT_ERROR_MESSAGES.WS_DISCONNECTED,
          durationMs: 6_000,
        });
      }
    });

    wsRef.current = ws;

    return () => {
      ws.removeEventListener('message', handleMessage);
      ws.close();
      wsRef.current = null;
    };
  }, [sessionId, handleMessage, setExecutionStatus, addToast]);

  return { sendMessage, approvePlan, cancelSession };
};
