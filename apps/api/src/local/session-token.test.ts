import websocket from '@fastify/websocket';
import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { LOCAL_WS_PROTOCOL, sessionProtocols } from '@flowcode/types';

import { createOriginGuard } from './origin-guard';
import {
  createSessionToken,
  createTokenGuard,
  readRequestToken,
  tokensMatch,
} from './session-token';

const ORIGIN = 'http://localhost:5173';
const TOKEN = 'token-of-this-test-run';

describe('createSessionToken', () => {
  it('should make a long token of URL-safe characters, different every time', () => {
    const tokens = new Set(Array.from({ length: 50 }, () => createSessionToken()));

    expect(tokens.size).toBe(50);
    for (const token of tokens) expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});

describe('readRequestToken', () => {
  it('should read a bearer token', () => {
    expect(readRequestToken({ authorization: 'Bearer abc' })).toBe('abc');
    expect(readRequestToken({ authorization: 'bearer   abc ' })).toBe('abc');
  });

  it('should read the token a WebSocket offers as a subprotocol', () => {
    expect(readRequestToken({ 'sec-websocket-protocol': sessionProtocols('abc').join(', ') })).toBe(
      'abc',
    );
    expect(readRequestToken({ 'sec-websocket-protocol': LOCAL_WS_PROTOCOL })).toBeNull();
  });

  it('should find no token in anything else', () => {
    expect(readRequestToken({})).toBeNull();
    expect(readRequestToken({ authorization: 'Basic abc' })).toBeNull();
    expect(readRequestToken({ authorization: 'Bearer' })).toBeNull();
    expect(readRequestToken({ cookie: 'token=abc', 'x-token': 'abc' })).toBeNull();
  });
});

describe('tokensMatch', () => {
  it('should accept the same token only', () => {
    expect(tokensMatch(TOKEN, TOKEN)).toBe(true);
    expect(tokensMatch(`${TOKEN}x`, TOKEN)).toBe(false);
    expect(tokensMatch(TOKEN.slice(0, -1), TOKEN)).toBe(false);
    expect(tokensMatch(null, TOKEN)).toBe(false);
    expect(tokensMatch('', TOKEN)).toBe(false);
    expect(tokensMatch('', '')).toBe(false);
  });
});

/**
 * A WebSocket route behind the two guards, built the way the local server builds its own,
 * to check that a socket is never accepted without the token.
 */
describe('a WebSocket behind the guards', () => {
  let app: FastifyInstance;
  let accepted: number;

  const connect = (headers: Record<string, string>): Promise<string> =>
    // The test client sends no Host header of its own; a real one always does.
    app.injectWS('/socket', { headers: { host: 'localhost:3001', ...headers } }).then(
      (socket) => {
        socket.terminate();
        return 'open';
      },
      (error: unknown) => (error instanceof Error ? error.message : String(error)),
    );

  beforeEach(async () => {
    accepted = 0;
    app = Fastify({ forceCloseConnections: true });
    // Plugin first, guards after: see the note in local-server.ts.
    await app.register(websocket, {
      options: {
        handleProtocols: (protocols: Set<string>) =>
          protocols.has(LOCAL_WS_PROTOCOL) ? LOCAL_WS_PROTOCOL : false,
      },
    });
    app.addHook('onRequest', createOriginGuard({ allowedOrigins: [ORIGIN] }));
    app.addHook('onRequest', createTokenGuard(TOKEN));
    app.get('/socket', { websocket: true }, () => {
      accepted += 1;
    });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it('should open with the token and answer the protocol, not the token', async () => {
    const result = await connect({
      origin: ORIGIN,
      'sec-websocket-protocol': sessionProtocols(TOKEN).join(', '),
    });

    expect(result).toBe('open');
    expect(accepted).toBe(1);
  });

  it('should answer a real socket with the protocol and never with the token', async () => {
    const address = await app.listen({ port: 0, host: '127.0.0.1' });
    const url = `${address.replace('http', 'ws')}/socket`;
    // Resolves once the socket is fully closed, so the server has nothing left open.
    const open = (protocols: string[]): Promise<string> =>
      new Promise((resolve) => {
        let result = 'refused';
        const socket = new WebSocket(url, protocols);
        socket.onopen = () => {
          result = `open ${socket.protocol}`;
          socket.close();
        };
        socket.onclose = () => {
          resolve(result);
        };
      });

    expect(await open(sessionProtocols(TOKEN))).toBe(`open ${LOCAL_WS_PROTOCOL}`);
    expect(await open([LOCAL_WS_PROTOCOL])).toBe('refused');
    expect(await open(sessionProtocols('not-the-token'))).toBe('refused');
    expect(accepted).toBe(1);
  });

  it('should refuse the upgrade without a token or with a wrong one', async () => {
    expect(await connect({ origin: ORIGIN })).toContain('401');
    expect(
      await connect({
        origin: ORIGIN,
        'sec-websocket-protocol': sessionProtocols('not-the-token').join(', '),
      }),
    ).toContain('401');
    expect(
      await connect({ origin: ORIGIN, 'sec-websocket-protocol': LOCAL_WS_PROTOCOL }),
    ).toContain('401');
    expect(accepted).toBe(0);
  });

  it('should refuse a page of another origin even when it has the token', async () => {
    const result = await connect({
      origin: 'https://evil.example',
      'sec-websocket-protocol': sessionProtocols(TOKEN).join(', '),
    });

    expect(result).toContain('403');
    expect(accepted).toBe(0);
  });

  it('should accept a program that sends the token and no Origin', async () => {
    const result = await connect({ authorization: `Bearer ${TOKEN}` });

    expect(result).toContain('open');
    expect(accepted).toBe(1);
  });
});
