import { describe, expect, it } from 'vitest';

import type { AgentContext, FlowEdge, FlowNode } from '@flowcode/types';
import { createTestEdge, createTestGraph, createTestNode, createTestPort } from '@flowcode/types';

import { validatePipelineTool } from './validate-pipeline';

// ============================================================
//  Helpers
// ============================================================

const makeContext = (nodes: FlowNode[], edges: FlowEdge[]): AgentContext => ({
  graph: createTestGraph({ nodes, edges }),
  artifacts: [],
  userId: 'test-user',
  sessionId: 'test-session',
});

// ============================================================
//  Tests
// ============================================================

describe('validate_pipeline tool', () => {
  it('returns invalid for empty graph', async () => {
    const result = (await validatePipelineTool.execute({}, makeContext([], []))) as {
      valid: boolean;
      errors: Array<{ nodeId: string; message: string }>;
    };

    expect(result.valid).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.message).toContain('no blocks');
  });

  it('returns valid for single node', async () => {
    const node = createTestNode({ id: 'n1' });
    const result = (await validatePipelineTool.execute({}, makeContext([node], []))) as {
      valid: boolean;
      errors: unknown[];
      warnings: unknown[];
    };

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('detects cycles', async () => {
    const n1 = createTestNode({
      id: 'n1',
      data: {
        moduleName: 'pandas.read_csv',
        label: 'A',
        description: '',
        category: 'data-io',
        ports: [
          createTestPort({ id: 'out_0', direction: 'output', dataType: 'dataframe' }),
          createTestPort({ id: 'in_0', direction: 'input', dataType: 'dataframe' }),
        ],
        parameters: [],
        aiGenerated: false,
        cached: false,
      },
    });
    const n2 = createTestNode({
      id: 'n2',
      data: {
        moduleName: 'pandas.DataFrame',
        label: 'B',
        description: '',
        category: 'data-io',
        ports: [
          createTestPort({ id: 'out_0', direction: 'output', dataType: 'dataframe' }),
          createTestPort({ id: 'in_0', direction: 'input', dataType: 'dataframe' }),
        ],
        parameters: [],
        aiGenerated: false,
        cached: false,
      },
    });
    const edges = [
      createTestEdge({
        id: 'n1:out_0->n2:in_0',
        source: 'n1',
        sourceHandle: 'out_0',
        target: 'n2',
        targetHandle: 'in_0',
      }),
      createTestEdge({
        id: 'n2:out_0->n1:in_0',
        source: 'n2',
        sourceHandle: 'out_0',
        target: 'n1',
        targetHandle: 'in_0',
      }),
    ];

    const result = (await validatePipelineTool.execute({}, makeContext([n1, n2], edges))) as {
      valid: boolean;
      errors: Array<{ message: string }>;
    };

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.message.toLowerCase().includes('cycle'))).toBe(true);
  });

  it('warns about disconnected nodes', async () => {
    const n1 = createTestNode({ id: 'n1' });
    const n2 = createTestNode({ id: 'n2' });
    // No edges → both are disconnected
    const result = (await validatePipelineTool.execute({}, makeContext([n1, n2], []))) as {
      valid: boolean;
      warnings: Array<{ nodeId: string; message: string }>;
    };

    expect(result.warnings.length).toBeGreaterThanOrEqual(2);
    expect(result.warnings.some((w) => w.message.includes('disconnected'))).toBe(true);
  });

  it('returns valid for a well-formed 2-node pipeline', async () => {
    const n1 = createTestNode({
      id: 'n1',
      data: {
        moduleName: 'pandas.read_csv',
        label: 'Read',
        description: '',
        category: 'data-io',
        ports: [createTestPort({ id: 'out_0', direction: 'output', dataType: 'dataframe' })],
        parameters: [],
        aiGenerated: false,
        cached: false,
      },
    });
    const n2 = createTestNode({
      id: 'n2',
      data: {
        moduleName: 'sklearn.preprocessing.StandardScaler',
        label: 'Scale',
        description: '',
        category: 'data-transform',
        ports: [
          createTestPort({ id: 'in_0', direction: 'input', dataType: 'dataframe' }),
          createTestPort({ id: 'out_0', direction: 'output', dataType: 'dataframe' }),
        ],
        parameters: [],
        aiGenerated: false,
        cached: false,
      },
    });
    const edge = createTestEdge({
      id: 'n1:out_0->n2:in_0',
      source: 'n1',
      sourceHandle: 'n1-output-out_0',
      target: 'n2',
      targetHandle: 'n2-input-in_0',
    });

    const result = (await validatePipelineTool.execute({}, makeContext([n1, n2], [edge]))) as {
      valid: boolean;
      errors: unknown[];
    };

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('output matches expected schema', async () => {
    const result = await validatePipelineTool.execute({}, makeContext([], []));
    const parsed = validatePipelineTool.outputSchema.safeParse(result);
    expect(parsed.success).toBe(true);
  });
});
