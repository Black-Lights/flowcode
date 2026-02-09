import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

const inputSchema = z.object({
  edgeId: z.string(),
});

const outputSchema = z.object({
  removed: z.boolean(),
});

export const disconnectPortsTool: Tool = {
  name: 'disconnect_ports',
  description: 'Removes an edge (connection) between two ports.',
  inputSchema,
  outputSchema,
  execute(_input: unknown, _context: AgentContext): Promise<unknown> {
    return Promise.reject(
      new AIServiceError('Not implemented — Phase 1B', {
        tool: 'disconnect_ports',
      }),
    );
  },
};
