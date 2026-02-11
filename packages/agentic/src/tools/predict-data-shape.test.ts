import { describe, expect, it } from 'vitest';

import type { AgentContext } from '@flowcode/types';
import { createTestEdge, createTestGraph, createTestNode, createTestPort } from '@flowcode/types';

import { predictDataShapeTool } from './predict-data-shape';

// ============================================================
//  Helpers
// ============================================================

const makeContext = (): AgentContext => ({
  graph: createTestGraph({
    nodes: [
      createTestNode({
        id: 'n1',
        data: {
          moduleName: 'pandas.read_csv',
          label: 'Read CSV',
          description: '',
          category: 'data-io',
          ports: [createTestPort({ id: 'out_0', direction: 'output', dataType: 'dataframe' })],
          parameters: [],
          aiGenerated: false,
          cached: false,
        },
      }),
      createTestNode({
        id: 'n2',
        data: {
          moduleName: 'sklearn.preprocessing.StandardScaler',
          label: 'Scale',
          description: '',
          category: 'data-transform',
          ports: [
            createTestPort({ id: 'in_0', direction: 'input', dataType: 'dataframe' }),
            createTestPort({ id: 'out_0', direction: 'output', dataType: 'array' }),
          ],
          parameters: [],
          aiGenerated: false,
          cached: false,
        },
      }),
      createTestNode({
        id: 'n3',
        data: {
          moduleName: 'custom.unknown_module',
          label: 'Custom',
          description: '',
          category: 'utility',
          ports: [createTestPort({ id: 'out_0', direction: 'output', dataType: 'number' })],
          parameters: [],
          aiGenerated: false,
          cached: false,
        },
      }),
    ],
    edges: [
      createTestEdge({
        id: 'n1:out_0->n2:in_0',
        source: 'n1',
        sourceHandle: 'out_0',
        target: 'n2',
        targetHandle: 'in_0',
      }),
      createTestEdge({
        id: 'n3:out_0->n2:in_0',
        source: 'n3',
        sourceHandle: 'out_0',
        target: 'n2',
        targetHandle: 'in_0',
      }),
    ],
  }),
  artifacts: [],
  userId: 'test-user',
  sessionId: 'test-session',
});

// ============================================================
//  Tests
// ============================================================

describe('predict_data_shape tool', () => {
  it('returns known shape for pandas.read_csv edge', async () => {
    const result = (await predictDataShapeTool.execute(
      { edgeId: 'n1:out_0->n2:in_0' },
      makeContext(),
    )) as { columns: Array<{ dtype: string }>; shapeDescription: string };

    expect(result.shapeDescription).toContain('DataFrame');
    expect(result.columns[0]?.dtype).toBe('object');
  });

  it('returns known shape for StandardScaler edge', async () => {
    const ctx = makeContext();
    // Add an outgoing edge from n2
    ctx.graph.edges.push(
      createTestEdge({
        id: 'n2:out_0->n_sink:in_0',
        source: 'n2',
        sourceHandle: 'out_0',
        target: 'n_sink',
        targetHandle: 'in_0',
      }),
    );

    const result = (await predictDataShapeTool.execute(
      { edgeId: 'n2:out_0->n_sink:in_0' },
      ctx,
    )) as { columns: Array<{ dtype: string }>; shapeDescription: string };

    expect(result.shapeDescription).toContain('Scaled');
    expect(result.columns[0]?.dtype).toBe('float64');
  });

  it('falls back to port type for unknown modules', async () => {
    const result = (await predictDataShapeTool.execute(
      { edgeId: 'n3:out_0->n2:in_0' },
      makeContext(),
    )) as { columns: Array<{ dtype: string }>; shapeDescription: string };

    expect(result.shapeDescription).toContain('Custom');
    expect(result.columns[0]?.dtype).toBe('number');
  });

  it('handles non-existent edge gracefully', async () => {
    const result = (await predictDataShapeTool.execute(
      { edgeId: 'nonexistent' },
      makeContext(),
    )) as { shapeDescription: string; columns: unknown[] };

    expect(result.shapeDescription).toContain('not found');
    expect(result.columns).toHaveLength(0);
  });

  it('output matches expected schema', async () => {
    const result = await predictDataShapeTool.execute(
      { edgeId: 'n1:out_0->n2:in_0' },
      makeContext(),
    );
    const parsed = predictDataShapeTool.outputSchema.safeParse(result);
    expect(parsed.success).toBe(true);
  });

  it('handles missing source node', async () => {
    const ctx = makeContext();
    // Add an edge pointing to a node that doesn't exist
    ctx.graph.edges.push(
      createTestEdge({
        id: 'ghost:out_0->n1:in_0',
        source: 'ghost',
        sourceHandle: 'out_0',
        target: 'n1',
        targetHandle: 'in_0',
      }),
    );

    const result = (await predictDataShapeTool.execute(
      { edgeId: 'ghost:out_0->n1:in_0' },
      ctx,
    )) as { shapeDescription: string };

    expect(result.shapeDescription).toContain('not found');
  });
});
