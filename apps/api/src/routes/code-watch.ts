import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';

import { WATCH_MESSAGE } from '@flowcode/types';
import type { WatchMessage } from '@flowcode/types';

import type { CodeGraphService } from '../services/code-graph-service';

/** A change lists at most this many file paths; the diff carries the rest of the story. */
const MAX_PATHS = 50;

export interface CodeWatchRouteDeps {
  graph: CodeGraphService;
}

/**
 * Registers `GET /api/v1/watch`, a WebSocket that tells the web app (and any agent that
 * listens) when the graph changed. On connect the server sends the state of the index;
 * after that, one `graph-changed` message per change on disk, with the diff as node IDs.
 * The socket only sends. It needs the session token like every other route.
 */
export const registerCodeWatchRoute = (app: FastifyInstance, deps: CodeWatchRouteDeps): void => {
  const sockets = new Set<WebSocket>();
  const send = (socket: WebSocket, message: WatchMessage): void => {
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
  };

  const stop = deps.graph.onChange((change) => {
    const message: WatchMessage = {
      type: WATCH_MESSAGE.GRAPH_CHANGED,
      paths: change.paths.slice(0, MAX_PATHS),
      diff: change.diff,
      status: deps.graph.getStatus(),
      tookMs: change.tookMs,
    };
    for (const socket of sockets) send(socket, message);
  });
  app.addHook('onClose', () => {
    stop();
    sockets.clear();
  });

  app.get('/api/v1/watch', { websocket: true }, (socket) => {
    sockets.add(socket);
    socket.on('close', () => {
      sockets.delete(socket);
    });
    send(socket, { type: WATCH_MESSAGE.HELLO, status: deps.graph.getStatus() });
  });
};
