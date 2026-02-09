import { describe, expect, it } from 'vitest';

import {
  FlowEdgeSchema,
  FlowGraphSchema,
  FlowNodeSchema,
  PortSchema,
  createArtifactId,
  createEdgeId,
  createNodeId,
  isFlowGraph,
  isFlowNode,
} from './graph';
import {
  createTestEdge,
  createTestGraph,
  createTestNode,
  createTestPort,
} from './test-utils/factories';

// ============================================================
//  ID Generation
// ============================================================

describe('ID Generation', () => {
  it('should create node IDs with node_ prefix', () => {
    const id = createNodeId();
    expect(id).toMatch(/^node_/);
    expect(id).toHaveLength(15); // "node_" (5) + nanoid(10)
  });

  it('should create unique node IDs', () => {
    const ids = new Set(Array.from({ length: 100 }, () => createNodeId()));
    expect(ids.size).toBe(100);
  });

  it('should create edge IDs from source and target', () => {
    const edgeId = createEdgeId('node_a', 'port_out', 'node_b', 'port_in');
    expect(edgeId).toBe('node_a:port_out->node_b:port_in');
  });

  it('should create artifact IDs with art_ prefix', () => {
    const id = createArtifactId();
    expect(id).toMatch(/^art_/);
    expect(id).toHaveLength(14); // "art_" (4) + nanoid(10)
  });

  it('should create unique artifact IDs', () => {
    const ids = new Set(Array.from({ length: 100 }, () => createArtifactId()));
    expect(ids.size).toBe(100);
  });
});

// ============================================================
//  FlowGraphSchema
// ============================================================

describe('FlowGraphSchema', () => {
  it('should parse a valid graph', () => {
    const graph = createTestGraph();
    const result = FlowGraphSchema.safeParse(graph);
    expect(result.success).toBe(true);
  });

  it('should parse a graph with nodes and edges', () => {
    const nodeA = createTestNode();
    const nodeB = createTestNode();
    const outputPort = nodeA.data.ports[1];
    const inputPort = nodeB.data.ports[0];
    const edge = createTestEdge({
      id: `${nodeA.id}:${outputPort?.id ?? ''}->${nodeB.id}:${inputPort?.id ?? ''}`,
      source: nodeA.id,
      sourceHandle: outputPort?.id ?? '',
      target: nodeB.id,
      targetHandle: inputPort?.id ?? '',
    });
    const graph = createTestGraph({ nodes: [nodeA, nodeB], edges: [edge] });
    const result = FlowGraphSchema.safeParse(graph);
    expect(result.success).toBe(true);
  });

  it('should reject a graph without version', () => {
    const graph = createTestGraph();
    const { version: _version, ...noVersion } = graph;
    const result = FlowGraphSchema.safeParse(noVersion);
    expect(result.success).toBe(false);
  });

  it('should reject a graph with invalid version', () => {
    const graph = createTestGraph();
    const result = FlowGraphSchema.safeParse({ ...graph, version: '2.0' });
    expect(result.success).toBe(false);
  });

  it('should reject a graph with invalid language', () => {
    const graph = createTestGraph();
    const result = FlowGraphSchema.safeParse({ ...graph, language: 'rust' });
    expect(result.success).toBe(false);
  });

  it('should reject a graph with invalid metadata datetime', () => {
    const graph = createTestGraph();
    const result = FlowGraphSchema.safeParse({
      ...graph,
      metadata: { ...graph.metadata, createdAt: 'not-a-date' },
    });
    expect(result.success).toBe(false);
  });
});

// ============================================================
//  FlowNodeSchema
// ============================================================

describe('FlowNodeSchema', () => {
  it('should parse a valid block node', () => {
    const node = createTestNode();
    const result = FlowNodeSchema.safeParse(node);
    expect(result.success).toBe(true);
  });

  it('should parse a valid group node', () => {
    const node = createTestNode({ type: 'group' });
    const result = FlowNodeSchema.safeParse(node);
    expect(result.success).toBe(true);
  });

  it('should parse a valid note node', () => {
    const node = createTestNode({ type: 'note' });
    const result = FlowNodeSchema.safeParse(node);
    expect(result.success).toBe(true);
  });

  it('should reject a node with invalid category', () => {
    const node = createTestNode();
    const result = FlowNodeSchema.safeParse({
      ...node,
      data: { ...node.data, category: 'invalid-category' },
    });
    expect(result.success).toBe(false);
  });

  it('should reject a node without position', () => {
    const node = createTestNode();
    const { position: _position, ...noPosition } = node;
    const result = FlowNodeSchema.safeParse(noPosition);
    expect(result.success).toBe(false);
  });

  it('should reject a node with invalid type', () => {
    const node = createTestNode();
    const result = FlowNodeSchema.safeParse({ ...node, type: 'widget' });
    expect(result.success).toBe(false);
  });
});

// ============================================================
//  PortSchema
// ============================================================

describe('PortSchema', () => {
  it('should parse a valid input port', () => {
    const port = createTestPort({ direction: 'input' });
    const result = PortSchema.safeParse(port);
    expect(result.success).toBe(true);
  });

  it('should parse a valid output port', () => {
    const port = createTestPort({ direction: 'output' });
    const result = PortSchema.safeParse(port);
    expect(result.success).toBe(true);
  });

  it('should parse a port with defaultValue', () => {
    const port = createTestPort({ defaultValue: 'hello' });
    const result = PortSchema.safeParse(port);
    expect(result.success).toBe(true);
  });

  it('should reject a port with invalid direction', () => {
    const port = createTestPort();
    const result = PortSchema.safeParse({ ...port, direction: 'bidirectional' });
    expect(result.success).toBe(false);
  });

  it('should reject a port with invalid dataType', () => {
    const port = createTestPort();
    const result = PortSchema.safeParse({ ...port, dataType: 'tensor' });
    expect(result.success).toBe(false);
  });

  it('should accept all valid data types', () => {
    const dataTypes = [
      'dataframe',
      'series',
      'string',
      'number',
      'boolean',
      'image',
      'model',
      'array',
      'file',
      'dict',
      'any',
    ] as const;
    for (const dataType of dataTypes) {
      const port = createTestPort({ dataType });
      const result = PortSchema.safeParse(port);
      expect(result.success).toBe(true);
    }
  });
});

// ============================================================
//  FlowEdgeSchema
// ============================================================

describe('FlowEdgeSchema', () => {
  it('should parse a valid edge', () => {
    const edge = createTestEdge();
    const result = FlowEdgeSchema.safeParse(edge);
    expect(result.success).toBe(true);
  });

  it('should reject an edge with invalid validationLevel', () => {
    const edge = createTestEdge();
    const result = FlowEdgeSchema.safeParse({ ...edge, validationLevel: 'critical' });
    expect(result.success).toBe(false);
  });

  it('should reject an edge missing source', () => {
    const edge = createTestEdge();
    const { source: _source, ...noSource } = edge;
    const result = FlowEdgeSchema.safeParse(noSource);
    expect(result.success).toBe(false);
  });
});

// ============================================================
//  Type Guards
// ============================================================

describe('isFlowGraph', () => {
  it('should return true for valid graph data', () => {
    const graph = createTestGraph();
    expect(isFlowGraph(graph)).toBe(true);
  });

  it('should return false for invalid data', () => {
    expect(isFlowGraph({ name: 'oops' })).toBe(false);
  });

  it('should return false for null', () => {
    expect(isFlowGraph(null)).toBe(false);
  });

  it('should return false for undefined', () => {
    expect(isFlowGraph(undefined)).toBe(false);
  });
});

describe('isFlowNode', () => {
  it('should return true for valid node data', () => {
    const node = createTestNode();
    expect(isFlowNode(node)).toBe(true);
  });

  it('should return false for invalid data', () => {
    expect(isFlowNode({ id: '123' })).toBe(false);
  });
});
