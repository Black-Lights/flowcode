import type { FastifyReply, FastifyRequest } from 'fastify';

import { isWebAppRequest } from './web-app';

/**
 * Local mode has no accounts, so the only thing between a web page and the user's source
 * code is where the request comes from. This guard lets a request through only when it
 * comes from the web app itself or from a program that is not a browser.
 */

/** Host names that mean "this machine". */
const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * `Sec-Fetch-Site` values a browser sends for a request with no `Origin` header that the
 * web app or the user made: the app's own page, or an address typed by the user.
 */
const OWN_FETCH_SITES: ReadonlySet<string> = new Set(['same-origin', 'none']);

export interface OriginGuardOptions {
  /** Origins the web app is served from, e.g. `http://localhost:5173`. */
  allowedOrigins: readonly string[];
}

export type OriginVerdict = { allowed: true } | { allowed: false; reason: string };

type HeaderValue = string | string[] | undefined;

/**
 * Decides whether a request may reach the local API.
 *
 * 1. `Host` must name this machine. A page on another domain that resolves to 127.0.0.1
 *    (DNS rebinding) sends its own domain as the host and is refused.
 * 2. A request with an `Origin` header must come from the web app's origin.
 * 3. A request with no `Origin` is refused when the browser says another site made it
 *    (`Sec-Fetch-Site`). Programs that are not browsers send neither header and pass.
 *    One request another site may make: opening the web app's page in a tab of its own,
 *    as a link in a chat or a web terminal does. The page holds no project data, and it
 *    is not given to a frame or as a script of another page.
 *
 * @param headers - The request headers, with lower-case names.
 * @param options - The web app's origins.
 * @param request - The method and URL, to know a request for the web app's page.
 * @returns Whether the request is allowed, and why not.
 */
export function checkRequestOrigin(
  headers: Record<string, HeaderValue>,
  options: OriginGuardOptions,
  request?: Pick<FastifyRequest, 'method' | 'url'>,
): OriginVerdict {
  // The headers are passed on, so that an upgrade to a socket is never taken for a page.
  const asked = request ? { method: request.method, url: request.url, headers } : undefined;
  const host = first(headers['host']);
  if (host === undefined || !LOOPBACK_HOSTS.has(hostName(host))) {
    return { allowed: false, reason: 'The Host header does not name this machine' };
  }

  const origin = first(headers['origin']);
  if (origin !== undefined) {
    const allowed = options.allowedOrigins.map(normalizeOrigin);
    return allowed.includes(normalizeOrigin(origin))
      ? { allowed: true }
      : { allowed: false, reason: 'The Origin header is not the web app' };
  }

  const site = first(headers['sec-fetch-site'])?.toLowerCase();
  if (site !== undefined && !OWN_FETCH_SITES.has(site)) {
    const opensPage =
      asked !== undefined &&
      isWebAppRequest(asked) &&
      first(headers['sec-fetch-mode'])?.toLowerCase() === 'navigate' &&
      first(headers['sec-fetch-dest'])?.toLowerCase() === 'document';
    if (!opensPage) return { allowed: false, reason: 'The request was made by another site' };
  }
  return { allowed: true };
}

/**
 * Creates a Fastify `onRequest` hook that answers 403 to requests the guard refuses.
 * @param options - The web app's origins.
 * @returns The hook.
 */
export function createOriginGuard(options: OriginGuardOptions) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const verdict = checkRequestOrigin(request.headers, options, request);
    if (verdict.allowed) return;
    request.log.warn({ url: request.url, reason: verdict.reason }, 'Request refused');
    await reply.status(403).send({
      success: false,
      error: { code: 'FORBIDDEN_ORIGIN', message: verdict.reason },
    });
  };
}

function first(value: HeaderValue): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** The host without its port, lower-case. Handles `[::1]:3001`. */
function hostName(host: string): string {
  const value = host.trim().toLowerCase();
  if (value.startsWith('[')) {
    const end = value.indexOf(']');
    return end === -1 ? value : value.slice(0, end + 1);
  }
  const colon = value.lastIndexOf(':');
  return colon === -1 ? value : value.slice(0, colon);
}

function normalizeOrigin(origin: string): string {
  return origin.trim().toLowerCase().replace(/\/+$/, '');
}
