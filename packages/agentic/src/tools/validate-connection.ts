import { z } from 'zod';

import { AI_TASK, classifyConnectionTask } from '@flowcode/ai-client';
import type { AgentContext, Tool } from '@flowcode/types';

// ============================================================
//  Input / Output Schemas
// ============================================================

export const validateConnectionInputSchema = z.object({
  sourcePortType: z.string(),
  targetPortType: z.string(),
  sourceBlock: z.object({
    displayName: z.string(),
    moduleName: z.string(),
  }),
  targetBlock: z.object({
    displayName: z.string(),
    moduleName: z.string(),
  }),
  sourcePort: z.object({
    name: z.string(),
    dataType: z.string(),
    description: z.string().optional(),
  }),
  targetPort: z.object({
    name: z.string(),
    dataType: z.string(),
    description: z.string().optional(),
  }),
});

export const validateConnectionOutputSchema = z.object({
  level: z.enum(['ok', 'warning', 'error']),
  message: z.string(),
  suggestedFix: z.string().nullable(),
  confidence: z.number().min(0).max(1),
  tier: z.enum(['rules', 'cloud']),
});

// ============================================================
//  Types
// ============================================================

type ValidateConnectionOutput = z.infer<typeof validateConnectionOutputSchema>;

export interface ValidateConnectionDeps {
  readonly aiService: {
    validateConnection: (params: {
      sourceBlock: { displayName: string; moduleName: string };
      sourcePort: { name: string; dataType: string; description?: string };
      targetBlock: { displayName: string; moduleName: string };
      targetPort: { name: string; dataType: string; description?: string };
    }) => Promise<{ level: string; message: string; suggestedFix?: string; confidence: number }>;
  };
  readonly typeCompatMatrix: Map<string, { level: string; message: string }>;
}

// ============================================================
//  Factory
// ============================================================

/**
 * Creates a validate_connection tool with dependency injection.
 * Uses 3-tier routing: rules engine for simple type checks, cloud AI for semantic analysis.
 * @param deps - Dependencies for AI service and type compatibility matrix.
 * @returns A Tool instance for connection validation.
 */
export const createValidateConnectionTool = (deps: ValidateConnectionDeps): Tool => ({
  name: 'validate_connection',
  description:
    'Validates whether a connection between two ports is semantically valid. ' +
    'Uses rules engine for simple type checks, Claude API for semantic analysis.',
  inputSchema: validateConnectionInputSchema,
  outputSchema: validateConnectionOutputSchema,

  execute: async (input: unknown, _context: AgentContext): Promise<ValidateConnectionOutput> => {
    const parsed = validateConnectionInputSchema.parse(input);

    // Tier 1: Rules engine — classify the connection task
    const task = classifyConnectionTask(parsed.sourcePortType, parsed.targetPortType);

    if (task === AI_TASK.VALIDATE_CONNECTION_SIMPLE) {
      const key = `${parsed.sourcePortType}→${parsed.targetPortType}`;
      const rule = deps.typeCompatMatrix.get(key);

      if (rule) {
        return {
          level: rule.level as 'ok' | 'warning' | 'error',
          message: rule.message,
          suggestedFix: null,
          confidence: 1.0,
          tier: 'rules',
        };
      }

      // Same type or 'any' — always OK
      if (
        parsed.sourcePortType === parsed.targetPortType ||
        parsed.sourcePortType === 'any' ||
        parsed.targetPortType === 'any'
      ) {
        return {
          level: 'ok',
          message: 'Port types are compatible.',
          suggestedFix: null,
          confidence: 1.0,
          tier: 'rules',
        };
      }
    }

    // Tier 3: Cloud AI — semantic analysis
    const aiResult = await deps.aiService.validateConnection({
      sourceBlock: parsed.sourceBlock,
      sourcePort: parsed.sourcePort,
      targetBlock: parsed.targetBlock,
      targetPort: parsed.targetPort,
    });

    return {
      level: aiResult.level as 'ok' | 'warning' | 'error',
      message: aiResult.message,
      suggestedFix: aiResult.suggestedFix ?? null,
      confidence: aiResult.confidence,
      tier: 'cloud',
    };
  },
});

// ============================================================
//  Default Instance (stub deps — for backward compat / registry)
// ============================================================

/** Default tool instance with empty deps (routes everything to rules). */
export const validateConnectionTool: Tool = createValidateConnectionTool({
  aiService: {
    validateConnection: () =>
      Promise.resolve({
        level: 'error',
        message: 'AI service not configured.',
        confidence: 0,
      }),
  },
  typeCompatMatrix: new Map(),
});
