#!/usr/bin/env node
/**
 * `flowcode <folder>`: opens a project folder as a code canvas, from any folder.
 *
 * It builds what is not built yet, starts one server that serves both the API and the
 * page, and prints the link to open. `flowcode index` and `flowcode query` are the
 * headless commands of the indexer and need no server.
 *
 * To have the command everywhere, run `npm link` once in the FlowCode repository.
 */

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = dirname(dirname(fileURLToPath(import.meta.url)));
const WEB_DIR = join(REPO, 'apps', 'web', 'dist');
const INDEXER_CLI = join(REPO, 'packages', 'indexer', 'dist', 'cli.js');
const FIRST_PORT = 3001;
const PORTS_TO_TRY = 20;
const HEADLESS = new Set(['index', 'query']);

const USAGE = `flowcode - see a code project as a canvas of blocks, and query it

Usage:
  flowcode <folder> [--port <n>] [--no-build]
      Opens the folder as a code canvas: starts the server and prints the link to open.
      "flowcode ." opens the folder you are in.
  flowcode index [folder] [--json] [--out <file>]
  flowcode query <what> <node...> [--root <folder>] [--graph <file>] [--json]
      Index a folder or ask its graph a question, with no server. "flowcode query" alone
      lists the questions.

Options:
  --port <n>   The port to serve on. Default: the first free one from ${FIRST_PORT}.
  --no-build   Do not check that the packages and the page are built.
`;

/**
 * Builds the packages the server loads and the page it serves. The build is cached: it
 * takes a second when nothing changed.
 * @param quiet - Say nothing unless the build fails.
 * @returns Whether the build worked.
 */
function build(quiet) {
  // One fixed command line, run by the shell: pnpm is a .cmd file on Windows. The quotes
  // keep `^` for turbo ("the packages api depends on"), which cmd.exe would swallow.
  const command =
    'pnpm turbo build --filter=web "--filter=api^..."' +
    (quiet ? ' --output-logs=errors-only' : '');
  const result = spawnSync(command, {
    cwd: REPO,
    shell: true,
    stdio: quiet ? ['ignore', 'ignore', 'pipe'] : 'inherit',
    encoding: 'utf8',
  });
  if (result.status !== 0 && quiet) process.stderr.write(result.stderr ?? '');
  return result.status === 0;
}

/** Resolves to true when nothing listens on the port on this machine. */
function isFree(port) {
  return new Promise((done) => {
    const probe = createServer();
    probe.once('error', () => done(false));
    probe.once('listening', () => probe.close(() => done(true)));
    probe.listen(port, '127.0.0.1');
  });
}

async function freePort(wanted) {
  if (wanted !== null) return wanted;
  for (let port = FIRST_PORT; port < FIRST_PORT + PORTS_TO_TRY; port++) {
    if (await isFree(port)) return port;
  }
  return null;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

async function main() {
  const args = process.argv.slice(2);
  const [first] = args;
  if (first === undefined || first === '--help' || first === '-h' || first === 'help') {
    process.stdout.write(USAGE);
    process.exit(first === undefined ? 2 : 0);
  }

  // The headless commands: the indexer's own command line, from where it was typed.
  if (HEADLESS.has(first)) {
    if (!existsSync(INDEXER_CLI) && !build(true)) fail('The indexer could not be built.');
    const child = spawn(process.execPath, [INDEXER_CLI, ...args], { stdio: 'inherit' });
    child.on('exit', (code) => process.exit(code ?? 1));
    return;
  }

  let folder = null;
  let port = null;
  let wantBuild = true;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--port') port = Number(args[++i]);
    else if (arg === '--no-build') wantBuild = false;
    else if (arg.startsWith('-')) fail(`Unknown option ${arg}\n\n${USAGE}`);
    else if (folder === null) folder = arg;
    else fail(`Only one folder can be opened at a time.\n\n${USAGE}`);
  }
  if (folder === null) fail(USAGE);
  if (port !== null && (!Number.isInteger(port) || port < 1 || port > 65535)) {
    fail('--port takes a number between 1 and 65535.');
  }

  const root = resolve(process.cwd(), folder);
  let isFolder = false;
  try {
    isFolder = statSync(root).isDirectory();
  } catch {
    isFolder = false;
  }
  if (!isFolder) fail(`Not a folder: ${root}`);

  if (wantBuild) {
    const firstTime = !existsSync(join(WEB_DIR, 'index.html'));
    // Said before the build, which is silent: a second when nothing changed, up to a
    // minute after FlowCode's own code did.
    console.log(
      firstTime
        ? 'Building FlowCode for the first time. This takes about a minute.'
        : 'Checking that FlowCode is built.',
    );
    if (!build(!firstTime)) fail('The build failed. The messages above say where.');
  }
  if (!existsSync(join(WEB_DIR, 'index.html'))) {
    fail('The page is not built. Run the command again without --no-build.');
  }

  const chosen = await freePort(port);
  if (chosen === null) {
    fail(
      `No free port from ${FIRST_PORT} to ${FIRST_PORT + PORTS_TO_TRY - 1}. Name one with --port.`,
    );
  }

  const env = {
    ...process.env,
    FLOWCODE_MODE: 'local',
    FLOWCODE_API_PORT: String(chosen),
    FLOWCODE_WEB_DIR: WEB_DIR,
    FLOWCODE_LOG_LEVEL: process.env.FLOWCODE_LOG_LEVEL ?? 'warn',
  };
  // The server resolves a relative folder from INIT_CWD when a package script sets it:
  // the folder is absolute here, and that variable must not mislead it.
  delete env.INIT_CWD;
  const server = spawn(
    process.execPath,
    ['--import=tsx', join('apps', 'api', 'src', 'local', 'main.ts'), root],
    { cwd: REPO, env, stdio: 'inherit' },
  );
  // Ctrl+C reaches the server too, which closes the shell and writes its cache: wait for it.
  process.on('SIGINT', () => undefined);
  server.on('exit', (code) => process.exit(code ?? 0));
}

await main();
