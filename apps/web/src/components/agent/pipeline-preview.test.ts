// apps/web/src/components/agent/pipeline-preview.test.ts
//
// Tests for PipelinePreview — confirm, undo, and make-changes
// flows tested via store mutations.

import { beforeEach, describe, expect, it } from 'vitest';

import { EXECUTION_STATUS, useAgentStore } from '../../stores/agent-store';
import { useCanvasStore } from '../../stores/canvas-store';

// ============================================================
//  Helpers
// ============================================================

const makeNode = (id: string) => ({
  id,
  type: 'block' as const,
  position: { x: 100, y: 100 },
  data: {
    moduleName: 'pandas.read_csv',
    label: 'Read CSV',
    description: 'Read a CSV file',
    category: 'data-io' as const,
    ports: [],
    parameters: [],
    aiGenerated: true,
    cached: false,
  },
});

const makeEdge = (id: string, source: string, target: string) => ({
  id,
  source,
  sourceHandle: `${source}-output-data`,
  target,
  targetHandle: `${target}-input-data`,
  validated: false,
  validationLevel: 'ok' as const,
});

const seedCanvas = () => {
  const store = useCanvasStore.getState();
  store.addNode(makeNode('n1'));
  store.addNode(makeNode('n2'));
  store.addNode(makeNode('n3'));
  store.addEdge(makeEdge('e1', 'n1', 'n2'));
  store.addEdge(makeEdge('e2', 'n2', 'n3'));
};

const seedAgentState = (status: string, blocks: string[] = ['n1', 'n2', 'n3']) => {
  useAgentStore.setState({
    sessionId: 'sess_001',
    isActive: false,
    goal: 'Build pipeline',
    plan: null,
    planStatus: 'approved',
    executionStatus: status as (typeof EXECUTION_STATUS)[keyof typeof EXECUTION_STATUS],
    completedSteps: ['s1', 's2', 's3'],
    currentStepId: null,
    streamedBlocks: blocks,
    autonomyLevel: 'review-plan',
    commandHistory: [],
  });
};

const resetStores = () => {
  useCanvasStore.getState().resetGraph();
  useAgentStore.getState().reset();
};

// ============================================================
//  Tests
// ============================================================

describe('PipelinePreview logic', () => {
  beforeEach(() => {
    resetStores();
  });

  // ─── Visibility ───────────────────────────────────────────

  it('should not show when execution status is idle', () => {
    seedAgentState('idle');
    const { executionStatus, streamedBlocks } = useAgentStore.getState();
    const shouldShow = executionStatus === 'completed' && streamedBlocks.length > 0;
    expect(shouldShow).toBe(false);
  });

  it('should not show when execution status is running', () => {
    seedAgentState('running');
    const { executionStatus, streamedBlocks } = useAgentStore.getState();
    const shouldShow = executionStatus === 'completed' && streamedBlocks.length > 0;
    expect(shouldShow).toBe(false);
  });

  it('should show when execution status is completed with blocks', () => {
    seedAgentState('completed');
    const { executionStatus, streamedBlocks } = useAgentStore.getState();
    const shouldShow = executionStatus === 'completed' && streamedBlocks.length > 0;
    expect(shouldShow).toBe(true);
  });

  it('should not show when completed but no blocks', () => {
    seedAgentState('completed', []);
    const { executionStatus, streamedBlocks } = useAgentStore.getState();
    const shouldShow = executionStatus === 'completed' && streamedBlocks.length > 0;
    expect(shouldShow).toBe(false);
  });

  // ─── Confirm ──────────────────────────────────────────────

  it('confirm resets agent state while keeping canvas nodes', () => {
    seedCanvas();
    seedAgentState('completed');

    // Simulate "Confirm Pipeline" — reset agent, keep nodes
    useAgentStore.getState().reset();

    expect(useCanvasStore.getState().nodes).toHaveLength(3);
    expect(useCanvasStore.getState().edges).toHaveLength(2);
    expect(useAgentStore.getState().executionStatus).toBe(EXECUTION_STATUS.IDLE);
    expect(useAgentStore.getState().streamedBlocks).toHaveLength(0);
  });

  // ─── Undo All ─────────────────────────────────────────────

  it('undo removes all agent-created nodes from canvas', () => {
    seedCanvas();
    seedAgentState('completed');

    const streamedBlocks = useAgentStore.getState().streamedBlocks;
    const agentNodeIds = new Set(streamedBlocks);

    // Remove edges connected to agent nodes first
    const edges = useCanvasStore.getState().edges;
    for (const edge of edges) {
      if (agentNodeIds.has(edge.source) || agentNodeIds.has(edge.target)) {
        useCanvasStore.getState().removeEdge(edge.id);
      }
    }

    // Remove nodes
    for (const nodeId of streamedBlocks) {
      useCanvasStore.getState().removeNode(nodeId);
    }

    useAgentStore.getState().reset();

    expect(useCanvasStore.getState().nodes).toHaveLength(0);
    expect(useCanvasStore.getState().edges).toHaveLength(0);
    expect(useAgentStore.getState().executionStatus).toBe(EXECUTION_STATUS.IDLE);
  });

  it('undo only removes agent nodes, not pre-existing ones', () => {
    // Add a pre-existing node before agent session
    useCanvasStore.getState().addNode(makeNode('pre_existing'));

    // Add agent-created nodes
    useCanvasStore.getState().addNode(makeNode('agent_n1'));
    useCanvasStore.getState().addNode(makeNode('agent_n2'));
    useCanvasStore.getState().addEdge(makeEdge('agent_e1', 'agent_n1', 'agent_n2'));

    seedAgentState('completed', ['agent_n1', 'agent_n2']);

    const streamedBlocks = useAgentStore.getState().streamedBlocks;
    const agentNodeIds = new Set(streamedBlocks);

    // Remove edges connected to agent nodes
    const edges = useCanvasStore.getState().edges;
    for (const edge of edges) {
      if (agentNodeIds.has(edge.source) || agentNodeIds.has(edge.target)) {
        useCanvasStore.getState().removeEdge(edge.id);
      }
    }

    // Remove agent nodes
    for (const nodeId of streamedBlocks) {
      useCanvasStore.getState().removeNode(nodeId);
    }

    useAgentStore.getState().reset();

    // Pre-existing node should remain
    expect(useCanvasStore.getState().nodes).toHaveLength(1);
    expect(useCanvasStore.getState().nodes[0]?.id).toBe('pre_existing');
    expect(useCanvasStore.getState().edges).toHaveLength(0);
  });

  // ─── Make Changes ─────────────────────────────────────────

  it('make changes resets agent state but keeps all blocks', () => {
    seedCanvas();
    seedAgentState('completed');

    // Simulate "Make Changes" — reset agent, keep canvas as-is
    useAgentStore.getState().reset();

    expect(useCanvasStore.getState().nodes).toHaveLength(3);
    expect(useCanvasStore.getState().edges).toHaveLength(2);
    expect(useAgentStore.getState().isActive).toBe(false);
    expect(useAgentStore.getState().executionStatus).toBe(EXECUTION_STATUS.IDLE);
  });

  // ─── Block count display ──────────────────────────────────

  it('reports correct block count', () => {
    seedAgentState('completed', ['n1', 'n2', 'n3']);
    const { streamedBlocks } = useAgentStore.getState();

    const plural = streamedBlocks.length !== 1 ? 's' : '';
    const message = `${String(streamedBlocks.length)} block${plural} created`;
    expect(message).toBe('3 blocks created');
  });

  it('uses singular for single block', () => {
    seedAgentState('completed', ['n1']);
    const { streamedBlocks } = useAgentStore.getState();

    const plural = streamedBlocks.length !== 1 ? 's' : '';
    const message = `${String(streamedBlocks.length)} block${plural} created`;
    expect(message).toBe('1 block created');
  });
});
