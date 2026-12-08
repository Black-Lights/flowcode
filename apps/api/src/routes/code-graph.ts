import type { FastifyInstance } from 'fastify';

import { LEVEL_VIEW_MODE, SaveLayoutRequestSchema, SaveSourceRequestSchema } from '@flowcode/types';
import type {
  IndexStatus,
  LevelPosition,
  LevelView,
  NodeDetails,
  NodeSource,
  SaveLayoutResult,
  SaveSourceResult,
  SearchResult,
  SeenResult,
} from '@flowcode/types';

import { LayoutValidationError, SourceWriteError } from '../local/errors';
import { LAYOUT_SCOPE } from '../services/code-graph-service';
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
  /** `view=groups` asks for a large level as its virtual groups. */
  Querystring: { view?: string };
}

interface SearchQuery {
  Querystring: { q?: string; limit?: string };
}

interface Envelope<T> {
  success: true;
  data: T;
}

const ok = <T>(data: T): Envelope<T> => ({ success: true, data });

/** A source file may be as large as the indexer reads (2 MB), plus the JSON around it. */
const SOURCE_BODY_LIMIT = 6 * 1024 * 1024;

// ============================================================
//  Route registration
// ============================================================

/**
 * Registers the code canvas routes of local mode under `/api/v1`.
 *
 * GET    /index            State and summary of the in-memory index.
 * POST   /index            Index the project folder again.
 * GET    /graph/:nodeId    One level: the node's children, lifted edges, saved positions.
 *                          `?view=groups` gives a large level as its virtual groups, and
 *                          a group's ID in place of the node ID gives that group's level.
 * GET    /search?q=        Nodes of the whole project matching a name or a path.
 * POST   /seen/:nodeId     Mark the changes in a node (or group) as looked at.
 * POST   /seen             Mark every change in the project as looked at.
 * GET    /node/:nodeId     One node as a block: rolled-up calls and edges across its boundary.
 * GET    /source/:nodeId   Text of the node's file and the node's range in it.
 * PUT    /source/:nodeId   Write the edited file, unless it changed on disk meanwhile.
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
    const groups = request.query.view === LEVEL_VIEW_MODE.GROUPS;
    const view = graph.getLevel(request.params.nodeId, { groups });
    const keys = graph.getLayoutKeys(request.params.nodeId, LAYOUT_SCOPE.ANY);
    const stored = layout.getPositions([...keys.values()]);
    const positions: Record<string, LevelPosition> = {};
    for (const block of view.blocks) {
      const position = stored[keys.get(block.node.id) ?? ''];
      if (position) positions[block.node.id] = position;
    }
    return ok({ ...view, positions });
  });

  app.get<SearchQuery>('/api/v1/search', (request): Envelope<SearchResult> => {
    const limit = Number(request.query.limit);
    return ok(
      graph.search(request.query.q ?? '', Number.isFinite(limit) && limit > 0 ? limit : undefined),
    );
  });

  app.post<NodeParams>(
    '/api/v1/seen/:nodeId',
    (request): Envelope<SeenResult> => ok({ unseenChanges: graph.markSeen(request.params.nodeId) }),
  );

  app.post('/api/v1/seen', (): Envelope<SeenResult> => ok({ unseenChanges: graph.markSeen(null) }));

  app.get<NodeParams>(
    '/api/v1/node/:nodeId',
    (request): Envelope<NodeDetails> => ok(graph.getDetails(request.params.nodeId)),
  );

  app.get<NodeParams>(
    '/api/v1/source/:nodeId',
    (request): Envelope<NodeSource> => ok(graph.getSource(request.params.nodeId)),
  );

  app.put<NodeParams>(
    '/api/v1/source/:nodeId',
    { bodyLimit: SOURCE_BODY_LIMIT },
    (request): Envelope<SaveSourceResult> => {
      const parsed = SaveSourceRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new SourceWriteError(
          `Invalid save: ${parsed.error.issues[0]?.message ?? 'malformed body'}`,
        );
      }
      return ok(graph.saveSource(request.params.nodeId, parsed.data.text, parsed.data.baseHash));
    },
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
    const keys = graph.getLayoutKeys(request.params.nodeId, LAYOUT_SCOPE.ANY);
    const toStore: Record<string, LevelPosition> = {};
    const strangers: string[] = [];
    for (const [id, position] of Object.entries(parsed.data.positions)) {
      const key = keys.get(id);
      if (key === undefined) strangers.push(id);
      else toStore[key] = position;
    }
    if (strangers.length > 0) {
      throw new LayoutValidationError(
        `${String(strangers.length)} position(s) are not blocks of ${request.params.nodeId}`,
        { nodeId: request.params.nodeId, unknown: strangers.slice(0, 10) },
      );
    }
    return ok({ saved: layout.setPositions(toStore) });
  });

  app.delete<NodeParams>('/api/v1/layout/:nodeId', (request): Envelope<SaveLayoutResult> => {
    // The groups view and the view of all blocks of one level are arranged separately.
    const scope =
      request.query.view === LEVEL_VIEW_MODE.GROUPS ? LAYOUT_SCOPE.GROUPS : LAYOUT_SCOPE.BLOCKS;
    layout.clearPositions([...graph.getLayoutKeys(request.params.nodeId, scope).values()]);
    return ok({ saved: 0 });
  });
};
