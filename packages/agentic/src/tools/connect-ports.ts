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
  edgeId: z.string(),
});

export const connectPortsTool: Tool = {
  name: 'connect_ports',
  description: 'Creates an edge between two port handles on the graph.',
  inputSchema,
  outputSchema,
  execute(_input: unknown, _context: AgentContext): Promise<unknown> {
    return Promise.reject(
      new AIServiceError('Not implemented — Phase 1B', {
        tool: 'connect_ports',
      }),
    );
  },
};
