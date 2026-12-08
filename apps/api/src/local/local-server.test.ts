import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  HealthStatusSchema,
  IndexStatusSchema,
  LevelViewSchema,
  NodeDetailsSchema,
  NodeSourceSchema,
  createTestCodeGraph,
} from '@flowcode/types';
import type { CodeGraph } from '@flowcode/types';

import type { CodeGraphService } from '../services/code-graph-service';
import { createTempProject } from '../test-utils/temp-project';
import type { TempProject } from '../test-utils/temp-project';

import { LocalModeConfigError } from './errors';
import { buildLocalApp, resolveProjectRoot } from './local-server';

const ORIGIN = 'http://localhost:5173';

interface Body {
  success: boolean;
  data?: unknown;
  error?: { code: string; message: string; details?: Record<string, unknown> };
}

interface Answer {
  status: number;
  body: Body;
}

describe('local server', () => {
  let project: TempProject;
  let app: FastifyInstance;
  let graph: CodeGraphService;

  /** Sends a request the way the web app does, node ID URL-encoded. */
  const call = async (
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    payload?: unknown,
    headers: Record<string, string> = { origin: ORIGIN },
  ): Promise<Answer> => {
    const response = await app.inject({
      method,
      url,
      headers,
      ...(payload === undefined ? {} : { payload: payload as object }),
    });
    return { status: response.statusCode, body: response.json<Body>() };
  };

  const node = (id: string): string => encodeURIComponent(id);

  beforeEach(async () => {
    project = createTempProject();
    ({ app, graph } = await buildLocalApp({ projectRoot: project.root, allowedOrigins: [ORIGIN] }));
    await graph.reindex();
  });

  afterEach(async () => {
    await app.close();
    project.remove();
  });

  // ── Health and index ──

  it('should report local mode on the health route', async () => {
    const { status, body } = await call('GET', '/api/v1/health');

    expect(status).toBe(200);
    expect(HealthStatusSchema.parse(body.data)).toEqual({ status: 'ok', mode: 'local' });
  });

  it('should report the index summary', async () => {
    const { status, body } = await call('GET', '/api/v1/index');
    const index = IndexStatusSchema.parse(body.data);

    expect(status).toBe(200);
    expect(index.status).toBe('ready');
    expect(index.rootPath).toBe(project.root);
    expect(index.summary?.files).toBe(4);
    expect(index.summary?.edgesByKind.imports).toBe(2);
  });

  it('should index again on POST /index and see a new file', async () => {
    project.write('extra.py', 'def extra():\n    pass\n');

    const { status, body } = await call('POST', '/api/v1/index');
    expect(status).toBe(202);
    expect(IndexStatusSchema.parse(body.data).status).toBe('indexing');

    await graph.reindex();
    const after = await call('GET', '/api/v1/index');
    expect(IndexStatusSchema.parse(after.body.data).summary?.files).toBe(5);
  });

  // ── Level ──

  it('should return the project level with lifted edges', async () => {
    const { status, body } = await call('GET', `/api/v1/graph/${node('project:.')}`);
    const view = LevelViewSchema.parse(body.data);

    expect(status).toBe(200);
    expect(view.blocks.map((block) => block.node.id)).toEqual(['dir:shop', 'py:main.py']);
    expect(view.edges).toEqual([
      {
        id: 'py:main.py=>dir:shop',
        source: 'py:main.py',
        target: 'dir:shop',
        count: 2,
        kinds: { calls: 1, imports: 1 },
        exact: 2,
        heuristic: 0,
      },
    ]);
    expect(view.positions).toEqual({});
  });

  it('should accept an encoded node ID with slashes, colons and dots', async () => {
    const id = 'py:shop/cart.py::Cart';
    const { status, body } = await call('GET', `/api/v1/graph/${node(id)}`);
    const view = LevelViewSchema.parse(body.data);

    expect(status).toBe(200);
    expect(view.container.id).toBe(id);
    expect(view.breadcrumbs.map((crumb) => crumb.label)).toEqual([
      project.root.split(/[\\/]/).at(-1),
      'shop',
      'cart.py',
      'Cart',
    ]);
    expect(view.blocks.map((block) => block.node.id)).toEqual(['py:shop/cart.py::Cart.add']);
  });

  it('should show a heuristic edge and the calls that got no edge', async () => {
    const { body } = await call('GET', `/api/v1/graph/${node('dir:shop')}`);
    const view = LevelViewSchema.parse(body.data);

    // thing.label() in Cart.add is matched by name to Item.label.
    const guess = view.edges.find((edge) => edge.id === 'py:shop/cart.py=>py:shop/models.py');
    expect(guess).toMatchObject({ count: 3, exact: 2, heuristic: 1 });
    const cart = view.blocks.find((block) => block.node.id === 'py:shop/cart.py');
    expect(cart?.calls).toEqual({ total: 2, resolved: 2, ambiguous: 0, unmatched: 0 });
    expect(cart?.external).toEqual({ in: 2, out: 0 });
  });

  it('should answer 404 for an unknown node', async () => {
    const { status, body } = await call('GET', `/api/v1/graph/${node('py:nope.py')}`);

    expect(status).toBe(404);
    expect(body.error?.code).toBe('CODE_NODE_NOT_FOUND');
  });

  // ── Node details and source ──

  it('should return the edges that cross a block boundary', async () => {
    const { status, body } = await call('GET', `/api/v1/node/${node('py:shop/models.py')}`);
    const details = NodeDetailsSchema.parse(body.data);

    expect(status).toBe(200);
    expect(details.incoming.items.map((link) => `${link.kind} ${link.node.id}`)).toEqual([
      'imports py:shop/cart.py',
      'calls py:shop/cart.py::Cart.add',
      'calls py:shop/cart.py::make_item',
    ]);
    expect(details.outgoing.total).toBe(0);
  });

  it('should return the file text and the range of a method', async () => {
    const { status, body } = await call(
      'GET',
      `/api/v1/source/${node('py:shop/cart.py::Cart.add')}`,
    );
    const source = NodeSourceSchema.parse(body.data);

    expect(status).toBe(200);
    expect(source.path).toBe('shop/cart.py');
    expect(source.range).toMatchObject({ startLine: 4, endLine: 5 });
    expect(source.stale).toBe(false);
  });

  it('should answer 400 for the source of a folder', async () => {
    const { status, body } = await call('GET', `/api/v1/source/${node('dir:shop')}`);

    expect(status).toBe(400);
    expect(body.error?.code).toBe('NOT_A_SOURCE_NODE');
  });

  // ── Layout ──

  it('should save positions in the sidecar and return them with the level', async () => {
    const saved = await call('PUT', `/api/v1/layout/${node('project:.')}`, {
      positions: { 'dir:shop': { x: 40, y: 80 }, 'py:main.py': { x: 400, y: 80 } },
    });
    expect(saved.status).toBe(200);
    expect(saved.body.data).toEqual({ saved: 2 });

    const sidecar = join(project.root, '.flowcode', 'layout.json');
    expect(JSON.parse(readFileSync(sidecar, 'utf8'))).toEqual({
      version: '1.0',
      positions: { 'dir:shop': { x: 40, y: 80 }, 'py:main.py': { x: 400, y: 80 } },
    });

    const { body } = await call('GET', `/api/v1/graph/${node('project:.')}`);
    expect(LevelViewSchema.parse(body.data).positions).toEqual({
      'dir:shop': { x: 40, y: 80 },
      'py:main.py': { x: 400, y: 80 },
    });
    // Positions belong to their own level only.
    const shop = await call('GET', `/api/v1/graph/${node('dir:shop')}`);
    expect(LevelViewSchema.parse(shop.body.data).positions).toEqual({});
  });

  it('should not index the sidecar folder', async () => {
    await call('PUT', `/api/v1/layout/${node('project:.')}`, {
      positions: { 'dir:shop': { x: 1, y: 2 } },
    });
    await graph.reindex();

    const { body } = await call('GET', `/api/v1/graph/${node('project:.')}`);
    expect(LevelViewSchema.parse(body.data).blocks.map((block) => block.node.id)).toEqual([
      'dir:shop',
      'py:main.py',
    ]);
  });

  it('should refuse positions of nodes that are not blocks of the level', async () => {
    const { status, body } = await call('PUT', `/api/v1/layout/${node('project:.')}`, {
      positions: { 'py:shop/cart.py': { x: 1, y: 2 } },
    });

    expect(status).toBe(400);
    expect(body.error?.code).toBe('INVALID_LAYOUT');
    expect(body.error?.details?.['unknown']).toEqual(['py:shop/cart.py']);
    expect(existsSync(join(project.root, '.flowcode'))).toBe(false);
  });

  it('should refuse a malformed layout body', async () => {
    const { status, body } = await call('PUT', `/api/v1/layout/${node('project:.')}`, {
      positions: { 'dir:shop': { x: 'left' } },
    });

    expect(status).toBe(400);
    expect(body.error?.code).toBe('INVALID_LAYOUT');
  });

  it('should forget the positions of one level on DELETE', async () => {
    await call('PUT', `/api/v1/layout/${node('project:.')}`, {
      positions: { 'dir:shop': { x: 1, y: 2 } },
    });
    await call('PUT', `/api/v1/layout/${node('dir:shop')}`, {
      positions: { 'py:shop/cart.py': { x: 3, y: 4 } },
    });

    const cleared = await call('DELETE', `/api/v1/layout/${node('project:.')}`);
    expect(cleared.status).toBe(200);

    const top = await call('GET', `/api/v1/graph/${node('project:.')}`);
    expect(LevelViewSchema.parse(top.body.data).positions).toEqual({});
    const shop = await call('GET', `/api/v1/graph/${node('dir:shop')}`);
    expect(LevelViewSchema.parse(shop.body.data).positions).toEqual({
      'py:shop/cart.py': { x: 3, y: 4 },
    });
  });

  // ── Origin guard ──

  it('should refuse a request from another origin before it reaches a route', async () => {
    const read = await call('GET', `/api/v1/source/${node('py:main.py')}`, undefined, {
      origin: 'https://evil.example',
    });
    expect(read.status).toBe(403);
    expect(read.body.error?.code).toBe('FORBIDDEN_ORIGIN');
    expect(read.body.data).toBeUndefined();

    const write = await call(
      'PUT',
      `/api/v1/layout/${node('project:.')}`,
      { positions: { 'dir:shop': { x: 1, y: 2 } } },
      { origin: 'http://localhost:8080' },
    );
    expect(write.status).toBe(403);
    expect(existsSync(join(project.root, '.flowcode'))).toBe(false);
  });

  it('should refuse a cross-site request with no Origin and a foreign Host', async () => {
    const tag = await call('GET', '/api/v1/index', undefined, { 'sec-fetch-site': 'cross-site' });
    expect(tag.status).toBe(403);

    const rebound = await call('GET', '/api/v1/index', undefined, { host: 'evil.example' });
    expect(rebound.status).toBe(403);
  });

  it('should allow a program that sends no Origin', async () => {
    const { status } = await call('GET', '/api/v1/index', undefined, {});
    expect(status).toBe(200);
  });

  it('should not serve the hosted routes in local mode', async () => {
    const { status } = await call('GET', '/api/v1/quota');
    expect(status).toBe(404);
  });
});

describe('local server before the index is ready', () => {
  it('should answer 503 on graph routes and report indexing', async () => {
    let finish: (graph: CodeGraph) => void = () => undefined;
    const project = createTempProject({});
    const { app, graph } = await buildLocalApp({
      projectRoot: project.root,
      allowedOrigins: [ORIGIN],
      index: () =>
        new Promise<CodeGraph>((resolve) => {
          finish = resolve;
        }),
    });

    try {
      const status = await app.inject({ method: 'GET', url: '/api/v1/index' });
      expect(IndexStatusSchema.parse(status.json<Body>().data).status).toBe('indexing');

      const level = await app.inject({ method: 'GET', url: '/api/v1/graph/project%3A.' });
      expect(level.statusCode).toBe(503);
      expect(level.json<Body>().error?.code).toBe('INDEX_NOT_READY');

      finish(createTestCodeGraph());
      await graph.reindex();
      const ready = await app.inject({ method: 'GET', url: '/api/v1/graph/project%3A.' });
      expect(ready.statusCode).toBe(200);
    } finally {
      await app.close();
      project.remove();
    }
  });
});

describe('resolveProjectRoot', () => {
  it('should take the folder from the first argument, then from the environment', () => {
    const project = createTempProject({});
    try {
      expect(resolveProjectRoot({ env: {}, args: [project.root] })).toBe(project.root);
      expect(resolveProjectRoot({ env: { FLOWCODE_PROJECT_ROOT: project.root }, args: [] })).toBe(
        project.root,
      );
      expect(
        resolveProjectRoot({
          env: { FLOWCODE_PROJECT_ROOT: '/somewhere/else' },
          args: ['--verbose', project.root],
        }),
      ).toBe(project.root);
    } finally {
      project.remove();
    }
  });

  it('should resolve a relative folder from where the command was typed', () => {
    const project = createTempProject({ 'sub/a.py': '' });
    try {
      expect(resolveProjectRoot({ env: { INIT_CWD: project.root }, args: ['sub'] })).toBe(
        join(project.root, 'sub'),
      );
    } finally {
      project.remove();
    }
  });

  it('should refuse a missing folder and no folder at all', () => {
    expect(() => resolveProjectRoot({ env: {}, args: [] })).toThrow(LocalModeConfigError);
    expect(() => resolveProjectRoot({ env: {}, args: ['/no/such/folder/here'] })).toThrow(
      /Not a folder/,
    );
  });
});
