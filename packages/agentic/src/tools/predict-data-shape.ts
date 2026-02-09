import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

const inputSchema = z.object({
  edgeId: z.string(),
});

const outputSchema = z.object({
  columns: z.array(z.object({ name: z.string(), dtype: z.string() })),
  rowCountEstimate: z.number().optional(),
});

export const predictDataShapeTool: Tool = {
  name: 'predict_data_shape',
  description: 'Predicts the data shape (columns, types, row count) flowing through an edge.',
  inputSchema,
  outputSchema,
  execute(_input: unknown, _context: AgentContext): Promise<unknown> {
    return Promise.reject(
      new AIServiceError('Not implemented — Phase 1B', {
        tool: 'predict_data_shape',
      }),
    );
  },
};
