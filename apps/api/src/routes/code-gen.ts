import type { FastifyInstance } from 'fastify';

import type { CodeValidationResult, CodeValidatorAIProvider } from '@flowcode/code-gen';
import { createCodeValidator, generateRequirementsTxt, transpileGraph } from '@flowcode/code-gen';
import type { FlowGraph } from '@flowcode/types';
import { FlowGraphSchema } from '@flowcode/types';

// ────────────────────────────────────────────────────────────
//  Helpers
// ────────────────────────────────────────────────────────────

/**
 * Converts a pipeline name into a safe filename.
 *
 * @param name - The raw pipeline name.
 * @returns A sanitised snake_case string safe for filenames.
 */
const sanitizeFilename = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || 'pipeline';

// ────────────────────────────────────────────────────────────
//  Route registration
// ────────────────────────────────────────────────────────────

/**
 * Registers code-generation routes under `/api/v1/code`.
 *
 * POST /api/v1/code/generate  — Transpile a FlowGraph into Python code.
 * POST /api/v1/code/export    — Generate .py + requirements.txt for download.
 * POST /api/v1/code/validate  — AI-powered validation of generated Python code.
 *
 * @param aiProvider - Optional AI provider for code validation. If absent, validate returns a skip notice.
 */
export const registerCodeGenRoutes = (
  app: FastifyInstance,
  aiProvider?: CodeValidatorAIProvider,
): void => {
  // ── POST /api/v1/code/generate ────────────────────────────
  app.post('/api/v1/code/generate', async (request, reply) => {
    const body = request.body as { graph?: unknown } | undefined;
    const parsed = FlowGraphSchema.safeParse(body?.graph);

    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'INVALID_GRAPH', message: parsed.error.message },
      });
    }

    try {
      // Cast is safe: Zod validated the shape; TS interface and schema match.
      const graph = parsed.data as unknown as FlowGraph;
      const result = transpileGraph(graph);

      return await reply.send({
        success: true,
        data: {
          code: result.code,
          blockMappings: result.blockMappings,
          requirements: result.requirements,
          glueCodeSlots: result.glueCodeSlots,
        },
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Code generation failed';
      return reply.status(500).send({
        success: false,
        error: { code: 'CODE_GEN_FAILED', message },
      });
    }
  });

  // ── POST /api/v1/code/export ──────────────────────────────
  app.post('/api/v1/code/export', async (request, reply) => {
    const body = request.body as { graph?: unknown } | undefined;
    const parsed = FlowGraphSchema.safeParse(body?.graph);

    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'INVALID_GRAPH', message: parsed.error.message },
      });
    }

    try {
      const graph = parsed.data as unknown as FlowGraph;
      const result = transpileGraph(graph);
      const requirementsTxt = generateRequirementsTxt(result.requirements);

      return await reply.send({
        success: true,
        data: {
          pythonCode: result.code,
          requirementsTxt,
          filename: `${sanitizeFilename(graph.name)}.py`,
        },
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Export failed';
      return reply.status(500).send({
        success: false,
        error: { code: 'EXPORT_FAILED', message },
      });
    }
  });

  // ── POST /api/v1/code/validate ────────────────────────────
  app.post('/api/v1/code/validate', async (request, reply) => {
    const body = request.body as { graph?: unknown; code?: string } | undefined;
    const parsed = FlowGraphSchema.safeParse(body?.graph);

    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'INVALID_GRAPH', message: parsed.error.message },
      });
    }

    const graph = parsed.data as unknown as FlowGraph;

    // Transpile if code not provided
    let code = typeof body?.code === 'string' ? body.code : '';
    if (!code) {
      try {
        const result = transpileGraph(graph);
        code = result.code;
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Transpilation failed';
        return reply.status(500).send({
          success: false,
          error: { code: 'TRANSPILE_FAILED', message },
        });
      }
    }

    if (!aiProvider) {
      return reply.send({
        success: true,
        data: {
          valid: true,
          issues: [],
          skipped: true,
          reason: 'No AI provider configured. Set FLOWCODE_CLAUDE_API_KEY to enable AI code validation.',
        } satisfies CodeValidationResult & { skipped: boolean; reason: string },
      });
    }

    try {
      const validator = createCodeValidator(aiProvider);
      const result = await validator.validate(code, graph);

      return await reply.send({
        success: true,
        data: result,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'AI validation failed';
      return reply.status(500).send({
        success: false,
        error: { code: 'VALIDATION_FAILED', message },
      });
    }
  });
};
