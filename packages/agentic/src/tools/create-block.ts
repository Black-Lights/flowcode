import { nanoid } from 'nanoid';
import { z } from 'zod';

import type { AgentContext, ModuleDefinition, Tool } from '@flowcode/types';

// ============================================================
//  Zod Schemas
// ============================================================

export const createBlockInputSchema = z.object({
  moduleName: z.string().min(1).describe('Fully qualified module name, e.g., pandas.read_csv'),
  moduleVersion: z.string().optional().describe('Package version, e.g., 2.1.0'),
  pipelineContext: z
    .object({
      nodeCount: z.number().int().min(0),
      edgeCount: z.number().int().min(0),
    })
    .optional(),
});

export const createBlockOutputSchema = z.object({
  moduleDefinition: z.object({
    id: z.string(),
    name: z.string(),
    displayName: z.string(),
    description: z.string(),
    category: z.string(),
    packageName: z.string(),
    defaultPorts: z.array(
      z.object({
        id: z.string(),
        label: z.string(),
        direction: z.enum(['input', 'output']),
        dataType: z.string(),
        required: z.boolean(),
        description: z.string(),
      }),
    ),
    defaultParameters: z.array(z.unknown()).optional(),
    tags: z.array(z.string()),
    popularity: z.number(),
  }),
  confidence: z.number().min(0).max(100),
  source: z.enum(['static', 'cache', 'ai-generated']),
});

type CreateBlockInput = z.infer<typeof createBlockInputSchema>;
type CreateBlockOutput = z.infer<typeof createBlockOutputSchema>;

// ============================================================
//  Confidence Scoring
// ============================================================

/**
 * Calculates a confidence score for an AI-generated module definition.
 *
 * Factors:
 * - 60 base (any AI generation)
 * - +15 if port count is between 1 and 20
 * - +10 if description is meaningful (>20 chars)
 * - +5 if tags are present
 * - Max 95 (AI never reaches 100%)
 */
export const calculateConfidence = (def: Partial<ModuleDefinition>): number => {
  let score = 60;

  const portCount = def.defaultPorts?.length ?? 0;
  if (portCount > 0 && portCount <= 20) score += 15;

  if (def.description && def.description.length > 20) score += 10;

  if (def.tags && def.tags.length > 0) score += 5;

  return Math.min(score, 95);
};

// ============================================================
//  Tool Factory
// ============================================================

/**
 * Creates the `create_block` tool instance.
 * Dependencies are injected so the tool is testable with mocks.
 *
 * 3-tier routing:
 * 1. Static module index (instant, 100% confidence)
 * 2. Response cache (instant, same confidence as when generated)
 * 3. AI generation (Claude API, <3s)
 */
export const createCreateBlockTool = (deps: {
  staticModules: Map<string, ModuleDefinition>;
  aiService: {
    generateBlock: (params: {
      moduleName: string;
      moduleVersion?: string;
      context?: { nodeCount: number; edgeCount: number };
    }) => Promise<unknown>;
  };
  cache: {
    get: (key: string) => unknown;
    set: (key: string, data: unknown) => void;
    blockKey: (name: string, version?: string) => string;
  };
}): Tool => ({
  name: 'create_block',
  description:
    'Creates a new block on the canvas with AI-generated ports. ' +
    'Checks static module index first (instant), then cache, then AI. ' +
    'Returns a ModuleDefinition with ports, parameters, and confidence score.',
  inputSchema: createBlockInputSchema,
  outputSchema: createBlockOutputSchema,

  execute: async (input: unknown, _context: AgentContext): Promise<CreateBlockOutput> => {
    const parsed = input as CreateBlockInput;
    const { moduleName, moduleVersion, pipelineContext } = parsed;

    // Tier 1: Static module index (instant, 100% confidence)
    const staticDef = deps.staticModules.get(moduleName);
    if (staticDef) {
      return {
        moduleDefinition: { ...staticDef },
        confidence: 100,
        source: 'static',
      };
    }

    // Tier 2: Response cache (instant, same confidence as when generated)
    const cacheKey = deps.cache.blockKey(moduleName, moduleVersion);
    const cached = deps.cache.get(cacheKey);
    if (cached) {
      return cached as CreateBlockOutput;
    }

    // Tier 3: AI generation (Claude API, <3s)
    const aiResult = await deps.aiService.generateBlock({
      moduleName,
      moduleVersion,
      context: pipelineContext,
    });

    const aiDef = aiResult as Partial<ModuleDefinition>;
    const confidence = calculateConfidence(aiDef);

    const result: CreateBlockOutput = {
      moduleDefinition: {
        id: nanoid(10),
        name: aiDef.name ?? moduleName,
        displayName: aiDef.displayName ?? moduleName,
        description: aiDef.description ?? '',
        category: aiDef.category ?? 'custom',
        packageName: aiDef.packageName ?? moduleName.split('.')[0] ?? moduleName,
        defaultPorts: aiDef.defaultPorts ?? [],
        defaultParameters: aiDef.defaultParameters,
        tags: aiDef.tags ?? [],
        popularity: aiDef.popularity ?? 50,
      },
      confidence,
      source: 'ai-generated',
    };

    // Cache for next time
    deps.cache.set(cacheKey, result);

    return result;
  },
});
