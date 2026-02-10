import { describe, expect, it } from 'vitest';

import { createTestEdge, createTestNode, createTestPort } from '@flowcode/types';

import {
  findPortByHandle,
  resolveTypeCompatibility,
  validateConnection,
  validateConnectionByHandles,
  validateGraph,
  validatePort,
} from './validate';

// ============================================================
//  resolveTypeCompatibility
// ============================================================

describe('resolveTypeCompatibility', () => {
  it('should return ok for identical types', () => {
    const result = resolveTypeCompatibility('dataframe', 'dataframe');
    expect(result.level).toBe('ok');
  });

  it('should return ok when source is any', () => {
    const result = resolveTypeCompatibility('any', 'number');
    expect(result.level).toBe('ok');
  });

  it('should return ok when target is any', () => {
    const result = resolveTypeCompatibility('string', 'any');
    expect(result.level).toBe('ok');
  });

  it('should return warning for number → string', () => {
    const result = resolveTypeCompatibility('number', 'string');
    expect(result.level).toBe('warning');
    expect(result.message).toContain('number');
    expect(result.message).toContain('string');
  });

  it('should return warning for series → dataframe', () => {
    const result = resolveTypeCompatibility('series', 'dataframe');
    expect(result.level).toBe('warning');
  });

  it('should return ok for array → series', () => {
    const result = resolveTypeCompatibility('array', 'series');
    expect(result.level).toBe('ok');
  });

  it('should return warning for dataframe → series', () => {
    const result = resolveTypeCompatibility('dataframe', 'series');
    expect(result.level).toBe('warning');
    expect(result.message).toContain('column selection');
  });

  it('should return error for model → non-model', () => {
    const result = resolveTypeCompatibility('model', 'string');
    expect(result.level).toBe('error');
    expect(result.message).toContain('model');
  });

  it('should return error for completely incompatible types', () => {
    const result = resolveTypeCompatibility('boolean', 'image');
    expect(result.level).toBe('error');
  });
});

// ============================================================
//  validateConnection
// ============================================================

describe('validateConnection', () => {
  const sourcePort = createTestPort({ id: 'out1', direction: 'output', dataType: 'dataframe' });
  const targetPort = createTestPort({ id: 'in1', direction: 'input', dataType: 'dataframe' });

  it('should accept valid output → input connection with matching types', () => {
    const result = validateConnection({
      sourcePort,
      targetPort,
      sourceNodeId: 'node_a',
      targetNodeId: 'node_b',
      existingEdges: [],
    });
    expect(result.valid).toBe(true);
    expect(result.level).toBe('ok');
  });

  it('should reject when source is an input port', () => {
    const badSource = createTestPort({ id: 'in2', direction: 'input', dataType: 'dataframe' });
    const result = validateConnection({
      sourcePort: badSource,
      targetPort,
      sourceNodeId: 'node_a',
      targetNodeId: 'node_b',
      existingEdges: [],
    });
    expect(result.valid).toBe(false);
    expect(result.message).toContain('output port');
  });

  it('should reject when target is an output port', () => {
    const badTarget = createTestPort({ id: 'out2', direction: 'output', dataType: 'dataframe' });
    const result = validateConnection({
      sourcePort,
      targetPort: badTarget,
      sourceNodeId: 'node_a',
      targetNodeId: 'node_b',
      existingEdges: [],
    });
    expect(result.valid).toBe(false);
    expect(result.message).toContain('input port');
  });

  it('should reject self-connection', () => {
    const result = validateConnection({
      sourcePort,
      targetPort,
      sourceNodeId: 'node_a',
      targetNodeId: 'node_a',
      existingEdges: [],
    });
    expect(result.valid).toBe(false);
    expect(result.message).toContain('itself');
  });

  it('should reject duplicate edges', () => {
    const existing = createTestEdge({
      id: 'e1',
      source: 'node_a',
      sourceHandle: 'node_a-output-out1',
      target: 'node_b',
      targetHandle: 'node_b-input-in1',
    });
    const result = validateConnection({
      sourcePort,
      targetPort,
      sourceNodeId: 'node_a',
      targetNodeId: 'node_b',
      existingEdges: [existing],
    });
    expect(result.valid).toBe(false);
    expect(result.message).toContain('already exists');
  });

  it('should reject when input port already has an incoming connection', () => {
    const existing = createTestEdge({
      id: 'e1',
      source: 'node_c',
      sourceHandle: 'node_c-output-out_other',
      target: 'node_b',
      targetHandle: 'node_b-input-in1',
    });
    const result = validateConnection({
      sourcePort,
      targetPort,
      sourceNodeId: 'node_a',
      targetNodeId: 'node_b',
      existingEdges: [existing],
    });
    expect(result.valid).toBe(false);
    expect(result.message).toContain('already has');
  });

  it('should return warning for type-compatible but lossy connections', () => {
    const numOut = createTestPort({ id: 'numout', direction: 'output', dataType: 'number' });
    const strIn = createTestPort({ id: 'strin', direction: 'input', dataType: 'string' });
    const result = validateConnection({
      sourcePort: numOut,
      targetPort: strIn,
      sourceNodeId: 'node_a',
      targetNodeId: 'node_b',
      existingEdges: [],
    });
    expect(result.valid).toBe(true);
    expect(result.level).toBe('warning');
  });

  it('should reject incompatible types', () => {
    const modelOut = createTestPort({ id: 'mout', direction: 'output', dataType: 'model' });
    const strIn = createTestPort({ id: 'strin', direction: 'input', dataType: 'string' });
    const result = validateConnection({
      sourcePort: modelOut,
      targetPort: strIn,
      sourceNodeId: 'node_a',
      targetNodeId: 'node_b',
      existingEdges: [],
    });
    expect(result.valid).toBe(false);
    expect(result.level).toBe('error');
  });
});

// ============================================================
//  validatePort
// ============================================================

describe('validatePort', () => {
  it('should return no issues for a valid port', () => {
    const port = createTestPort({
      id: 'p1',
      label: 'data',
      direction: 'input',
      dataType: 'dataframe',
    });
    expect(validatePort(port)).toHaveLength(0);
  });

  it('should flag empty id', () => {
    const port = createTestPort({
      id: '',
      label: 'data',
      direction: 'input',
      dataType: 'dataframe',
    });
    const issues = validatePort(port);
    expect(issues.length).toBeGreaterThan(0);
    expect(issues[0]).toContain('id');
  });

  it('should flag empty label', () => {
    const port = createTestPort({ id: 'p1', label: '', direction: 'input', dataType: 'dataframe' });
    const issues = validatePort(port);
    expect(issues.length).toBeGreaterThan(0);
    expect(issues[0]).toContain('label');
  });

  it('should flag invalid direction', () => {
    const port = createTestPort({ id: 'p1', direction: 'sideways' as 'input' });
    const issues = validatePort(port);
    expect(issues.some((i) => i.includes('direction'))).toBe(true);
  });

  it('should flag invalid data type', () => {
    const port = createTestPort({ id: 'p1', dataType: 'unknown_type' as 'any' });
    const issues = validatePort(port);
    expect(issues.some((i) => i.includes('data type'))).toBe(true);
  });
});

// ============================================================
//  validateGraph
// ============================================================

describe('validateGraph', () => {
  it('should pass for an empty graph', () => {
    const result = validateGraph([], []);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should pass for a single disconnected node with no edges', () => {
    const node = createTestNode({ id: 'node_a' });
    const result = validateGraph([node], []);
    expect(result.valid).toBe(true);
    // Single node is not warned about disconnection
    expect(result.warnings).toHaveLength(0);
  });

  it('should warn about disconnected nodes when graph has multiple nodes', () => {
    const nodeA = createTestNode({ id: 'node_a' });
    const nodeB = createTestNode({ id: 'node_b' });
    const result = validateGraph([nodeA, nodeB], []);
    expect(result.valid).toBe(true);
    expect(result.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it('should error when edge references non-existent source node', () => {
    const node = createTestNode({ id: 'node_a' });
    const port = node.data.ports.find((p) => p.direction === 'input');
    const edge = createTestEdge({
      id: 'e1',
      source: 'missing_node',
      sourceHandle: 'missing_node-output-fake',
      target: 'node_a',
      targetHandle: `node_a-input-${port?.id ?? 'x'}`,
    });
    const result = validateGraph([node], [edge]);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.message.includes('non-existent source'))).toBe(true);
  });

  it('should error when edge source handle does not match any port', () => {
    const nodeA = createTestNode({ id: 'node_a' });
    const nodeB = createTestNode({ id: 'node_b' });
    const inputPort = nodeB.data.ports.find((p) => p.direction === 'input');
    const edge = createTestEdge({
      id: 'e1',
      source: 'node_a',
      sourceHandle: 'node_a-output-nonexistent',
      target: 'node_b',
      targetHandle: `node_b-input-${inputPort?.id ?? 'x'}`,
    });
    const result = validateGraph([nodeA, nodeB], [edge]);
    expect(result.errors.some((e) => e.message.includes('source handle'))).toBe(true);
  });

  it('should error on duplicate edges', () => {
    const nodeA = createTestNode({ id: 'node_a' });
    const nodeB = createTestNode({ id: 'node_b' });
    const outPort = nodeA.data.ports.find((p) => p.direction === 'output');
    const inPort = nodeB.data.ports.find((p) => p.direction === 'input');
    if (!outPort || !inPort) throw new Error('Test setup: ports not found');
    const sourceHandle = `node_a-output-${outPort.id}`;
    const targetHandle = `node_b-input-${inPort.id}`;
    const edge1 = createTestEdge({
      id: 'e1',
      source: 'node_a',
      sourceHandle,
      target: 'node_b',
      targetHandle,
    });
    const edge2 = createTestEdge({
      id: 'e2',
      source: 'node_a',
      sourceHandle,
      target: 'node_b',
      targetHandle,
    });
    const result = validateGraph([nodeA, nodeB], [edge1, edge2]);
    expect(result.errors.some((e) => e.message.includes('Duplicate'))).toBe(true);
  });

  it('should warn about required input ports without incoming connections', () => {
    const requiredPort = createTestPort({
      id: 'req_in',
      direction: 'input',
      dataType: 'dataframe',
      required: true,
    });
    const node = createTestNode({
      id: 'node_a',
      data: {
        moduleName: 'pandas.read_csv',
        label: 'Read CSV',
        description: 'Read file',
        category: 'data-io',
        ports: [requiredPort],
        parameters: [],
        aiGenerated: false,
        cached: false,
      },
    });
    const result = validateGraph([node], []);
    expect(result.warnings.some((w) => w.message.includes('Required input port'))).toBe(true);
  });
});

// ============================================================
//  findPortByHandle
// ============================================================

describe('findPortByHandle', () => {
  it('should find input port from handle', () => {
    const port = createTestPort({ id: 'port_abc', direction: 'input', dataType: 'dataframe' });
    const node = createTestNode({
      id: 'node_xyz12345',
      data: {
        moduleName: 'pandas.read_csv',
        label: 'Read CSV',
        description: '',
        category: 'data-io',
        ports: [port],
        parameters: [],
        aiGenerated: false,
        cached: false,
      },
    });
    const result = findPortByHandle('node_xyz12345-input-port_abc', [node]);
    expect(result).toBeDefined();
    expect(result?.port.id).toBe('port_abc');
    expect(result?.nodeId).toBe('node_xyz12345');
  });

  it('should find output port from handle', () => {
    const port = createTestPort({ id: 'out_df', direction: 'output', dataType: 'dataframe' });
    const node = createTestNode({
      id: 'node_abc1234567',
      data: {
        moduleName: 'pandas.merge',
        label: 'Merge',
        description: '',
        category: 'data-transform',
        ports: [port],
        parameters: [],
        aiGenerated: false,
        cached: false,
      },
    });
    const result = findPortByHandle('node_abc1234567-output-out_df', [node]);
    expect(result?.port.id).toBe('out_df');
  });

  it('should return undefined for invalid handle format', () => {
    const node = createTestNode({ id: 'node_a' });
    expect(findPortByHandle('garbage', [node])).toBeUndefined();
  });

  it('should return undefined when node ID does not match', () => {
    const node = createTestNode({ id: 'node_a' });
    expect(findPortByHandle('node_missing-input-some_port', [node])).toBeUndefined();
  });
});

// ============================================================
//  validateConnectionByHandles
// ============================================================

describe('validateConnectionByHandles', () => {
  it('should validate a connection from handle IDs', () => {
    const outPort = createTestPort({ id: 'out1', direction: 'output', dataType: 'dataframe' });
    const inPort = createTestPort({ id: 'in1', direction: 'input', dataType: 'dataframe' });
    const nodeA = createTestNode({
      id: 'node_aaa',
      data: {
        moduleName: 'pandas.read_csv',
        label: 'A',
        description: '',
        category: 'data-io',
        ports: [outPort],
        parameters: [],
        aiGenerated: false,
        cached: false,
      },
    });
    const nodeB = createTestNode({
      id: 'node_bbb',
      data: {
        moduleName: 'pandas.merge',
        label: 'B',
        description: '',
        category: 'data-transform',
        ports: [inPort],
        parameters: [],
        aiGenerated: false,
        cached: false,
      },
    });

    const result = validateConnectionByHandles(
      'node_aaa-output-out1',
      'node_bbb-input-in1',
      [nodeA, nodeB],
      [],
    );
    expect(result.valid).toBe(true);
  });

  it('should throw when source handle cannot be resolved', () => {
    const node = createTestNode({ id: 'node_a' });
    expect(() =>
      validateConnectionByHandles('bad_handle', 'node_a-input-port1', [node], []),
    ).toThrow();
  });
});
