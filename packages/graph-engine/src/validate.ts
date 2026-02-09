import type { FlowEdge, FlowNode, Port, PortDataType, ValidationLevel } from '@flowcode/types';
import { GraphValidationError } from '@flowcode/types';

// ============================================================
//  Result Types
// ============================================================

/** Result of validating a single port-to-port connection. */
export interface ConnectionValidationResult {
  valid: boolean;
  level: ValidationLevel;
  message: string;
  sourcePort: Port;
  targetPort: Port;
}

/** A single issue found during full-graph validation. */
export interface GraphValidationIssue {
  type: 'error' | 'warning';
  message: string;
  nodeId?: string;
  edgeId?: string;
}

/** Result of validating an entire graph. */
export interface GraphValidationResult {
  valid: boolean;
  errors: GraphValidationIssue[];
  warnings: GraphValidationIssue[];
}

// ============================================================
//  Type Compatibility Matrix
// ============================================================
//  Returns: 'ok' | 'warning' | 'error' for a (source → target) pair.
//
//  Rules (from the Implementation Guide):
//    Same type             → ok
//    'any' on either side  → ok
//    number  → string      → warning ("implicit conversion")
//    series  → dataframe   → warning ("auto-wrap")
//    array   → series      → ok
//    dataframe → series    → warning ("column selection needed")
//    model   → non-model   → error
//    All other mismatches  → error
// ============================================================

interface CompatResult {
  level: ValidationLevel;
  message: string;
}

const COMPAT_OK: CompatResult = { level: 'ok', message: 'Types are compatible' };

/**
 * Mapping of (sourceType → targetType) → { level, message }.
 * Only non-trivial entries need to be listed.
 * Same-type and any-type are handled before the lookup.
 */
const SPECIAL_COMPAT: Record<string, Record<string, CompatResult>> = {
  number: {
    string: { level: 'warning', message: 'Implicit number → string conversion' },
  },
  series: {
    dataframe: { level: 'warning', message: 'Series will be auto-wrapped into a DataFrame column' },
  },
  array: {
    series: COMPAT_OK,
  },
  dataframe: {
    series: {
      level: 'warning',
      message: 'DataFrame → Series requires column selection; ensure a single column is selected',
    },
  },
};

/**
 * Resolves the compatibility between two port data types.
 * @param sourceType - The data type leaving the source port.
 * @param targetType - The data type expected by the target port.
 * @returns Level and human-readable message.
 */
export function resolveTypeCompatibility(
  sourceType: PortDataType,
  targetType: PortDataType,
): CompatResult {
  // Same type → always OK
  if (sourceType === targetType) return COMPAT_OK;

  // 'any' on either side → OK
  if (sourceType === 'any' || targetType === 'any') return COMPAT_OK;

  // model → non-model is always an error
  if (sourceType === 'model') {
    return { level: 'error', message: `Cannot connect model output to ${targetType} input` };
  }

  // Check the special compatibility table
  const sourceMap = SPECIAL_COMPAT[sourceType];
  if (sourceMap) {
    const result = sourceMap[targetType];
    if (result) return result;
  }

  // Everything else is an error
  return {
    level: 'error',
    message: `Incompatible types: ${sourceType} → ${targetType}`,
  };
}

// ============================================================
//  Connection Validation (single edge)
// ============================================================

/** Options passed to `validateConnection`. */
export interface ValidateConnectionOptions {
  /** The output port (source). */
  sourcePort: Port;
  /** The input port (target). */
  targetPort: Port;
  /** The node ID that owns the source port. */
  sourceNodeId: string;
  /** The node ID that owns the target port. */
  targetNodeId: string;
  /** All existing edges in the graph (used for duplicate / multi-input checks). */
  existingEdges: FlowEdge[];
}

/**
 * Validates whether a proposed connection between two ports is allowed.
 * @param opts - Source/target port details and existing edges.
 * @returns A `ConnectionValidationResult` describing validity, level, and message.
 */
export function validateConnection(opts: ValidateConnectionOptions): ConnectionValidationResult {
  const { sourcePort, targetPort, sourceNodeId, targetNodeId, existingEdges } = opts;

  // Rule 1: Direction — output → input only
  if (sourcePort.direction !== 'output') {
    return {
      valid: false,
      level: 'error',
      message: 'Source must be an output port',
      sourcePort,
      targetPort,
    };
  }
  if (targetPort.direction !== 'input') {
    return {
      valid: false,
      level: 'error',
      message: 'Target must be an input port',
      sourcePort,
      targetPort,
    };
  }

  // Rule 4: Self-connection not allowed
  if (sourceNodeId === targetNodeId) {
    return {
      valid: false,
      level: 'error',
      message: 'Cannot connect a node to itself',
      sourcePort,
      targetPort,
    };
  }

  // Rule 5: Duplicate edge check
  const sourceHandle = `${sourceNodeId}-output-${sourcePort.id}`;
  const targetHandle = `${targetNodeId}-input-${targetPort.id}`;
  const isDuplicate = existingEdges.some(
    (e) => e.sourceHandle === sourceHandle && e.targetHandle === targetHandle,
  );
  if (isDuplicate) {
    return {
      valid: false,
      level: 'error',
      message: 'This connection already exists',
      sourcePort,
      targetPort,
    };
  }

  // Rule 2: One input port can have at most one incoming edge
  const hasIncoming = existingEdges.some((e) => e.targetHandle === targetHandle);
  if (hasIncoming) {
    return {
      valid: false,
      level: 'error',
      message: 'This input port already has an incoming connection',
      sourcePort,
      targetPort,
    };
  }

  // Type compatibility
  const compat = resolveTypeCompatibility(sourcePort.dataType, targetPort.dataType);

  return {
    valid: compat.level !== 'error',
    level: compat.level,
    message: compat.message,
    sourcePort,
    targetPort,
  };
}

// ============================================================
//  Port Validation
// ============================================================

const VALID_DATA_TYPES = new Set<string>([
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
]);

const VALID_DIRECTIONS = new Set<string>(['input', 'output']);

/**
 * Validates a single port definition.
 * @param port - The port to validate.
 * @returns An array of error messages (empty = valid).
 */
export function validatePort(port: Port): string[] {
  const issues: string[] = [];

  if (!port.id || port.id.trim().length === 0) {
    issues.push('Port must have a non-empty id');
  }
  if (!port.label || port.label.trim().length === 0) {
    issues.push('Port must have a non-empty label');
  }
  if (!VALID_DIRECTIONS.has(port.direction)) {
    issues.push(`Invalid port direction: ${port.direction}`);
  }
  if (!VALID_DATA_TYPES.has(port.dataType)) {
    issues.push(`Invalid port data type: ${port.dataType}`);
  }

  return issues;
}

// ============================================================
//  Full Graph Validation
// ============================================================

/**
 * Validates the entire graph structure.
 *
 * Checks performed:
 * 1. All edge source/target node IDs exist in the graph
 * 2. All edge source/target handles match actual port IDs
 * 3. No duplicate edges
 * 4. Required input ports without incoming edges → warning
 * 5. Disconnected nodes (no edges) → warning
 *
 * Note: Cycle detection is deferred to `findCycles()` in traverse.ts
 * and is called separately to keep the dependency graph clean.
 *
 * @param nodes - All nodes in the graph.
 * @param edges - All edges in the graph.
 * @returns A `GraphValidationResult` with errors and warnings.
 */
export function validateGraph(nodes: FlowNode[], edges: FlowEdge[]): GraphValidationResult {
  const errors: GraphValidationIssue[] = [];
  const warnings: GraphValidationIssue[] = [];

  const nodeMap = new Map<string, FlowNode>();
  for (const node of nodes) {
    nodeMap.set(node.id, node);
  }

  // Build a handle → port lookup for matching edges to actual ports
  // Handle format in canvas: `${nodeId}-${direction}-${portId}`
  const portLookup = new Map<string, Port>();
  for (const node of nodes) {
    for (const port of node.data.ports) {
      const handle = `${node.id}-${port.direction}-${port.id}`;
      portLookup.set(handle, port);
    }
  }

  const seenEdges = new Set<string>();
  const inputHandlesWithEdge = new Set<string>();

  for (const edge of edges) {
    // 1. Source node exists
    if (!nodeMap.has(edge.source)) {
      errors.push({
        type: 'error',
        message: `Edge references non-existent source node: ${edge.source}`,
        edgeId: edge.id,
      });
    }

    // 1b. Target node exists
    if (!nodeMap.has(edge.target)) {
      errors.push({
        type: 'error',
        message: `Edge references non-existent target node: ${edge.target}`,
        edgeId: edge.id,
      });
    }

    // 2. Source handle matches an actual port
    if (!portLookup.has(edge.sourceHandle)) {
      errors.push({
        type: 'error',
        message: `Edge source handle does not match any port: ${edge.sourceHandle}`,
        edgeId: edge.id,
      });
    }

    // 2b. Target handle matches an actual port
    if (!portLookup.has(edge.targetHandle)) {
      errors.push({
        type: 'error',
        message: `Edge target handle does not match any port: ${edge.targetHandle}`,
        edgeId: edge.id,
      });
    }

    // 3. No duplicate edges
    const edgeKey = `${edge.sourceHandle}->${edge.targetHandle}`;
    if (seenEdges.has(edgeKey)) {
      errors.push({
        type: 'error',
        message: `Duplicate edge: ${edgeKey}`,
        edgeId: edge.id,
      });
    }
    seenEdges.add(edgeKey);

    // Track input handles that have an incoming edge
    inputHandlesWithEdge.add(edge.targetHandle);
  }

  // 4. Required input ports without incoming edges → warning
  for (const node of nodes) {
    for (const port of node.data.ports) {
      if (port.direction === 'input' && port.required) {
        const handle = `${node.id}-input-${port.id}`;
        if (!inputHandlesWithEdge.has(handle)) {
          warnings.push({
            type: 'warning',
            message: `Required input port "${port.label}" on "${node.data.label}" has no incoming connection`,
            nodeId: node.id,
          });
        }
      }
    }
  }

  // 5. Disconnected nodes → warning (only when graph has >1 node)
  const connectedNodeIds = new Set<string>();
  for (const edge of edges) {
    connectedNodeIds.add(edge.source);
    connectedNodeIds.add(edge.target);
  }
  for (const node of nodes) {
    if (nodes.length > 1 && !connectedNodeIds.has(node.id)) {
      warnings.push({
        type: 'warning',
        message: `Node "${node.data.label}" is disconnected from the pipeline`,
        nodeId: node.id,
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

// ============================================================
//  Helper — resolve port from handle ID
// ============================================================

/**
 * Finds a port on a node given a handle ID in the format `nodeId-direction-portId`.
 * @param handleId - The React Flow handle identifier.
 * @param nodes - All nodes to search.
 * @returns The matching Port and its owner node ID, or undefined if not found.
 */
export function findPortByHandle(
  handleId: string,
  nodes: FlowNode[],
): { port: Port; nodeId: string } | undefined {
  // Handle format: `${nodeId}-${direction}-${portId}`
  // We need to parse carefully since nodeId itself contains underscores
  // Format is: node_XXXXXXXXXX-input-portId or node_XXXXXXXXXX-output-portId
  const inputMatch = handleId.match(/^(.+)-input-(.+)$/);
  const outputMatch = handleId.match(/^(.+)-output-(.+)$/);
  const match = inputMatch ?? outputMatch;

  if (!match) return undefined;

  const [, nodeId, portId] = match;
  if (!nodeId || !portId) return undefined;

  const node = nodes.find((n) => n.id === nodeId);
  if (!node) return undefined;

  const port = node.data.ports.find((p) => p.id === portId);
  if (!port) return undefined;

  return { port, nodeId };
}

/**
 * Validates a connection using handle IDs — convenience wrapper for canvas integration.
 * @param sourceHandle - The React Flow source handle ID.
 * @param targetHandle - The React Flow target handle ID.
 * @param nodes - All nodes in the graph.
 * @param existingEdges - All existing edges.
 * @returns The validation result, or throws if handles can't be resolved.
 */
export function validateConnectionByHandles(
  sourceHandle: string,
  targetHandle: string,
  nodes: FlowNode[],
  existingEdges: FlowEdge[],
): ConnectionValidationResult {
  const sourceInfo = findPortByHandle(sourceHandle, nodes);
  const targetInfo = findPortByHandle(targetHandle, nodes);

  if (!sourceInfo) {
    throw new GraphValidationError('Could not resolve source port from handle', {
      sourceHandle,
    });
  }
  if (!targetInfo) {
    throw new GraphValidationError('Could not resolve target port from handle', {
      targetHandle,
    });
  }

  return validateConnection({
    sourcePort: sourceInfo.port,
    targetPort: targetInfo.port,
    sourceNodeId: sourceInfo.nodeId,
    targetNodeId: targetInfo.nodeId,
    existingEdges,
  });
}
