import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

const inputSchema = z.object({
  action: z.enum(['get', 'store', 'delete']),
  patternType: z.string().optional(),
  patternData: z.unknown().optional(),
});

const outputSchema = z.object({
  patterns: z.array(z.unknown()),
});

export const knowledgeBaseTool: Tool = {
  name: 'knowledge_base',
  description: 'CRUD operations on the user knowledge base for pattern storage.',
  inputSchema,
  outputSchema,
  execute(_input: unknown, _context: AgentContext): Promise<unknown> {
    return Promise.reject(
      new AIServiceError('Not implemented — Phase 2B', {
        tool: 'knowledge_base',
      }),
    );
  },
};
