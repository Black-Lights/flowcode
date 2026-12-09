import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import type { FastifyReply, FastifyRequest } from 'fastify';

import { SESSION_TOKEN_PROTOCOL_PREFIX } from '@flowcode/types';

import { isWebAppRequest } from './web-app';

/**
 * The origin guard keeps other web pages out. It cannot keep out another program on this
 * machine: the loopback address is shared by every user and process, and a program sends
 * whatever headers it likes. Once the server can write files and run a shell, that is not
 * enough, so every request must also carry the token of this server run.
 *
 * The token is made when the server starts and shown once, in the link the server prints.
 * No route hands it out. A request carries it as `Authorization: Bearer <token>`; a
 * WebSocket, which a browser cannot give headers, carries it as one of the subprotocols
 * it offers, `flowcode.token.<token>`.
 */

/** Error code of a request with no token or a wrong one. */
export const SESSION_TOKEN_REQUIRED = 'SESSION_TOKEN_REQUIRED';

const BEARER = /^Bearer\s+(\S+)$/i;

type HeaderValue = string | string[] | undefined;

/**
 * Creates the token of one server run: 32 random bytes, written with letters, digits,
 * `-` and `_`, so it fits in a URL fragment and in a WebSocket subprotocol.
 */
export function createSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * Finds the token a request carries.
 * @param headers - The request headers, with lower-case names.
 * @returns The token, or null when the request carries none.
 */
export function readRequestToken(headers: Record<string, HeaderValue>): string | null {
  const authorization = first(headers['authorization']);
  const bearer = authorization === undefined ? null : BEARER.exec(authorization.trim());
  if (bearer?.[1] !== undefined) return bearer[1];

  const protocols = headers['sec-websocket-protocol'];
  const offered = (Array.isArray(protocols) ? protocols.join(',') : (protocols ?? '')).split(',');
  for (const protocol of offered) {
    const name = protocol.trim();
    if (name.startsWith(SESSION_TOKEN_PROTOCOL_PREFIX)) {
      return name.slice(SESSION_TOKEN_PROTOCOL_PREFIX.length);
    }
  }
  return null;
}

/**
 * Compares two tokens in a time that does not depend on where they differ.
 * @returns True when they are the same and not empty.
 */
export function tokensMatch(given: string | null, expected: string): boolean {
  if (given === null || given === '' || expected === '') return false;
  // Hashing gives both sides the same length, which the comparison needs.
  const digest = (value: string): Buffer => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(given), digest(expected));
}

/**
 * Tells whether a request is a CORS preflight. A browser sends it by itself before a
 * cross-origin request, it cannot carry a token, and it reaches no route: the server only
 * answers which origins and headers it accepts.
 */
function isPreflight(request: FastifyRequest): boolean {
  return (
    request.method === 'OPTIONS' && request.headers['access-control-request-method'] !== undefined
  );
}

/**
 * Creates a Fastify `onRequest` hook that answers 401 to a request without the session
 * token. It runs after the origin guard, for HTTP requests and WebSocket upgrades alike.
 *
 * Two kinds of request pass without the token: a CORS preflight, and a read of the web
 * app's own files (a path outside `/api/`), which hold no project data. A page has to be
 * loaded before it can carry a token.
 * @param token - The token of this server run.
 * @returns The hook.
 */
export function createTokenGuard(token: string) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (isPreflight(request) || isWebAppRequest(request)) return;
    if (tokensMatch(readRequestToken(request.headers), token)) return;
    request.log.warn({ url: request.url }, 'Request refused: no session token');
    await reply.status(401).send({
      success: false,
      error: {
        code: SESSION_TOKEN_REQUIRED,
        message:
          'This request needs the session token. Open the link the server printed when it started.',
      },
    });
  };
}

function first(value: HeaderValue): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
