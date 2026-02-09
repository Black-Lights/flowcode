import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

const inputSchema = z.object({
  language: z.enum(['python', 'javascript']).default('python'),
});

const outputSchema = z.object({
  code: z.string(),
  blockMapping: z.record(z.string()),
});

export const generateCodeTool: Tool = {
  name: 'generate_code',
  description: 'Transpiles the current graph into executable Python (or JS) code.',
  inputSchema,
  outputSchema,
  execute(_input: unknown, _context: AgentContext): Promise<unknown> {
    return Promise.reject(
      new AIServiceError('Not implemented — Phase 1C', {
        tool: 'generate_code',
      }),
    );
  },
};
