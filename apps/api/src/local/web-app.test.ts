import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createTempProject } from '../test-utils/temp-project';
import type { TempProject } from '../test-utils/temp-project';

import { buildLocalApp } from './local-server';
import { checkRequestOrigin } from './origin-guard';
import { hasWebApp, isWebAppRequest, resolveWebFile } from './web-app';

const ORIGIN = 'http://localhost:3001';
const TOKEN = 'token-of-this-test-run';
const HOST = { host: 'localhost:3001' };

let dist: string;

beforeAll(() => {
  dist = mkdtempSync(join(tmpdir(), 'flowcode-web-'));
  mkdirSync(join(dist, 'assets'));
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>FlowCode</title>');
  writeFileSync(join(dist, 'assets', 'app-abc123.js'), 'console.warn("app")');
  writeFileSync(join(dist, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
});

afterAll(() => {
  rmSync(dist, { recursive: true, force: true });
});

describe('isWebAppRequest', () => {
  it('should be a read of a path outside the API', () => {
    expect(isWebAppRequest({ method: 'GET', url: '/' })).toBe(true);
    expect(isWebAppRequest({ method: 'HEAD', url: '/assets/app.js?v=1' })).toBe(true);
    expect(isWebAppRequest({ method: 'GET', url: '/api/v1/index' })).toBe(false);
    expect(isWebAppRequest({ method: 'POST', url: '/' })).toBe(false);
    expect(isWebAppRequest({ method: 'GET', url: '/apiary' })).toBe(true);
  });

  it('should never be a WebSocket upgrade, whatever its path', () => {
    const upgrade = { upgrade: 'websocket', connection: 'Upgrade' };
    expect(isWebAppRequest({ method: 'GET', url: '/', headers: upgrade })).toBe(false);
    expect(isWebAppRequest({ method: 'GET', url: '/socket', headers: upgrade })).toBe(false);
    expect(isWebAppRequest({ method: 'GET', url: '/', headers: {} })).toBe(true);
  });
});

describe('resolveWebFile', () => {
  it('should find the page, its files, and the page again for a path inside the app', () => {
    expect(resolveWebFile(dist, '/')).toBe(join(dist, 'index.html'));
    expect(resolveWebFile(dist, '/assets/app-abc123.js')).toBe(
      join(dist, 'assets', 'app-abc123.js'),
    );
    expect(resolveWebFile(dist, '/some/route')).toBe(join(dist, 'index.html'));
  });

  it('should find nothing for a missing file or a path that leaves the folder', () => {
    expect(resolveWebFile(dist, '/assets/missing.js')).toBeNull();
    expect(resolveWebFile(dist, '/../secret.txt')).toBeNull();
    expect(resolveWebFile(dist, '/..%2f..%2fpackage.json')).toBeNull();
    expect(resolveWebFile(dist, '/%E0%A4%A')).toBeNull();
    expect(resolveWebFile(dist, '/a%00b')).toBeNull();
  });

  it('should know a folder with a built app from one without', () => {
    expect(hasWebApp(dist)).toBe(true);
    expect(hasWebApp(join(dist, 'assets'))).toBe(false);
  });
});

describe('the local server with the web app', () => {
  let project: TempProject;
  let app: FastifyInstance;

  beforeEach(async () => {
    project = createTempProject();
    ({ app } = await buildLocalApp({
      projectRoot: project.root,
      allowedOrigins: [ORIGIN],
      token: TOKEN,
      webDir: dist,
    }));
  });

  afterEach(async () => {
    await app.close();
    project.remove();
  });

  it('should serve the page and its files without the session token', async () => {
    const page = await app.inject({ method: 'GET', url: '/', headers: HOST });
    expect(page.statusCode).toBe(200);
    expect(page.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(page.headers['cache-control']).toBe('no-cache');
    expect(page.headers['x-frame-options']).toBe('DENY');
    expect(page.body).toContain('FlowCode');

    const script = await app.inject({ method: 'GET', url: '/assets/app-abc123.js', headers: HOST });
    expect(script.statusCode).toBe(200);
    expect(script.headers['content-type']).toBe('text/javascript; charset=utf-8');
    expect(script.headers['cache-control']).toContain('immutable');
  });

  it('should still ask for the token on every API route', async () => {
    const without = await app.inject({ method: 'GET', url: '/api/v1/index', headers: HOST });
    expect(without.statusCode).toBe(401);
    const withToken = await app.inject({
      method: 'GET',
      url: '/api/v1/index',
      headers: { ...HOST, authorization: `Bearer ${TOKEN}` },
    });
    expect(withToken.statusCode).toBe(200);
    // A write outside the API is not a read of the app's files.
    const write = await app.inject({ method: 'POST', url: '/', headers: HOST, payload: {} });
    expect(write.statusCode).toBe(401);
  });

  it('should answer 404, not the page, for an API path that does not exist', async () => {
    const missing = await app.inject({
      method: 'GET',
      url: '/api/v1/nothing-here',
      headers: { ...HOST, authorization: `Bearer ${TOKEN}` },
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.body).not.toContain('<!doctype html>');
  });

  it('should not serve the page to another host name', async () => {
    const rebound = await app.inject({
      method: 'GET',
      url: '/',
      headers: { host: 'evil.example' },
    });
    expect(rebound.statusCode).toBe(403);
  });

  it('should open the page from a link on another site, and give that site nothing else', async () => {
    const link = {
      ...HOST,
      'sec-fetch-site': 'cross-site',
      'sec-fetch-mode': 'navigate',
      'sec-fetch-dest': 'document',
    };
    expect((await app.inject({ method: 'GET', url: '/', headers: link })).statusCode).toBe(200);

    // The page in a frame, a script of ours on their page, and the API.
    const framed = { ...link, 'sec-fetch-dest': 'iframe' };
    expect((await app.inject({ method: 'GET', url: '/', headers: framed })).statusCode).toBe(403);
    const asScript = {
      ...HOST,
      'sec-fetch-site': 'cross-site',
      'sec-fetch-mode': 'no-cors',
      'sec-fetch-dest': 'script',
    };
    expect(
      (await app.inject({ method: 'GET', url: '/assets/app-abc123.js', headers: asScript }))
        .statusCode,
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/api/v1/index',
          headers: { ...link, authorization: `Bearer ${TOKEN}` },
        })
      ).statusCode,
    ).toBe(403);
  });
});

describe('checkRequestOrigin and the page', () => {
  const options = { allowedOrigins: [ORIGIN] };
  const navigation = {
    ...HOST,
    'sec-fetch-site': 'same-site',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-dest': 'document',
  };

  it('should let another local page open the app in a tab of its own', () => {
    expect(checkRequestOrigin(navigation, options, { method: 'GET', url: '/' })).toEqual({
      allowed: true,
    });
  });

  it('should refuse the same headers on an API path, and when nothing says what is asked', () => {
    expect(
      checkRequestOrigin(navigation, options, { method: 'GET', url: '/api/v1/index' }).allowed,
    ).toBe(false);
    expect(checkRequestOrigin(navigation, options).allowed).toBe(false);
  });
});
