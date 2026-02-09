import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

const inputSchema = z.object({});

const outputSchema = z.object({
  valid: z.boolean(),
  errors: z.array(z.object({ nodeId: z.string(), message: z.string() })),
  warnings: z.array(z.object({ nodeId: z.string(), message: z.string() })),
});

export const validatePipelineTool: Tool = {
  name: 'validate_pipeline',
  description: 'Validates the entire pipeline graph for structural and semantic correctness.',
  inputSchema,
  outputSchema,
  execute(_input: unknown, _context: AgentContext): Promise<unknown> {
    return Promise.reject(
      new AIServiceError('Not implemented — Phase 1B', {
        tool: 'validate_pipeline',
      }),
    );
  },
};
