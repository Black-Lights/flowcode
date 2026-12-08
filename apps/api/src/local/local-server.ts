import { statSync } from 'node:fs';
import { resolve } from 'node:path';

import cors from '@fastify/cors';
import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';

import { APP_MODE } from '@flowcode/types';
import type { CodeGraph, HealthStatus } from '@flowcode/types';

import { PROJECT_ROOT_ENV, resolveTrustedOrigins } from '../config/mode';
import { createErrorHandler } from '../middleware/error-handler';
import { registerCodeGraphRoutes } from '../routes/code-graph';
import { createCodeGraphService } from '../services/code-graph-service';
import type { CodeGraphService } from '../services/code-graph-service';
import { createLayoutService } from '../services/layout-service';
import type { LayoutService } from '../services/layout-service';

import { LocalModeConfigError } from './errors';
import { createOriginGuard } from './origin-guard';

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
  /** Turns request logging on. Off in tests. */
  logger?: boolean;
  /** Builds the graph. Replaced in tests. */
  index?: (root: string) => Promise<CodeGraph>;
}

export interface LocalApp {
  app: FastifyInstance;
  graph: CodeGraphService;
  layout: LayoutService;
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
 * Indexing starts at once and runs in the background; until it finishes the graph routes
 * answer 503 `INDEX_NOT_READY` and `GET /index` reports `indexing`.
 *
 * @param options - The project folder and the web app's origins.
 * @returns The Fastify app, not yet listening, with its services.
 */
export async function buildLocalApp(options: LocalAppOptions): Promise<LocalApp> {
  const root = resolve(options.projectRoot);
  const app = Fastify({ logger: options.logger ?? false });

  app.setErrorHandler(createErrorHandler());

  // Refuse requests that do not come from the web app before anything else runs.
  app.addHook('onRequest', createOriginGuard({ allowedOrigins: options.allowedOrigins }));

  await app.register(cors, {
    origin: [...options.allowedOrigins],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
  });

  const graph = createCodeGraphService({
    root,
    ...(options.index ? { index: options.index } : {}),
  });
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

  void graph.reindex().then(() => {
    const status = graph.getStatus();
    if (status.error !== null) app.log.error(`Indexing ${root} failed: ${status.error}`);
    else app.log.info(`Indexed ${root} in ${String(status.durationMs)} ms`);
  });

  return { app, graph, layout };
}

/**
 * Starts local mode: resolves the project folder, builds the app and listens on the
 * loopback address.
 * @param options - The environment and command-line arguments.
 * @throws LocalModeConfigError when no usable project folder was given.
 */
export async function startLocalServer(options: StartLocalServerOptions): Promise<void> {
  const projectRoot = resolveProjectRoot(options);
  const port = Number(options.env['FLOWCODE_API_PORT']) || DEFAULT_PORT;

  const { app } = await buildLocalApp({
    projectRoot,
    allowedOrigins: resolveTrustedOrigins(options.env),
    logger: true,
  });
  await app.listen({ port, host: LOOPBACK_ADDRESS });
  app.log.info(`FlowCode local mode: serving ${projectRoot}`);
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
