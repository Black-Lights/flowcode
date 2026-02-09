import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

const inputSchema = z.object({
  nodeId: z.string(),
  parameters: z.record(z.unknown()),
});

const outputSchema = z.object({
  updated: z.boolean(),
});

export const updateParametersTool: Tool = {
  name: 'update_parameters',
  description: 'Updates parameter values on a block node.',
  inputSchema,
  outputSchema,
  execute(_input: unknown, _context: AgentContext): Promise<unknown> {
    return Promise.reject(
      new AIServiceError('Not implemented — Phase 1B', {
        tool: 'update_parameters',
      }),
    );
  },
};
