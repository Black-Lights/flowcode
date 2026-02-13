import { describe, expect, it } from 'vitest';

import type { AgentContext } from '@flowcode/types';
import { createTestEdge, createTestGraph, createTestNode, createTestPort } from '@flowcode/types';

import { disconnectPortsTool } from './disconnect-ports';

// ============================================================
//  Helpers
// ============================================================

const makeContext = (overrides?: Partial<AgentContext>): AgentContext => {
  const outPort = createTestPort({ id: 'port_out', direction: 'output', dataType: 'dataframe' });
  const inPort = createTestPort({ id: 'port_in', direction: 'input', dataType: 'dataframe' });

  const nodeA = createTestNode({
    id: 'node_a',
    data: {
      moduleName: 'pandas.read_csv',
      label: 'Read CSV',
      description: 'Load a CSV file',
      category: 'data-io',
      ports: [outPort],
      parameters: [],
      aiGenerated: false,
      cached: false,
    },
  });

  const nodeB = createTestNode({
    id: 'node_b',
    data: {
      moduleName: 'pandas.DataFrame.head',
      label: 'Head',
      description: 'Get first N rows',
      category: 'data-transform',
      ports: [inPort],
      parameters: [],
      aiGenerated: false,
      cached: false,
    },
  });

  const edge = createTestEdge({
    id: 'node_a:port_out->node_b:port_in',
    source: 'node_a',
    sourceHandle: 'port_out',
    target: 'node_b',
    targetHandle: 'port_in',
  });

  return {
    graph: createTestGraph({ nodes: [nodeA, nodeB], edges: [edge] }),
    artifacts: [],
    userId: 'u1',
    sessionId: 's1',
    ...overrides,
  };
};

// ============================================================
//  Tests
// ============================================================

describe('disconnectPortsTool', () => {
  it('should have correct name and description', () => {
    expect(disconnectPortsTool.name).toBe('disconnect_ports');
    expect(disconnectPortsTool.description).toContain('edge');
  });

  it('should remove an existing edge', async () => {
    const ctx = makeContext();
    expect(ctx.graph.edges).toHaveLength(1);

    const result = (await disconnectPortsTool.execute(
      { edgeId: 'node_a:port_out->node_b:port_in' },
      ctx,
    )) as { removed: boolean };

    expect(result.removed).toBe(true);
    expect(ctx.graph.edges).toHaveLength(0);
  });

  it('should reject when edge does not exist', async () => {
    const ctx = makeContext();

    await expect(disconnectPortsTool.execute({ edgeId: 'nonexistent_edge' }, ctx)).rejects.toThrow(
      'Edge "nonexistent_edge" not found',
    );
  });

  it('should only remove the specified edge', async () => {
    const ctx = makeContext();

    const secondEdge = createTestEdge({
      id: 'node_b:port_out->node_a:port_in',
      source: 'node_b',
      sourceHandle: 'port_out',
      target: 'node_a',
      targetHandle: 'port_in',
    });
    ctx.graph.edges.push(secondEdge);
    expect(ctx.graph.edges).toHaveLength(2);

    await disconnectPortsTool.execute({ edgeId: 'node_a:port_out->node_b:port_in' }, ctx);

    expect(ctx.graph.edges).toHaveLength(1);
    expect(ctx.graph.edges[0]?.id).toBe('node_b:port_out->node_a:port_in');
  });

  it('should reject with empty edgeId', async () => {
    const ctx = makeContext();

    await expect(disconnectPortsTool.execute({ edgeId: '' }, ctx)).rejects.toThrow();
  });
});
