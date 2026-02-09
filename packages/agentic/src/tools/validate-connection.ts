import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

const inputSchema = z.object({
  sourceNodeId: z.string(),
  sourcePortId: z.string(),
  targetNodeId: z.string(),
  targetPortId: z.string(),
});

const outputSchema = z.object({
  valid: z.boolean(),
  level: z.enum(['ok', 'warning', 'error']),
  message: z.string(),
});

export const validateConnectionTool: Tool = {
  name: 'validate_connection',
  description: 'Validates whether a proposed connection between two ports is type-safe.',
  inputSchema,
  outputSchema,
  execute(_input: unknown, _context: AgentContext): Promise<unknown> {
    return Promise.reject(
      new AIServiceError('Not implemented — Phase 1B', {
        tool: 'validate_connection',
      }),
    );
  },
};
