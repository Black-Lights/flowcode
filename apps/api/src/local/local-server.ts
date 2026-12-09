import { statSync } from 'node:fs';
import { resolve } from 'node:path';

import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';

import { APP_MODE, LOCAL_WS_PROTOCOL, SESSION_TOKEN_HASH_KEY } from '@flowcode/types';
import type { CodeGraph, HealthStatus } from '@flowcode/types';

import { PROJECT_ROOT_ENV, TRUSTED_ORIGINS_ENV, resolveTrustedOrigins } from '../config/mode';
import { createErrorHandler } from '../middleware/error-handler';
import { registerCodeGenRoutes } from '../routes/code-gen';
import { registerCodeGraphRoutes } from '../routes/code-graph';
import { registerCodePipelineRoute } from '../routes/code-pipelines';
import { registerCodeTerminalRoute } from '../routes/code-terminal';
import { registerCodeWatchRoute } from '../routes/code-watch';
import { createCodeGraphService } from '../services/code-graph-service';
import type { CodeGraphService } from '../services/code-graph-service';
import { createLayoutService } from '../services/layout-service';
import type { LayoutService } from '../services/layout-service';
import { createTerminalService } from '../services/terminal-service';
import type { TerminalService, TerminalServiceOptions } from '../services/terminal-service';

import { LocalModeConfigError } from './errors';
import { createOriginGuard } from './origin-guard';
import { createProjectWatcher } from './project-watcher';
import type { ProjectWatcher } from './project-watcher';
import { createSessionToken, createTokenGuard } from './session-token';
import { hasWebApp, registerWebApp } from './web-app';

const DEFAULT_PORT = 3001;

/** Local mode has no accounts, so it listens on this machine only. */
const LOOPBACK_ADDRESS = '127.0.0.1';

// ============================================================
//  Types
// ============================================================

export interface LocalAppOptions {
  /** The project folder to serve. */
  projectRoot: string;
  /** Origins the web app is served from. */
  allowedOrigins: readonly string[];
  /** Turns request logging on, or sets the level to log from. Off in tests. */
  logger?: boolean | { level: string };
  /**
   * Folder of the built web app (`apps/web/dist`). When given, the server serves the app
   * itself, so no second server is needed for the page.
   */
  webDir?: string;
  /** Builds the graph. Replaced in tests. */
  index?: (root: string) => Promise<CodeGraph>;
  /** The session token. A new random one is made when omitted; tests pass a fixed one. */
  token?: string;
  /**
   * Watch the folder and rebuild the graph when files change. On when the server is
   * started for use; off by default here, so a test decides when the graph changes.
   */
  watch?: boolean;
  /**
   * Keep the facts of every file in the project's `.flowcode/cache/` folder, so the next
   * start reads only what changed. On when the server is started for use; off by default
   * here, so a test writes nothing into the folder it serves.
   */
  cache?: boolean;
  /**
   * Serve the built-in terminal: a shell in the project folder. Off unless asked for.
   * The options choose the shell and its environment; tests pass a fake one.
   */
  terminal?: Partial<TerminalServiceOptions> | false;
}

export interface LocalApp {
  app: FastifyInstance;
  graph: CodeGraphService;
  layout: LayoutService;
  /** The token every request to this app must carry. */
  token: string;
  /** The file watcher, or null when the app was built without one. */
  watcher: ProjectWatcher | null;
  /** The built-in terminal, or null when the app was built without one. */
  terminal: TerminalService | null;
}

export interface StartLocalServerOptions {
  env: Record<string, string | undefined>;
  /** Command-line arguments after the script name. The first one is the project folder. */
  args: readonly string[];
}

// ============================================================
//  App
// ============================================================

/**
 * Builds the local-mode server for one project folder: the code canvas routes and
 * nothing that needs an account. Auth, quota, the database, file storage and the job
 * queue are not loaded.
 *
 * Every request, HTTP or WebSocket, must come from the web app's origin (or from a program
 * that is not a browser) and must carry the session token.
 *
 * Indexing starts at once and runs in the background; until it finishes the graph routes
 * answer 503 `INDEX_NOT_READY` and `GET /index` reports `indexing`.
 *
 * @param options - The project folder and the web app's origins.
 * @returns The Fastify app, not yet listening, with its services.
 */
export async function buildLocalApp(options: LocalAppOptions): Promise<LocalApp> {
  const root = resolve(options.projectRoot);
  const token = options.token ?? createSessionToken();
  const app = Fastify({
    logger: options.logger ?? false,
    // Sockets stay open for hours; closing the server must not wait for them.
    forceCloseConnections: true,
  });

  app.setErrorHandler(createErrorHandler());

  // The WebSocket plugin is registered before the guards on purpose. Its own first hook
  // only notes that a request is an upgrade; when a guard then refuses the request, the
  // plugin knows to destroy the socket. With the guards first, a refused upgrade would
  // leave its socket open and the server could not shut down.
  await app.register(websocket, {
    options: {
      // The client offers the protocol and the token; only the protocol is answered, so
      // the token is never echoed back.
      handleProtocols: (protocols: Set<string>) =>
        protocols.has(LOCAL_WS_PROTOCOL) ? LOCAL_WS_PROTOCOL : false,
    },
  });

  // Refuse requests that do not come from the web app, then requests that do not carry
  // this run's token. Both hooks run for every HTTP request and for every WebSocket
  // upgrade, before a route or a socket handler is reached.
  app.addHook('onRequest', createOriginGuard({ allowedOrigins: options.allowedOrigins }));
  app.addHook('onRequest', createTokenGuard(token));

  await app.register(cors, {
    origin: [...options.allowedOrigins],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  const graph = createCodeGraphService({
    root,
    cache: options.cache === true,
    ...(options.index ? { index: options.index } : {}),
  });
  app.addHook('onClose', () => graph.saveCache());
  const layout = createLayoutService({
    root,
    warn: (message) => {
      app.log.warn(message);
    },
  });

  app.get('/api/v1/health', (): { success: true; data: HealthStatus } => ({
    success: true,
    data: { status: 'ok', mode: APP_MODE.LOCAL },
  }));
  registerCodeGraphRoutes(app, { graph, layout });
  // The pipeline canvas works in local mode too: it turns blocks into Python here, with
  // no account and no AI, and saves the result into the open project.
  registerCodeGenRoutes(app);
  registerCodePipelineRoute(app, { root });
  // Last, and for paths outside the API only: the page and its files.
  if (options.webDir !== undefined) registerWebApp(app, options.webDir);

  // Saved positions follow nodes whose file was moved or renamed. This listener is added
  // before the change stream's, so a client that reloads a level finds them in place.
  graph.onChange((change) => {
    const renamed = layout.rekey(change.diff.moved);
    if (renamed > 0) app.log.info(`Moved ${String(renamed)} saved position(s) to new node IDs`);
  });
  registerCodeWatchRoute(app, { graph });

  // The terminal is the user's shell. It is registered here, after the two guards, and
  // its socket is refused like any other request without the origin and the token.
  let terminal: TerminalService | null = null;
  if (options.terminal !== undefined && options.terminal !== false) {
    terminal = createTerminalService({ cwd: root, env: process.env, ...options.terminal });
    registerCodeTerminalRoute(app, { terminal });
  }

  let watcher: ProjectWatcher | null = null;
  if (options.watch === true) {
    watcher = createProjectWatcher({
      root,
      onChange: (paths, firstSeenAt) => {
        void graph.applyChanges(paths).then((change) => {
          if (!change) return;
          const { added, removed, changed, moved } = change.diff;
          app.log.info(
            `${String(paths.length)} file(s) changed: ${String(added.length)} added, ` +
              `${String(removed.length)} removed, ${String(changed.length)} changed, ` +
              `${String(moved.length)} moved node(s); graph updated ` +
              `${String(Math.round(performance.now() - firstSeenAt))} ms after the first file event`,
          );
        });
      },
    });
    const watching = watcher;
    app.addHook('onClose', () => watching.close());
  }

  void graph.reindex().then(() => {
    const status = graph.getStatus();
    if (status.error !== null) app.log.error(`Indexing ${root} failed: ${status.error}`);
    else app.log.info(`Indexed ${root} in ${String(status.durationMs)} ms`);
  });

  return { app, graph, layout, token, watcher, terminal };
}

/**
 * The link that opens the web app with the session token. The token is in the fragment,
 * which a browser keeps to itself: it is not sent to the web server and is not logged.
 * @param webOrigin - Where the web app is served, e.g. `http://localhost:5173`.
 */
export function sessionLink(webOrigin: string, token: string): string {
  return `${webOrigin.replace(/\/+$/, '')}/#${SESSION_TOKEN_HASH_KEY}=${token}`;
}

/** Environment variable with the folder of the built web app to serve with the API. */
export const WEB_DIR_ENV = 'FLOWCODE_WEB_DIR';

/** Environment variable with the level to log from (`info` when unset). */
export const LOG_LEVEL_ENV = 'FLOWCODE_LOG_LEVEL';

/**
 * Starts local mode: resolves the project folder, builds the app and listens on the
 * loopback address.
 * @param options - The environment and command-line arguments.
 * @throws LocalModeConfigError when no usable project folder was given.
 */
export async function startLocalServer(options: StartLocalServerOptions): Promise<void> {
  const projectRoot = resolveProjectRoot(options);
  const port = Number(options.env['FLOWCODE_API_PORT']) || DEFAULT_PORT;

  // With a built web app to serve, the page comes from this server itself and its origin
  // is this server's. Without one, the page comes from the dev server.
  const webDir = options.env[WEB_DIR_ENV];
  const servesPage = webDir !== undefined && webDir !== '' && hasWebApp(webDir);
  const ownOrigins = [`http://localhost:${String(port)}`, `http://127.0.0.1:${String(port)}`];
  // The dev server's origin is trusted only when the page comes from it. With a page of
  // its own the server trusts itself, and what the environment names besides.
  const named = (options.env[TRUSTED_ORIGINS_ENV] ?? '').trim() !== '';
  const allowedOrigins = servesPage
    ? [...ownOrigins, ...(named ? resolveTrustedOrigins(options.env) : [])]
    : resolveTrustedOrigins(options.env);
  const token = createSessionToken();
  const level = options.env[LOG_LEVEL_ENV];
  const { app, graph } = await buildLocalApp({
    projectRoot,
    allowedOrigins,
    token,
    logger: level === undefined || level === '' ? true : { level },
    ...(servesPage ? { webDir } : {}),
    watch: true,
    cache: true,
    // Programs run in the terminal, a coding agent for one, can ask this server about the
    // code instead of reading files: they are given its address and the session token.
    terminal: {
      extraEnv: {
        FLOWCODE_API_URL: `http://${LOOPBACK_ADDRESS}:${String(port)}/api/v1`,
        FLOWCODE_TOKEN: token,
      },
    },
  });
  await app.listen({ port, host: LOOPBACK_ADDRESS });
  app.log.info(`FlowCode local mode: serving ${projectRoot}`);
  // When the request log is turned down, the one line a person waits for is still said.
  if (level !== undefined && level !== '' && level !== 'info') {
    process.stdout.write(`Indexing ${projectRoot}\n`);
    void graph.reindex().then(() => {
      const status = graph.getStatus();
      process.stdout.write(
        status.error === null
          ? `Indexed ${String(status.summary?.files ?? 0)} files in ${String(status.durationMs ?? 0)} ms\n`
          : `Indexing failed: ${status.error}\n`,
      );
    });
  }
  // Ctrl+C closes the app first: the shell is ended and the fact cache is written.
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      void app.close().finally(() => process.exit(0));
    });
  }
  // Printed once, outside the request log, like the link a notebook server prints.
  const [webOrigin] = allowedOrigins;
  if (webOrigin !== undefined) {
    process.stdout.write(
      '\nOpen the canvas with this link. It carries the token of this session:\n' +
        `  ${sessionLink(webOrigin, token)}\n\n`,
    );
  }
}

/**
 * Finds the project folder: the first command-line argument, else `FLOWCODE_PROJECT_ROOT`.
 * A relative path is resolved from where the command was typed.
 * @throws LocalModeConfigError when none is given or it is not a folder.
 */
export function resolveProjectRoot(options: StartLocalServerOptions): string {
  const given = options.args.find((arg) => !arg.startsWith('-')) ?? options.env[PROJECT_ROOT_ENV];
  if (given === undefined || given.trim() === '') {
    throw new LocalModeConfigError(
      `Local mode needs a project folder: pass it as an argument or set ${PROJECT_ROOT_ENV}`,
    );
  }
  // pnpm runs scripts from the package folder and keeps the caller's folder in INIT_CWD.
  const root = resolve(options.env['INIT_CWD'] ?? process.cwd(), given);
  let isFolder = false;
  try {
    isFolder = statSync(root).isDirectory();
  } catch {
    isFolder = false;
  }
  if (!isFolder) throw new LocalModeConfigError(`Not a folder: ${root}`);
  return root;
}
