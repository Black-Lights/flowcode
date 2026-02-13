import { z } from 'zod';

import type { AgentContext, FlowEdge, Tool } from '@flowcode/types';
import { createEdgeId, GraphValidationError } from '@flowcode/types';

// ============================================================
//  Zod Schemas
// ============================================================

const inputSchema = z.object({
  sourceNodeId: z.string().min(1),
  sourcePortId: z.string().min(1),
  targetNodeId: z.string().min(1),
  targetPortId: z.string().min(1),
});

const outputSchema = z.object({
  edgeId: z.string(),
  success: z.boolean(),
});

// ============================================================
//  Tool
// ============================================================

/**
 * Creates an edge between two port handles on the graph.
 *
 * Validates that both nodes and ports exist, prevents duplicate edges,
 * and prevents self-connections. Operates on the AgentContext graph —
 * the frontend reads the output and applies it to canvas-store.
 */
export const connectPortsTool: Tool = {
  name: 'connect_ports',
  description: 'Creates an edge between two port handles on the graph.',
  inputSchema,
  outputSchema,

  execute(input: unknown, context: AgentContext): Promise<unknown> {
    try {
      const parsed = inputSchema.parse(input);
      const { sourceNodeId, sourcePortId, targetNodeId, targetPortId } = parsed;
      const { nodes, edges } = context.graph;

      // 1. Prevent self-connection
      if (sourceNodeId === targetNodeId) {
        throw new GraphValidationError('Cannot connect a node to itself', {
          nodeId: sourceNodeId,
        });
      }

      // 2. Validate source node exists
      const sourceNode = nodes.find((n) => n.id === sourceNodeId);
      if (!sourceNode) {
        throw new GraphValidationError(`Source node "${sourceNodeId}" not found in graph`, {
          nodeId: sourceNodeId,
        });
      }

      // 3. Validate target node exists
      const targetNode = nodes.find((n) => n.id === targetNodeId);
      if (!targetNode) {
        throw new GraphValidationError(`Target node "${targetNodeId}" not found in graph`, {
          nodeId: targetNodeId,
        });
      }

      // 4. Validate source port exists on source node
      const sourcePort = sourceNode.data.ports.find((p) => p.id === sourcePortId);
      if (!sourcePort) {
        throw new GraphValidationError(
          `Source port "${sourcePortId}" not found on node "${sourceNodeId}"`,
          { nodeId: sourceNodeId },
        );
      }

      // 5. Validate target port exists on target node
      const targetPort = targetNode.data.ports.find((p) => p.id === targetPortId);
      if (!targetPort) {
        throw new GraphValidationError(
          `Target port "${targetPortId}" not found on node "${targetNodeId}"`,
          { nodeId: targetNodeId },
        );
      }

      // 6. Check for duplicate edge
      const edgeId = createEdgeId(sourceNodeId, sourcePortId, targetNodeId, targetPortId);
      const duplicate = edges.find((e) => e.id === edgeId);
      if (duplicate) {
        throw new GraphValidationError(
          `Edge already exists between ${sourceNodeId}:${sourcePortId} and ${targetNodeId}:${targetPortId}`,
          { nodeId: sourceNodeId },
        );
      }

      // 7. Create edge and add to graph
      const newEdge: FlowEdge = {
        id: edgeId,
        source: sourceNodeId,
        sourceHandle: sourcePortId,
        target: targetNodeId,
        targetHandle: targetPortId,
        validated: false,
        validationLevel: 'ok',
      };
      context.graph.edges.push(newEdge);

      return Promise.resolve({ edgeId, success: true });
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  },
};
