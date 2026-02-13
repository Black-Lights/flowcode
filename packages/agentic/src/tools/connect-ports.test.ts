import { describe, expect, it } from 'vitest';

import type { AgentContext } from '@flowcode/types';
import { createTestGraph, createTestNode, createTestPort } from '@flowcode/types';

import { connectPortsTool } from './connect-ports';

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

  return {
    graph: createTestGraph({ nodes: [nodeA, nodeB], edges: [] }),
    artifacts: [],
    userId: 'u1',
    sessionId: 's1',
    ...overrides,
  };
};

// ============================================================
//  Tests
// ============================================================

describe('connectPortsTool', () => {
  it('should have correct name and description', () => {
    expect(connectPortsTool.name).toBe('connect_ports');
    expect(connectPortsTool.description).toContain('edge');
  });

  it('should create an edge between two valid ports', async () => {
    const ctx = makeContext();
    const result = (await connectPortsTool.execute(
      {
        sourceNodeId: 'node_a',
        sourcePortId: 'port_out',
        targetNodeId: 'node_b',
        targetPortId: 'port_in',
      },
      ctx,
    )) as { edgeId: string; success: boolean };

    expect(result.success).toBe(true);
    expect(result.edgeId).toBe('node_a:port_out->node_b:port_in');
    expect(ctx.graph.edges).toHaveLength(1);
    expect(ctx.graph.edges[0]?.source).toBe('node_a');
    expect(ctx.graph.edges[0]?.target).toBe('node_b');
  });

  it('should reject self-connection', async () => {
    const ctx = makeContext();

    await expect(
      connectPortsTool.execute(
        {
          sourceNodeId: 'node_a',
          sourcePortId: 'port_out',
          targetNodeId: 'node_a',
          targetPortId: 'port_out',
        },
        ctx,
      ),
    ).rejects.toThrow('Cannot connect a node to itself');
  });

  it('should reject when source node does not exist', async () => {
    const ctx = makeContext();

    await expect(
      connectPortsTool.execute(
        {
          sourceNodeId: 'node_missing',
          sourcePortId: 'port_out',
          targetNodeId: 'node_b',
          targetPortId: 'port_in',
        },
        ctx,
      ),
    ).rejects.toThrow('Source node "node_missing" not found');
  });

  it('should reject when target node does not exist', async () => {
    const ctx = makeContext();

    await expect(
      connectPortsTool.execute(
        {
          sourceNodeId: 'node_a',
          sourcePortId: 'port_out',
          targetNodeId: 'node_missing',
          targetPortId: 'port_in',
        },
        ctx,
      ),
    ).rejects.toThrow('Target node "node_missing" not found');
  });

  it('should reject when source port does not exist', async () => {
    const ctx = makeContext();

    await expect(
      connectPortsTool.execute(
        {
          sourceNodeId: 'node_a',
          sourcePortId: 'bad_port',
          targetNodeId: 'node_b',
          targetPortId: 'port_in',
        },
        ctx,
      ),
    ).rejects.toThrow('Source port "bad_port" not found');
  });

  it('should reject when target port does not exist', async () => {
    const ctx = makeContext();

    await expect(
      connectPortsTool.execute(
        {
          sourceNodeId: 'node_a',
          sourcePortId: 'port_out',
          targetNodeId: 'node_b',
          targetPortId: 'bad_port',
        },
        ctx,
      ),
    ).rejects.toThrow('Target port "bad_port" not found');
  });

  it('should reject duplicate edges', async () => {
    const ctx = makeContext();

    // First connection succeeds
    await connectPortsTool.execute(
      {
        sourceNodeId: 'node_a',
        sourcePortId: 'port_out',
        targetNodeId: 'node_b',
        targetPortId: 'port_in',
      },
      ctx,
    );

    // Second identical connection should fail
    await expect(
      connectPortsTool.execute(
        {
          sourceNodeId: 'node_a',
          sourcePortId: 'port_out',
          targetNodeId: 'node_b',
          targetPortId: 'port_in',
        },
        ctx,
      ),
    ).rejects.toThrow('Edge already exists');
  });

  it('should set edge validation fields to defaults', async () => {
    const ctx = makeContext();

    await connectPortsTool.execute(
      {
        sourceNodeId: 'node_a',
        sourcePortId: 'port_out',
        targetNodeId: 'node_b',
        targetPortId: 'port_in',
      },
      ctx,
    );

    const edge = ctx.graph.edges[0];
    expect(edge?.validated).toBe(false);
    expect(edge?.validationLevel).toBe('ok');
  });
});
