import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

const inputSchema = z.object({
  nodeId: z.string(),
});

const outputSchema = z.object({
  removed: z.boolean(),
});

export const removeBlockTool: Tool = {
  name: 'remove_block',
  description: 'Removes a block node and its connected edges from the graph.',
  inputSchema,
  outputSchema,
  execute(_input: unknown, _context: AgentContext): Promise<unknown> {
    return Promise.reject(
      new AIServiceError('Not implemented — Phase 1B', {
        tool: 'remove_block',
      }),
    );
  },
};
