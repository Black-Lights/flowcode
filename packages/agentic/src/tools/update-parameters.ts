import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';
import { GraphValidationError } from '@flowcode/types';

// ============================================================
//  Zod Schemas
// ============================================================

const inputSchema = z.object({
  nodeId: z.string().min(1),
  parameters: z.record(z.unknown()),
});

const outputSchema = z.object({
  updated: z.boolean(),
  updatedKeys: z.array(z.string()),
});

// ============================================================
//  Tool
// ============================================================

/**
 * Updates parameter values on a block node.
 *
 * Matches provided parameter keys against the node's existing parameters
 * by `name` or `id`, and updates their `value` field. Reports which keys
 * were actually updated. Operates on the AgentContext graph.
 */
export const updateParametersTool: Tool = {
  name: 'update_parameters',
  description: 'Updates parameter values on a block node.',
  inputSchema,
  outputSchema,

  execute(input: unknown, context: AgentContext): Promise<unknown> {
    try {
      const parsed = inputSchema.parse(input);
      const { nodeId, parameters } = parsed;
      const { nodes } = context.graph;

      // 1. Find the node
      const node = nodes.find((n) => n.id === nodeId);
      if (!node) {
        throw new GraphValidationError(`Node "${nodeId}" not found in graph`, {
          nodeId,
        });
      }

      // 2. Update matching parameters
      const updatedKeys: string[] = [];
      for (const [key, value] of Object.entries(parameters)) {
        const param = node.data.parameters.find((p) => p.name === key || p.id === key);
        if (param) {
          param.value = value;
          updatedKeys.push(key);
        }
      }

      // 3. Warn if no parameters matched
      if (updatedKeys.length === 0) {
        throw new GraphValidationError(
          `No matching parameters found on node "${nodeId}" for keys: ${Object.keys(parameters).join(', ')}`,
          { nodeId },
        );
      }

      return Promise.resolve({ updated: true, updatedKeys });
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  },
};
