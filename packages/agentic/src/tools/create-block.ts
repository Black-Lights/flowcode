import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

const inputSchema = z.object({
  moduleName: z.string(),
  position: z.object({ x: z.number(), y: z.number() }),
});

const outputSchema = z.object({
  nodeId: z.string(),
});

export const createBlockTool: Tool = {
  name: 'create_block',
  description: 'Creates a new block node on the canvas from a module definition.',
  inputSchema,
  outputSchema,
  execute(_input: unknown, _context: AgentContext): Promise<unknown> {
    return Promise.reject(
      new AIServiceError('Not implemented — Phase 1B', {
        tool: 'create_block',
      }),
    );
  },
};
