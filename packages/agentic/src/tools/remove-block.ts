import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';
import { GraphValidationError } from '@flowcode/types';

// ============================================================
//  Zod Schemas
// ============================================================

const inputSchema = z.object({
  nodeId: z.string().min(1),
});

const outputSchema = z.object({
  removed: z.boolean(),
  removedEdgeIds: z.array(z.string()),
});

// ============================================================
//  Tool
// ============================================================

/**
 * Removes a block node and all its connected edges from the graph.
 *
 * Cascades removal to any edges that reference the removed node
 * (both incoming and outgoing). Operates on the AgentContext graph —
 * the frontend reads the output and applies it to canvas-store.
 */
export const removeBlockTool: Tool = {
  name: 'remove_block',
  description: 'Removes a block node and its connected edges from the graph.',
  inputSchema,
  outputSchema,

  execute(input: unknown, context: AgentContext): Promise<unknown> {
    try {
      const parsed = inputSchema.parse(input);
      const { nodeId } = parsed;
      const { nodes, edges } = context.graph;

      // 1. Find the node
      const nodeIndex = nodes.findIndex((n) => n.id === nodeId);
      if (nodeIndex === -1) {
        throw new GraphValidationError(`Node "${nodeId}" not found in graph`, {
          nodeId,
        });
      }

      // 2. Find all connected edges (incoming + outgoing)
      const connectedEdgeIds: string[] = [];
      const remainingEdges = edges.filter((edge) => {
        const isConnected = edge.source === nodeId || edge.target === nodeId;
        if (isConnected) {
          connectedEdgeIds.push(edge.id);
        }
        return !isConnected;
      });

      // 3. Remove the node
      context.graph.nodes.splice(nodeIndex, 1);

      // 4. Remove connected edges
      context.graph.edges = remainingEdges;

      return Promise.resolve({ removed: true, removedEdgeIds: connectedEdgeIds });
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  },
};
