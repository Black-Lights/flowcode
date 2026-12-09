import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

/**
 * Serves the built web app from the local server, so that one process on one port is the
 * whole of FlowCode on a machine: `flowcode <folder>` starts it and prints one link.
 *
 * Only the app's own files are served: scripts, styles and the page. They hold no project
 * data and no secret, so they are given without the session token, like any page a server
 * serves before its user has signed in. Everything under `/api/` still needs the token,
 * and the origin guard still applies to every request.
 */

/** Paths that belong to the API, which this module never answers. */
export const API_PREFIX = '/api/';

const PAGE = 'index.html';

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

/**
 * Tells whether a request asks for the app's own files and not for the API: a plain read
 * (`GET` or `HEAD`) of a path outside `/api/`. Such a request needs no session token.
 *
 * A WebSocket upgrade is a `GET` too, and it is never one of these: a socket carries
 * data both ways for as long as it is open, wherever it was opened.
 */
export function isWebAppRequest(
  request: Pick<FastifyRequest, 'method' | 'url'> & { headers?: FastifyRequest['headers'] },
): boolean {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;
  if (request.headers?.upgrade !== undefined) return false;
  return !pathOf(request.url).startsWith(API_PREFIX);
}

/**
 * Finds the file of the built app a URL path names.
 * @param dir - Absolute path of the build folder.
 * @param urlPath - The path of the request, without query.
 * @returns The file; the page itself for a path with no file behind it and no extension
 *   (the app routes inside the page); null for a missing file or a path that leaves the
 *   folder.
 */
export function resolveWebFile(dir: string, urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const root = resolve(dir);
  const target = resolve(root, `.${decoded.startsWith('/') ? decoded : `/${decoded}`}`);
  if (target !== root && !target.startsWith(root + sep)) return null;
  if (target !== root && isFile(target)) return target;
  // A path that names no file: the page, unless it was asking for a file by extension.
  if (target === root || extname(target) === '') {
    const page = join(root, PAGE);
    return isFile(page) ? page : null;
  }
  return null;
}

/**
 * Registers the route that serves the built web app.
 * @param app - The local server. Register this after the guards and the API routes.
 * @param dir - The folder of the build (`apps/web/dist`).
 */
export function registerWebApp(app: FastifyInstance, dir: string): void {
  const serve = (request: FastifyRequest, reply: FastifyReply): FastifyReply => {
    const path = pathOf(request.url);
    const file = path.startsWith(API_PREFIX) ? null : resolveWebFile(dir, path);
    if (file === null) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: `Nothing is served at ${path}` },
      });
    }
    const hashed = file.includes(`${sep}assets${sep}`);
    void reply
      .header(
        'Content-Type',
        CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      )
      .header('X-Content-Type-Options', 'nosniff')
      // The page is never shown inside a frame of another page.
      .header('X-Frame-Options', 'DENY')
      // A file under assets/ has its content's hash in its name; the page must be asked
      // for again every time, or a new build would never be seen.
      .header('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
    return reply.send(createReadStream(file));
  };
  app.get('/*', serve);
}

/** Whether a folder holds a built web app. */
export function hasWebApp(dir: string): boolean {
  return existsSync(join(dir, PAGE));
}

function pathOf(url: string): string {
  const end = url.search(/[?#]/);
  return end === -1 ? url : url.slice(0, end);
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}
