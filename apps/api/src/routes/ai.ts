// /api/v1/ai/* routes
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { AIServiceError } from '@flowcode/types';

// ────────────────────────────────────────────────────────────
//  Request Schemas (Zod validation on all inputs)
// ────────────────────────────────────────────────────────────

const GenerateBlockBodySchema = z.object({
  moduleName: z.string().min(1),
  moduleVersion: z.string().optional(),
  context: z
    .object({
      nodeCount: z.number().int().min(0),
      edgeCount: z.number().int().min(0),
    })
    .optional(),
});

const ValidateConnectionBodySchema = z.object({
  sourcePort: z.object({
    label: z.string().min(1),
    dataType: z.string().min(1),
    description: z.string().default(''),
  }),
  targetPort: z.object({
    label: z.string().min(1),
    dataType: z.string().min(1),
    description: z.string().default(''),
  }),
  pipelineContext: z.string().optional(),
});

// ────────────────────────────────────────────────────────────
//  Route Registration
// ────────────────────────────────────────────────────────────

/**
 * Registers AI-related routes.
 *
 * Routes follow backend-api.instructions.md:
 * - Thin handlers: validate → service → respond
 * - Response format: `{ success: true, data }` or `{ success: false, error }`
 * - Zod validation on all inputs
 */
export const registerAiRoutes = (
  app: FastifyInstance,
  opts: {
    aiService: {
      generateBlock: (params: unknown) => Promise<unknown>;
      validateConnection: (params: unknown) => Promise<unknown>;
    };
  },
): void => {
  // POST /api/v1/ai/generate-block
  app.post('/api/v1/ai/generate-block', async (request, reply) => {
    const parsed = GenerateBlockBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.message },
      });
    }

    try {
      const result = await opts.aiService.generateBlock(parsed.data);
      return await reply.send({ success: true, data: result });
    } catch (error: unknown) {
      if (error instanceof AIServiceError) {
        return await reply.status(502).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });

  // POST /api/v1/ai/validate-connection
  app.post('/api/v1/ai/validate-connection', async (request, reply) => {
    const parsed = ValidateConnectionBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.message },
      });
    }

    try {
      const result = await opts.aiService.validateConnection(parsed.data);
      return await reply.send({ success: true, data: result });
    } catch (error: unknown) {
      if (error instanceof AIServiceError) {
        return await reply.status(502).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });
};
