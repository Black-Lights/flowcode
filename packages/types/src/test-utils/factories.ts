import { nanoid } from 'nanoid';

import type {
  ConfidenceScoreArtifact,
  FlowEdge,
  FlowGraph,
  FlowNode,
  Parameter,
  PlanArtifact,
  Port,
} from '../index';

/**
 * Creates a test FlowNode with sensible defaults.
 * @param overrides - Partial overrides for any node property.
 * @returns A complete FlowNode for testing.
 */
export function createTestNode(overrides?: Partial<FlowNode>): FlowNode {
  const id = `node_${nanoid(10)}`;
  return {
    id,
    type: 'block',
    position: { x: 0, y: 0 },
    data: {
      moduleName: 'pandas.read_csv',
      label: 'Read CSV',
      description: 'Load a CSV file into a DataFrame',
      category: 'data-io',
      ports: [
        createTestPort({ direction: 'input', dataType: 'file', label: 'file_path' }),
        createTestPort({ direction: 'output', dataType: 'dataframe', label: 'dataframe' }),
      ],
      parameters: [],
      aiGenerated: false,
      cached: false,
    },
    ...overrides,
  };
}

/**
 * Creates a test Port with sensible defaults.
 * @param overrides - Partial overrides for any port property.
 * @returns A complete Port for testing.
 */
export function createTestPort(overrides?: Partial<Port>): Port {
  return {
    id: nanoid(10),
    label: 'test_port',
    direction: 'input',
    dataType: 'any',
    required: false,
    description: 'A test port',
    ...overrides,
  };
}

/**
 * Creates a test Parameter with sensible defaults.
 * @param overrides - Partial overrides for any parameter property.
 * @returns A complete Parameter for testing.
 */
export function createTestParameter(overrides?: Partial<Parameter>): Parameter {
  return {
    id: nanoid(10),
    name: 'test_param',
    type: 'string',
    value: '',
    description: 'A test parameter',
    required: false,
    ...overrides,
  };
}

/**
 * Creates a test FlowEdge with sensible defaults.
 * @param overrides - Partial overrides for any edge property.
 * @returns A complete FlowEdge for testing.
 */
export function createTestEdge(overrides?: Partial<FlowEdge>): FlowEdge {
  return {
    id: 'node_a:port_out->node_b:port_in',
    source: 'node_a',
    sourceHandle: 'port_out',
    target: 'node_b',
    targetHandle: 'port_in',
    validated: false,
    validationLevel: 'ok',
    ...overrides,
  };
}

/**
 * Creates a test FlowGraph with sensible defaults.
 * @param overrides - Partial overrides for any graph property.
 * @returns A complete FlowGraph for testing.
 */
export function createTestGraph(overrides?: Partial<FlowGraph>): FlowGraph {
  return {
    id: nanoid(10),
    version: '1.0',
    name: 'Test Pipeline',
    language: 'python',
    nodes: [],
    edges: [],
    metadata: {
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      description: '',
      tags: [],
    },
    ...overrides,
  };
}

/**
 * Creates a test ConfidenceScoreArtifact with sensible defaults.
 * @param overrides - Partial overrides for any artifact property.
 * @returns A complete ConfidenceScoreArtifact for testing.
 */
export function createTestConfidenceArtifact(
  overrides?: Partial<ConfidenceScoreArtifact>,
): ConfidenceScoreArtifact {
  return {
    id: `art_${nanoid(10)}`,
    type: 'confidence-score',
    createdAt: new Date().toISOString(),
    relatedNodeIds: [],
    relatedEdgeIds: [],
    status: 'completed',
    data: {
      nodeId: `node_${nanoid(10)}`,
      score: 85,
      factors: [],
    },
    ...overrides,
  };
}

/**
 * Creates a test PlanArtifact with sensible defaults.
 * @param overrides - Partial overrides for any artifact property.
 * @returns A complete PlanArtifact for testing.
 */
export function createTestPlanArtifact(overrides?: Partial<PlanArtifact>): PlanArtifact {
  return {
    id: `art_${nanoid(10)}`,
    type: 'plan',
    createdAt: new Date().toISOString(),
    relatedNodeIds: [],
    relatedEdgeIds: [],
    status: 'completed',
    data: {
      steps: [
        {
          stepNumber: 1,
          description: 'Create block',
          toolName: 'create_block',
          status: 'pending',
        },
      ],
      reasoning: 'Test reasoning',
      estimatedBlocks: 1,
      estimatedConnections: 0,
    },
    ...overrides,
  };
}
