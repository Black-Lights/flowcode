import type { FastifyInstance } from 'fastify';

import { SavePipelineRequestSchema } from '@flowcode/types';
import type { FlowGraph } from '@flowcode/types';

import { SourceWriteError } from '../local/errors';
import { savePipeline } from '../services/pipeline-export';

export interface CodePipelineRouteDeps {
  /** The project folder. */
  root: string;
}

/** A pipeline with its blocks and wires is larger than a usual request body. */
const BODY_LIMIT = 6 * 1024 * 1024;

/**
 * Registers `POST /api/v1/pipelines` of local mode: saves a pipeline built on the pipeline
 * canvas into the open project (`pipelines/<name>.py` and `.fc`). It writes into the
 * project folder, so like every route of the local server it is reachable only through
 * the origin guard and with the session token.
 */
export const registerCodePipelineRoute = (
  app: FastifyInstance,
  deps: CodePipelineRouteDeps,
): void => {
  app.post('/api/v1/pipelines', { bodyLimit: BODY_LIMIT }, (request) => {
    const parsed = SavePipelineRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new SourceWriteError(
        `The pipeline could not be read: ${issue?.path.join('.') ?? ''} ${issue?.message ?? ''}`.trim(),
      );
    }
    const { name, graph, overwrite } = parsed.data;
    // The schema checked the shape; the interface and the schema describe the same thing.
    const saved = savePipeline(deps.root, name, graph as unknown as FlowGraph, overwrite === true);
    return { success: true, data: saved };
  });
};
