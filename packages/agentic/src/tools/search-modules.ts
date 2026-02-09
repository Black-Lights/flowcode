import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

const inputSchema = z.object({
  query: z.string(),
  category: z.string().optional(),
  limit: z.number().int().positive().default(10),
});

const outputSchema = z.object({
  results: z.array(
    z.object({
      moduleId: z.string(),
      name: z.string(),
      score: z.number(),
    }),
  ),
});

export const searchModulesTool: Tool = {
  name: 'search_modules',
  description: 'Searches the module library index by name, tags, or category.',
  inputSchema,
  outputSchema,
  execute(_input: unknown, _context: AgentContext): Promise<unknown> {
    return Promise.reject(
      new AIServiceError('Not implemented — Phase 1A', {
        tool: 'search_modules',
      }),
    );
  },
};
