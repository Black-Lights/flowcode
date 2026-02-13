import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';
import { GraphValidationError } from '@flowcode/types';

// ============================================================
//  Zod Schemas
// ============================================================

const inputSchema = z.object({
  edgeId: z.string().min(1),
});

const outputSchema = z.object({
  removed: z.boolean(),
});

// ============================================================
//  Tool
// ============================================================

/**
 * Removes an edge (connection) between two ports by edge ID.
 *
 * Validates that the edge exists in the graph context before removal.
 * Operates on the AgentContext graph — the frontend reads the output
 * and applies it to canvas-store.
 */
export const disconnectPortsTool: Tool = {
  name: 'disconnect_ports',
  description: 'Removes an edge (connection) between two ports.',
  inputSchema,
  outputSchema,

  execute(input: unknown, context: AgentContext): Promise<unknown> {
    try {
      const parsed = inputSchema.parse(input);
      const { edgeId } = parsed;
      const { edges } = context.graph;

      // 1. Find the edge by ID
      const edgeIndex = edges.findIndex((e) => e.id === edgeId);
      if (edgeIndex === -1) {
        throw new GraphValidationError(`Edge "${edgeId}" not found in graph`, {
          nodeId: edgeId,
        });
      }

      // 2. Remove the edge
      context.graph.edges.splice(edgeIndex, 1);

      return Promise.resolve({ removed: true });
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  },
};
