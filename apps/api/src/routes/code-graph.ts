import type { FastifyInstance } from 'fastify';

import { SaveLayoutRequestSchema } from '@flowcode/types';
import type {
  IndexStatus,
  LevelView,
  NodeDetails,
  NodeSource,
  SaveLayoutResult,
} from '@flowcode/types';

import { LayoutValidationError } from '../local/errors';
import type { CodeGraphService } from '../services/code-graph-service';
import type { LayoutService } from '../services/layout-service';

// ============================================================
//  Types
// ============================================================

export interface CodeGraphRouteDeps {
  graph: CodeGraphService;
  layout: LayoutService;
}

/** Node IDs travel URL-encoded as one path segment, e.g. `py%3Asrc%2Fapp.py%3A%3Amain`. */
interface NodeParams {
  Params: { nodeId: string };
}

interface Envelope<T> {
  success: true;
  data: T;
}

const ok = <T>(data: T): Envelope<T> => ({ success: true, data });

// ============================================================
//  Route registration
// ============================================================

/**
 * Registers the code canvas routes of local mode under `/api/v1`.
 *
 * GET    /index            State and summary of the in-memory index.
 * POST   /index            Index the project folder again.
 * GET    /graph/:nodeId    One level: the node's children, lifted edges, saved positions.
 * GET    /node/:nodeId     One node as a block: rolled-up calls and edges across its boundary.
 * GET    /source/:nodeId   Text of the node's file and the node's range in it.
 * PUT    /layout/:nodeId   Save positions of blocks of that node's level.
 * DELETE /layout/:nodeId   Forget the saved positions of that node's level.
 *
 * Errors are thrown and mapped to responses by the error handler.
 */
export const registerCodeGraphRoutes = (app: FastifyInstance, deps: CodeGraphRouteDeps): void => {
  const { graph, layout } = deps;

  app.get('/api/v1/index', (): Envelope<IndexStatus> => ok(graph.getStatus()));

  app.post('/api/v1/index', async (_request, reply) => {
    // Indexing a large project takes seconds: start it and let the client poll GET /index.
    void graph.reindex();
    return reply.status(202).send(ok(graph.getStatus()));
  });

  app.get<NodeParams>('/api/v1/graph/:nodeId', (request): Envelope<LevelView> => {
    const view = graph.getLevel(request.params.nodeId);
    const positions = layout.getPositions(view.blocks.map((block) => block.node.id));
    return ok({ ...view, positions });
  });

  app.get<NodeParams>(
    '/api/v1/node/:nodeId',
    (request): Envelope<NodeDetails> => ok(graph.getDetails(request.params.nodeId)),
  );

  app.get<NodeParams>(
    '/api/v1/source/:nodeId',
    (request): Envelope<NodeSource> => ok(graph.getSource(request.params.nodeId)),
  );

  app.put<NodeParams>('/api/v1/layout/:nodeId', (request): Envelope<SaveLayoutResult> => {
    const parsed = SaveLayoutRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new LayoutValidationError(
        `Invalid layout: ${parsed.error.issues[0]?.message ?? 'malformed body'}`,
      );
    }
    // Only blocks of this level may be placed, so a request cannot fill the sidecar with
    // arbitrary keys.
    const children = new Set(graph.getChildIds(request.params.nodeId));
    const strangers = Object.keys(parsed.data.positions).filter((id) => !children.has(id));
    if (strangers.length > 0) {
      throw new LayoutValidationError(
        `${String(strangers.length)} position(s) are not blocks of ${request.params.nodeId}`,
        { nodeId: request.params.nodeId, unknown: strangers.slice(0, 10) },
      );
    }
    return ok({ saved: layout.setPositions(parsed.data.positions) });
  });

  app.delete<NodeParams>('/api/v1/layout/:nodeId', (request): Envelope<SaveLayoutResult> => {
    layout.clearPositions(graph.getChildIds(request.params.nodeId));
    return ok({ saved: 0 });
  });
};
