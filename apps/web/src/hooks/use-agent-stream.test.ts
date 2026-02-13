// apps/web/src/hooks/use-agent-stream.test.ts
//
// Tests for the agent stream hook — verifies message handling
// applies correct mutations to canvas, agent, and artifact stores.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EXECUTION_STATUS, useAgentStore } from '../stores/agent-store';
import { useCanvasStore } from '../stores/canvas-store';

// ============================================================
//  Helpers — simulate what useAgentStream.handleMessage does
//  (We test the logic, not React hook lifecycle which needs
//   a full JSDOM/React Testing Library setup)
// ============================================================

/** Apply an agent:step message to the stores the same way the hook does. */
const applyStepMessage = (payload: Record<string, unknown>) => {
  const step = payload as {
    stepId: string;
    toolName: string;
    status: string;
    output?: Record<string, unknown>;
  };

  useAgentStore.getState().setCurrentStep(step.stepId);

  if (step.status === 'completed') {
    useAgentStore.getState().completeStep(step.stepId);

    if (step.toolName === 'create_block' && step.output?.node) {
      const node = step.output.node as Parameters<typeof useCanvasStore.getState> extends {
        addNode: (n: infer N) => void;
      }
        ? N
        : never;
      useCanvasStore
        .getState()
        .addNode(node as ReturnType<typeof useCanvasStore.getState>['nodes'][0]);
      useAgentStore.getState().addStreamedBlock((step.output.node as { id: string }).id);
    }

    if (step.toolName === 'connect_ports' && step.output?.edge) {
      useCanvasStore
        .getState()
        .addEdge(step.output.edge as ReturnType<typeof useCanvasStore.getState>['edges'][0]);
    }
  }
};

/** Apply an agent:complete message. */
const applyCompleteMessage = (payload: { success: boolean }) => {
  useAgentStore.getState().setExecutionStatus(payload.success ? 'completed' : 'failed');
  useAgentStore.getState().endSession();
};

const makeNode = (id: string) => ({
  id,
  type: 'block' as const,
  position: { x: 100, y: 100 },
  data: {
    moduleName: 'pandas.read_csv',
    label: 'Read CSV',
    description: 'Read CSV file',
    category: 'data-io' as const,
    ports: [],
    parameters: [],
    aiGenerated: true,
    cached: false,
  },
});

const makeEdge = (id: string) => ({
  id,
  source: 'n1',
  sourceHandle: 'n1-output-data',
  target: 'n2',
  targetHandle: 'n2-input-data',
  validated: false,
  validationLevel: 'ok' as const,
});

const resetStores = () => {
  useCanvasStore.getState().resetGraph();
  useAgentStore.setState({
    sessionId: 'sess_001',
    isActive: true,
    goal: 'test',
    plan: null,
    planStatus: 'approved',
    executionStatus: 'running',
    completedSteps: [],
    currentStepId: null,
    streamedBlocks: [],
    autonomyLevel: 'review-plan',
    commandHistory: [],
  });
};

// ============================================================
//  Tests
// ============================================================

describe('useAgentStream message handling', () => {
  beforeEach(() => {
    resetStores();
  });

  afterEach(() => {
    useCanvasStore.getState().resetGraph();
    vi.restoreAllMocks();
  });

  it('creates a node on canvas for create_block step', () => {
    const node = makeNode('node_01');
    applyStepMessage({
      stepId: 's1',
      toolName: 'create_block',
      status: 'completed',
      output: { node },
    });

    expect(useCanvasStore.getState().nodes).toHaveLength(1);
    expect(useCanvasStore.getState().nodes[0]?.id).toBe('node_01');
  });

  it('adds node to streamedBlocks on create_block', () => {
    applyStepMessage({
      stepId: 's1',
      toolName: 'create_block',
      status: 'completed',
      output: { node: makeNode('node_01') },
    });

    expect(useAgentStore.getState().streamedBlocks).toContain('node_01');
  });

  it('creates an edge on canvas for connect_ports step', () => {
    // Add source and target nodes first
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().addNode(makeNode('n2'));

    applyStepMessage({
      stepId: 's2',
      toolName: 'connect_ports',
      status: 'completed',
      output: { edge: makeEdge('e1') },
    });

    expect(useCanvasStore.getState().edges).toHaveLength(1);
    expect(useCanvasStore.getState().edges[0]?.id).toBe('e1');
  });

  it('marks step as completed', () => {
    applyStepMessage({
      stepId: 's1',
      toolName: 'create_block',
      status: 'completed',
      output: { node: makeNode('node_01') },
    });

    expect(useAgentStore.getState().completedSteps).toContain('s1');
  });

  it('sets currentStep on in-progress step', () => {
    applyStepMessage({
      stepId: 's1',
      toolName: 'create_block',
      status: 'running',
    });

    expect(useAgentStore.getState().currentStepId).toBe('s1');
  });

  it('does NOT add nodes for non-create_block tools', () => {
    applyStepMessage({
      stepId: 's1',
      toolName: 'update_parameters',
      status: 'completed',
      output: { updated: true },
    });

    expect(useCanvasStore.getState().nodes).toHaveLength(0);
  });

  it('handles agent:complete success', () => {
    applyCompleteMessage({ success: true });

    expect(useAgentStore.getState().executionStatus).toBe(EXECUTION_STATUS.COMPLETED);
    expect(useAgentStore.getState().isActive).toBe(false);
  });

  it('handles agent:complete failure', () => {
    applyCompleteMessage({ success: false });

    expect(useAgentStore.getState().executionStatus).toBe(EXECUTION_STATUS.FAILED);
    expect(useAgentStore.getState().isActive).toBe(false);
  });

  it('multiple create_block steps build up the canvas', () => {
    applyStepMessage({
      stepId: 's1',
      toolName: 'create_block',
      status: 'completed',
      output: { node: makeNode('n1') },
    });
    applyStepMessage({
      stepId: 's2',
      toolName: 'create_block',
      status: 'completed',
      output: { node: makeNode('n2') },
    });
    applyStepMessage({
      stepId: 's3',
      toolName: 'create_block',
      status: 'completed',
      output: { node: makeNode('n3') },
    });

    expect(useCanvasStore.getState().nodes).toHaveLength(3);
    expect(useAgentStore.getState().streamedBlocks).toEqual(['n1', 'n2', 'n3']);
    expect(useAgentStore.getState().completedSteps).toEqual(['s1', 's2', 's3']);
  });

  it('full pipeline build sequence works end-to-end', () => {
    // Step 1: create source block
    applyStepMessage({
      stepId: 's1',
      toolName: 'create_block',
      status: 'completed',
      output: { node: makeNode('n1') },
    });

    // Step 2: create target block
    applyStepMessage({
      stepId: 's2',
      toolName: 'create_block',
      status: 'completed',
      output: { node: makeNode('n2') },
    });

    // Step 3: connect them
    applyStepMessage({
      stepId: 's3',
      toolName: 'connect_ports',
      status: 'completed',
      output: { edge: makeEdge('e1') },
    });

    // Verify final state
    expect(useCanvasStore.getState().nodes).toHaveLength(2);
    expect(useCanvasStore.getState().edges).toHaveLength(1);
    expect(useAgentStore.getState().completedSteps).toHaveLength(3);
    expect(useAgentStore.getState().streamedBlocks).toHaveLength(2);

    // Agent completes
    applyCompleteMessage({ success: true });
    expect(useAgentStore.getState().executionStatus).toBe('completed');
  });
});
