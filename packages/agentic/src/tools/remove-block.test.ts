import { describe, expect, it } from 'vitest';

import type { AgentContext } from '@flowcode/types';
import { createTestEdge, createTestGraph, createTestNode, createTestPort } from '@flowcode/types';

import { removeBlockTool } from './remove-block';

// ============================================================
//  Helpers
// ============================================================

const makeContext = (): AgentContext => {
  const outPort = createTestPort({ id: 'port_out', direction: 'output', dataType: 'dataframe' });
  const inPort = createTestPort({ id: 'port_in', direction: 'input', dataType: 'dataframe' });
  const inPort2 = createTestPort({ id: 'port_in2', direction: 'input', dataType: 'dataframe' });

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
      ports: [
        inPort,
        createTestPort({ id: 'port_out_b', direction: 'output', dataType: 'dataframe' }),
      ],
      parameters: [],
      aiGenerated: false,
      cached: false,
    },
  });

  const nodeC = createTestNode({
    id: 'node_c',
    data: {
      moduleName: 'pandas.DataFrame.describe',
      label: 'Describe',
      description: 'Generate descriptive stats',
      category: 'data-transform',
      ports: [inPort2],
      parameters: [],
      aiGenerated: false,
      cached: false,
    },
  });

  const edgeAB = createTestEdge({
    id: 'node_a:port_out->node_b:port_in',
    source: 'node_a',
    sourceHandle: 'port_out',
    target: 'node_b',
    targetHandle: 'port_in',
  });

  const edgeBC = createTestEdge({
    id: 'node_b:port_out_b->node_c:port_in2',
    source: 'node_b',
    sourceHandle: 'port_out_b',
    target: 'node_c',
    targetHandle: 'port_in2',
  });

  return {
    graph: createTestGraph({ nodes: [nodeA, nodeB, nodeC], edges: [edgeAB, edgeBC] }),
    artifacts: [],
    userId: 'u1',
    sessionId: 's1',
  };
};

// ============================================================
//  Tests
// ============================================================

describe('removeBlockTool', () => {
  it('should have correct name and description', () => {
    expect(removeBlockTool.name).toBe('remove_block');
    expect(removeBlockTool.description).toContain('Removes a block node');
  });

  it('should remove a node with no connected edges', async () => {
    const ctx = makeContext();
    // Remove node_c which only has incoming edge from node_b
    // But first let's add an isolated node
    const isolated = createTestNode({ id: 'node_isolated' });
    ctx.graph.nodes.push(isolated);

    const result = (await removeBlockTool.execute({ nodeId: 'node_isolated' }, ctx)) as {
      removed: boolean;
      removedEdgeIds: string[];
    };

    expect(result.removed).toBe(true);
    expect(result.removedEdgeIds).toHaveLength(0);
    expect(ctx.graph.nodes.find((n) => n.id === 'node_isolated')).toBeUndefined();
  });

  it('should remove a node and cascade-remove connected edges', async () => {
    const ctx = makeContext();
    expect(ctx.graph.nodes).toHaveLength(3);
    expect(ctx.graph.edges).toHaveLength(2);

    const result = (await removeBlockTool.execute({ nodeId: 'node_b' }, ctx)) as {
      removed: boolean;
      removedEdgeIds: string[];
    };

    expect(result.removed).toBe(true);
    expect(result.removedEdgeIds).toHaveLength(2);
    expect(result.removedEdgeIds).toContain('node_a:port_out->node_b:port_in');
    expect(result.removedEdgeIds).toContain('node_b:port_out_b->node_c:port_in2');
    expect(ctx.graph.nodes).toHaveLength(2);
    expect(ctx.graph.edges).toHaveLength(0);
  });

  it('should only remove edges connected to the removed node', async () => {
    const ctx = makeContext();

    const result = (await removeBlockTool.execute({ nodeId: 'node_a' }, ctx)) as {
      removed: boolean;
      removedEdgeIds: string[];
    };

    expect(result.removed).toBe(true);
    expect(result.removedEdgeIds).toHaveLength(1);
    expect(result.removedEdgeIds).toContain('node_a:port_out->node_b:port_in');
    // Edge B→C should remain
    expect(ctx.graph.edges).toHaveLength(1);
    expect(ctx.graph.edges[0]?.id).toBe('node_b:port_out_b->node_c:port_in2');
  });

  it('should reject when node does not exist', async () => {
    const ctx = makeContext();

    await expect(removeBlockTool.execute({ nodeId: 'node_missing' }, ctx)).rejects.toThrow(
      'Node "node_missing" not found',
    );
  });

  it('should reject with empty nodeId', async () => {
    const ctx = makeContext();

    await expect(removeBlockTool.execute({ nodeId: '' }, ctx)).rejects.toThrow();
  });
});
