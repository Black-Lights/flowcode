import { z } from 'zod';

import { transpileGraph } from '@flowcode/code-gen';
import type { AgentContext, Tool } from '@flowcode/types';

import { createCodePreviewArtifact } from '../artifacts/code-preview-artifact';

const inputSchema = z.object({
  language: z.enum(['python']).default('python'),
});

const outputSchema = z.object({
  code: z.string(),
  blockMappings: z.array(
    z.object({
      nodeId: z.string(),
      startLine: z.number(),
      endLine: z.number(),
      variableName: z.string(),
    }),
  ),
  requirements: z.array(z.string()),
  hasGlueCodeSlots: z.boolean(),
  artifact: z.object({
    id: z.string(),
    type: z.literal('code-preview'),
  }),
});

/**
 * Transpiles the current graph into executable Python code with block mappings.
 *
 * Uses the `@flowcode/code-gen` transpiler. Returns the generated source,
 * per-block line-range mappings for canvas↔code sync, pip requirements,
 * a flag indicating whether glue-code slots exist, and a produced
 * CodePreviewArtifact for the artifact panel.
 */
export const generateCodeTool: Tool = {
  name: 'generate_code',
  description: 'Transpiles the current graph into executable Python code with block mappings.',
  inputSchema,
  outputSchema,
  // eslint-disable-next-line @typescript-eslint/require-await
  async execute(_input: unknown, context: AgentContext): Promise<unknown> {
    const result = transpileGraph(context.graph);

    const artifact = createCodePreviewArtifact({
      code: result.code,
      language: 'python',
      blockMappings: result.blockMappings.map((m) => ({
        nodeId: m.nodeId,
        startLine: m.startLine,
        endLine: m.endLine,
      })),
      relatedNodeIds: result.blockMappings.map((m) => m.nodeId),
    });

    return {
      code: result.code,
      blockMappings: result.blockMappings,
      requirements: result.requirements,
      hasGlueCodeSlots: result.glueCodeSlots.length > 0,
      artifact: { id: artifact.id, type: artifact.type },
    };
  },
};
