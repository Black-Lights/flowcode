import { nanoid } from 'nanoid';
import { z } from 'zod';

// ============================================================
//  ID Generation
// ============================================================

/**
 * Creates a unique node ID with `node_` prefix.
 * @returns A unique node identifier string.
 */
export function createNodeId(): string {
  return `node_${nanoid(10)}`;
}

/**
 * Creates an edge ID from source/target node and port IDs.
 * @param sourceNodeId - The source node ID.
 * @param sourcePortId - The source port ID.
 * @param targetNodeId - The target node ID.
 * @param targetPortId - The target port ID.
 * @returns A deterministic edge identifier string.
 */
export function createEdgeId(
  sourceNodeId: string,
  sourcePortId: string,
  targetNodeId: string,
  targetPortId: string,
): string {
  return `${sourceNodeId}:${sourcePortId}->${targetNodeId}:${targetPortId}`;
}

/**
 * Creates a unique artifact ID with `art_` prefix.
 * @returns A unique artifact identifier string.
 */
export function createArtifactId(): string {
  return `art_${nanoid(10)}`;
}

// ============================================================
//  Const Objects (Not Enums!)
// ============================================================

export const PORT_DATA_TYPE = {
  DATAFRAME: 'dataframe',
  SERIES: 'series',
  STRING: 'string',
  NUMBER: 'number',
  BOOLEAN: 'boolean',
  IMAGE: 'image',
  MODEL: 'model',
  ARRAY: 'array',
  FILE: 'file',
  DICT: 'dict',
  ANY: 'any',
} as const;

export type PortDataType = (typeof PORT_DATA_TYPE)[keyof typeof PORT_DATA_TYPE];

export const PORT_DIRECTION = {
  INPUT: 'input',
  OUTPUT: 'output',
} as const;

export type PortDirection = (typeof PORT_DIRECTION)[keyof typeof PORT_DIRECTION];

export const NODE_CATEGORY = {
  DATA_IO: 'data-io',
  DATA_TRANSFORM: 'data-transform',
  DATA_CLEAN: 'data-clean',
  ML_MODEL: 'ml-model',
  ML_EVALUATE: 'ml-evaluate',
  VISUALIZATION: 'visualization',
  UTILITY: 'utility',
  CUSTOM: 'custom',
} as const;

export type NodeCategory = (typeof NODE_CATEGORY)[keyof typeof NODE_CATEGORY];

export const NODE_TYPE = {
  BLOCK: 'block',
  GROUP: 'group',
  NOTE: 'note',
} as const;

export type NodeType = (typeof NODE_TYPE)[keyof typeof NODE_TYPE];

export const VALIDATION_LEVEL = {
  OK: 'ok',
  WARNING: 'warning',
  ERROR: 'error',
} as const;

export type ValidationLevel = (typeof VALIDATION_LEVEL)[keyof typeof VALIDATION_LEVEL];

export const GRAPH_LANGUAGE = {
  PYTHON: 'python',
  JAVASCRIPT: 'javascript',
} as const;

export type GraphLanguage = (typeof GRAPH_LANGUAGE)[keyof typeof GRAPH_LANGUAGE];

// ============================================================
//  Interfaces
// ============================================================

export interface Position {
  x: number;
  y: number;
}

export interface Port {
  id: string;
  label: string;
  direction: PortDirection;
  dataType: PortDataType;
  required: boolean;
  description: string;
  defaultValue?: unknown;
}

export interface Parameter {
  id: string;
  name: string;
  /** Actual Python kwarg name. Falls back to id (kebab→snake) if omitted. */
  pythonName?: string;
  type: 'string' | 'number' | 'boolean' | 'select' | 'code' | 'file_picker' | 'array' | 'json';
  value: unknown;
  options?: string[];
  description: string;
  required: boolean;
}

export interface FlowNodeData {
  moduleName: string;
  label: string;
  description: string;
  category: NodeCategory;
  ports: Port[];
  parameters: Parameter[];
  aiGenerated: boolean;
  cached: boolean;
}

export interface FlowNode {
  id: string;
  type: NodeType;
  position: Position;
  data: FlowNodeData;
}

export interface FlowEdge {
  id: string;
  source: string;
  sourceHandle: string;
  target: string;
  targetHandle: string;
  validated: boolean;
  validationLevel: ValidationLevel;
}

export interface GraphMetadata {
  createdAt: string;
  updatedAt: string;
  description: string;
  tags: string[];
}

export interface FlowGraph {
  id: string;
  version: '1.0';
  name: string;
  language: GraphLanguage;
  nodes: FlowNode[];
  edges: FlowEdge[];
  metadata: GraphMetadata;
}

// ============================================================
//  Zod Schemas (Mirror Every Interface)
// ============================================================

export const PositionSchema = z.object({
  x: z.number(),
  y: z.number(),
});

export const PortSchema = z.object({
  id: z.string(),
  label: z.string(),
  direction: z.enum(['input', 'output']),
  dataType: z.enum([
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
  ]),
  required: z.boolean(),
  description: z.string(),
  defaultValue: z.unknown().optional(),
});

export const ParameterSchema = z.object({
  id: z.string(),
  name: z.string(),
  pythonName: z.string().optional(),
  type: z.enum(['string', 'number', 'boolean', 'select', 'code', 'file_picker', 'array', 'json']),
  value: z.unknown(),
  options: z.array(z.string()).optional(),
  description: z.string(),
  required: z.boolean(),
});

export const FlowNodeDataSchema = z.object({
  moduleName: z.string(),
  label: z.string(),
  description: z.string(),
  category: z.enum([
    'data-io',
    'data-transform',
    'data-clean',
    'ml-model',
    'ml-evaluate',
    'visualization',
    'utility',
    'custom',
  ]),
  ports: z.array(PortSchema),
  parameters: z.array(ParameterSchema),
  aiGenerated: z.boolean(),
  cached: z.boolean(),
});

export const FlowNodeSchema = z.object({
  id: z.string(),
  type: z.enum(['block', 'group', 'note']),
  position: PositionSchema,
  data: FlowNodeDataSchema,
});

export const FlowEdgeSchema = z.object({
  id: z.string(),
  source: z.string(),
  sourceHandle: z.string(),
  target: z.string(),
  targetHandle: z.string(),
  validated: z.boolean(),
  validationLevel: z.enum(['ok', 'warning', 'error']),
});

export const GraphMetadataSchema = z.object({
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  description: z.string(),
  tags: z.array(z.string()),
});

export const FlowGraphSchema = z.object({
  id: z.string(),
  version: z.literal('1.0'),
  name: z.string(),
  language: z.enum(['python', 'javascript']),
  nodes: z.array(FlowNodeSchema),
  edges: z.array(FlowEdgeSchema),
  metadata: GraphMetadataSchema,
});

// ============================================================
//  Type Guards
// ============================================================

/**
 * Checks if the given data matches the FlowGraph schema.
 * @param data - Unknown data to validate.
 * @returns True if the data is a valid FlowGraph.
 */
export function isFlowGraph(data: unknown): data is FlowGraph {
  return FlowGraphSchema.safeParse(data).success;
}

/**
 * Checks if the given data matches the FlowNode schema.
 * @param data - Unknown data to validate.
 * @returns True if the data is a valid FlowNode.
 */
export function isFlowNode(data: unknown): data is FlowNode {
  return FlowNodeSchema.safeParse(data).success;
}
