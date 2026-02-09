import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

const inputSchema = z.object({
  nodeId: z.string(),
  errorMessage: z.string(),
});

const outputSchema = z.object({
  suggestion: z.string(),
  autoFixAvailable: z.boolean(),
});

export const suggestFixTool: Tool = {
  name: 'suggest_fix',
  description: 'Suggests a fix for a validation or execution error on a block.',
  inputSchema,
  outputSchema,
  execute(_input: unknown, _context: AgentContext): Promise<unknown> {
    return Promise.reject(
      new AIServiceError('Not implemented — Phase 2A', {
        tool: 'suggest_fix',
      }),
    );
  },
};
