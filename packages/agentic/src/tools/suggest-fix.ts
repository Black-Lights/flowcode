import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';

// ============================================================
//  Input / Output Schemas
// ============================================================

export const suggestFixInputSchema = z.object({
  sourceBlock: z.string(),
  sourcePort: z.string(),
  sourcePortType: z.string(),
  targetBlock: z.string(),
  targetPort: z.string(),
  targetPortType: z.string(),
  validationMessage: z.string(),
});

export const suggestFixOutputSchema = z.object({
  fixType: z.enum(['add-intermediate-block', 'change-parameter', 'use-different-port']),
  suggestion: z.string(),
  intermediateModule: z.string().nullable(),
  autoFixAvailable: z.boolean(),
});

// ============================================================
//  Types
// ============================================================

type SuggestFixOutput = z.infer<typeof suggestFixOutputSchema>;

export interface SuggestFixDeps {
  readonly aiService: {
    suggestFix: (params: {
      sourceBlock: string;
      sourcePort: string;
      sourcePortType: string;
      targetBlock: string;
      targetPort: string;
      targetPortType: string;
      validationMessage: string;
    }) => Promise<{
      fixType: string;
      suggestion: string;
      intermediateModule?: string;
      autoFixAvailable: boolean;
    }>;
  };
}

// ============================================================
//  Factory
// ============================================================

/**
 * Creates a suggest_fix tool with dependency injection.
 * Suggests a fix for an invalid connection — may propose an intermediate block, parameter change, or different port.
 * @param deps - Dependencies for AI service.
 * @returns A Tool instance for fix suggestions.
 */
export const createSuggestFixTool = (deps: SuggestFixDeps): Tool => ({
  name: 'suggest_fix',
  description:
    'Suggests a fix for an invalid connection. Can propose adding an intermediate block, ' +
    'changing a parameter, or using a different port.',
  inputSchema: suggestFixInputSchema,
  outputSchema: suggestFixOutputSchema,

  execute: async (input: unknown, _context: AgentContext): Promise<SuggestFixOutput> => {
    const parsed = suggestFixInputSchema.parse(input);

    const result = await deps.aiService.suggestFix({
      sourceBlock: parsed.sourceBlock,
      sourcePort: parsed.sourcePort,
      sourcePortType: parsed.sourcePortType,
      targetBlock: parsed.targetBlock,
      targetPort: parsed.targetPort,
      targetPortType: parsed.targetPortType,
      validationMessage: parsed.validationMessage,
    });

    return {
      fixType: result.fixType as SuggestFixOutput['fixType'],
      suggestion: result.suggestion,
      intermediateModule: result.intermediateModule ?? null,
      autoFixAvailable: result.autoFixAvailable,
    };
  },
});

// ============================================================
//  Default Instance (stub deps — for backward compat / registry)
// ============================================================

/** Default tool instance with stub AI service. */
export const suggestFixTool: Tool = createSuggestFixTool({
  aiService: {
    suggestFix: () =>
      Promise.resolve({
        fixType: 'use-different-port',
        suggestion: 'AI service not configured.',
        autoFixAvailable: false,
      }),
  },
});
