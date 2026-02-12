import { z } from 'zod';

import { findCycles, validateGraph } from '@flowcode/graph-engine';
import type { AgentContext, Tool } from '@flowcode/types';

const inputSchema = z.object({});

const outputSchema = z.object({
  valid: z.boolean(),
  errors: z.array(z.object({ nodeId: z.string(), message: z.string() })),
  warnings: z.array(z.object({ nodeId: z.string(), message: z.string() })),
});

/**
 * Validates the entire pipeline graph for structural and semantic correctness.
 *
 * Checks performed:
 * 1. Empty graph detection
 * 2. Cycle detection via DFS colouring
 * 3. Port compatibility and missing connections via `validateGraph`
 * 4. Disconnected node warnings
 */
export const validatePipelineTool: Tool = {
  name: 'validate_pipeline',
  description: 'Validates the entire pipeline graph for structural and semantic correctness.',
  inputSchema,
  outputSchema,
  // eslint-disable-next-line @typescript-eslint/require-await
  async execute(_input: unknown, context: AgentContext): Promise<unknown> {
    const { nodes, edges } = context.graph;
    const errors: Array<{ nodeId: string; message: string }> = [];
    const warnings: Array<{ nodeId: string; message: string }> = [];

    // 1. Check for empty graph
    if (nodes.length === 0) {
      return {
        valid: false,
        errors: [{ nodeId: '', message: 'Pipeline has no blocks' }],
        warnings: [],
      };
    }

    // 2. Check for cycles
    const cycles = findCycles(nodes, edges);
    for (const cycle of cycles) {
      errors.push({
        nodeId: cycle[0] ?? '',
        message: `Cycle detected: ${cycle.join(' → ')}`,
      });
    }

    // 3. Run full graph validation (port compatibility, missing connections)
    const validationResult = validateGraph(nodes, edges);
    for (const issue of validationResult.errors) {
      errors.push({
        nodeId: issue.nodeId ?? '',
        message: issue.message,
      });
    }
    for (const issue of validationResult.warnings) {
      warnings.push({
        nodeId: issue.nodeId ?? '',
        message: issue.message,
      });
    }

    // 4. Check for disconnected nodes
    for (const node of nodes) {
      const hasOutgoing = edges.some((e) => e.source === node.id);
      const hasIncoming = edges.some((e) => e.target === node.id);
      if (!hasOutgoing && !hasIncoming && nodes.length > 1) {
        warnings.push({
          nodeId: node.id,
          message: `Block "${node.data.label}" is disconnected from the pipeline`,
        });
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  },
};
