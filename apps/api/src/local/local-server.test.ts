import { existsSync, readFileSync, renameSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  HealthStatusSchema,
  IndexStatusSchema,
  LevelViewSchema,
  NodeDetailsSchema,
  NodeSourceSchema,
  SearchResultSchema,
  SourceConflictSchema,
  TerminalServerMessageSchema,
  WatchMessageSchema,
  createTestCodeGraph,
  sessionProtocols,
} from '@flowcode/types';
import type { CodeGraph, TerminalServerMessage, WatchMessage } from '@flowcode/types';

import type { CodeGraphService } from '../services/code-graph-service';
import type { PtyProcess } from '../services/terminal-service';
import { createTempProject } from '../test-utils/temp-project';
import type { TempProject } from '../test-utils/temp-project';

import { LocalModeConfigError } from './errors';
import { buildLocalApp, resolveProjectRoot } from './local-server';

const ORIGIN = 'http://localhost:5173';
const TOKEN = 'token-of-this-test-run';
const BEARER = { authorization: `Bearer ${TOKEN}` };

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

  /**
   * Sends a request the way the web app does, node ID URL-encoded, with the session token
   * unless `withToken` is false.
   */
  const call = async (
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'OPTIONS',
    url: string,
    payload?: unknown,
    headers: Record<string, string> = { origin: ORIGIN },
    withToken = true,
  ): Promise<Answer> => {
    const response = await app.inject({
      method,
      url,
      headers: withToken ? { ...BEARER, ...headers } : headers,
      ...(payload === undefined ? {} : { payload: payload as object }),
    });
    return { status: response.statusCode, body: response.json<Body>() };
  };

  const node = (id: string): string => encodeURIComponent(id);

  beforeEach(async () => {
    project = createTempProject();
    ({ app, graph } = await buildLocalApp({
      projectRoot: project.root,
      allowedOrigins: [ORIGIN],
      token: TOKEN,
    }));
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

  // ── Search ──

  it('should search the whole project', async () => {
    const { status, body } = await call('GET', '/api/v1/search?q=cart%20add&limit=5');

    expect(status).toBe(200);
    const result = SearchResultSchema.parse(body.data);
    expect(result.query).toBe('cart add');
    expect(result.items[0]).toMatchObject({
      id: 'py:shop/cart.py::Cart.add',
      parentId: 'py:shop/cart.py::Cart',
      line: 4,
    });

    const empty = await call('GET', '/api/v1/search');
    expect(SearchResultSchema.parse(empty.body.data)).toEqual({ query: '', total: 0, items: [] });
  });

  // ── Virtual groups of a large level ──

  describe('with a class of 160 methods', () => {
    const BIG = 'py:big.py::Big';
    const LOAD = `${BIG}#prefix:load`;

    beforeEach(async () => {
      const lines = ['class Big:'];
      for (let i = 0; i < 90; i++) lines.push(`    def load_${String(i)}(self):`, '        pass');
      for (let i = 0; i < 70; i++) lines.push(`    def save_${String(i)}(self):`, '        pass');
      project.write('big.py', `${lines.join('\n')}\n`);
      await graph.reindex();
    });

    it('should return every block with its group, the groups as blocks, and one group', async () => {
      const all = LevelViewSchema.parse(
        (await call('GET', `/api/v1/graph/${node(BIG)}`)).body.data,
      );
      expect(all.blocks).toHaveLength(160);
      expect(all.blocks[0]?.group).toBe(LOAD);
      expect(all.grouping?.groups.map((group) => group.size)).toEqual([90, 70]);

      const groups = LevelViewSchema.parse(
        (await call('GET', `/api/v1/graph/${node(BIG)}?view=groups`)).body.data,
      );
      expect(groups.blocks.map((block) => [block.node.id, block.node.kind])).toEqual([
        [LOAD, 'group'],
        [`${BIG}#prefix:save`, 'group'],
      ]);

      const one = LevelViewSchema.parse(
        (await call('GET', `/api/v1/graph/${node(LOAD)}`)).body.data,
      );
      expect(one.container.kind).toBe('group');
      expect(one.blocks).toHaveLength(90);

      const details = await call('GET', `/api/v1/node/${node(LOAD)}`);
      expect(NodeDetailsSchema.parse(details.body.data).node.label).toBe('load_*');

      const missing = await call('GET', `/api/v1/graph/${node(`${BIG}#prefix:nope`)}`);
      expect(missing.status).toBe(404);
    });

    it('should keep the three arrangements of one level apart', async () => {
      const member = `${BIG}.load_0`;
      await call('PUT', `/api/v1/layout/${node(BIG)}`, { positions: { [member]: { x: 1, y: 1 } } });
      await call('PUT', `/api/v1/layout/${node(BIG)}`, { positions: { [LOAD]: { x: 2, y: 2 } } });
      await call('PUT', `/api/v1/layout/${node(LOAD)}`, {
        positions: { [member]: { x: 3, y: 3 } },
      });

      const positionsOf = async (url: string): Promise<unknown> =>
        LevelViewSchema.parse((await call('GET', url)).body.data).positions;
      expect(await positionsOf(`/api/v1/graph/${node(BIG)}`)).toEqual({ [member]: { x: 1, y: 1 } });
      expect(await positionsOf(`/api/v1/graph/${node(BIG)}?view=groups`)).toEqual({
        [LOAD]: { x: 2, y: 2 },
      });
      expect(await positionsOf(`/api/v1/graph/${node(LOAD)}`)).toEqual({
        [member]: { x: 3, y: 3 },
      });

      // Resetting the groups view leaves the other two alone.
      await call('DELETE', `/api/v1/layout/${node(BIG)}?view=groups`);
      expect(await positionsOf(`/api/v1/graph/${node(BIG)}?view=groups`)).toEqual({});
      expect(await positionsOf(`/api/v1/graph/${node(BIG)}`)).toEqual({ [member]: { x: 1, y: 1 } });
      expect(await positionsOf(`/api/v1/graph/${node(LOAD)}`)).toEqual({
        [member]: { x: 3, y: 3 },
      });

      // A block of another group is not a block of this group's level.
      const stranger = await call('PUT', `/api/v1/layout/${node(LOAD)}`, {
        positions: { [`${BIG}.save_0`]: { x: 0, y: 0 } },
      });
      expect(stranger.status).toBe(400);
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

  // ── Live updates ──

  describe('the watch socket', () => {
    const SOCKET_HEADERS = {
      host: 'localhost:3001',
      origin: ORIGIN,
      'sec-websocket-protocol': sessionProtocols(TOKEN).join(', '),
    };

    it('should send the state of the index, then each change with its diff', async () => {
      const messages: WatchMessage[] = [];
      await app.ready();
      const socket = await app.injectWS(
        '/api/v1/watch',
        { headers: SOCKET_HEADERS },
        {
          onInit: (client) => {
            client.on('message', (data: Buffer) => {
              messages.push(WatchMessageSchema.parse(JSON.parse(data.toString())));
            });
          },
        },
      );
      await vi.waitFor(() => {
        expect(messages).toHaveLength(1);
      });
      expect(messages[0]).toMatchObject({ type: 'hello', status: { status: 'ready' } });

      project.write('main.py', 'def started():\n    pass\n');
      await graph.applyChanges(['main.py']);
      await vi.waitFor(() => {
        expect(messages).toHaveLength(2);
      });
      expect(messages[1]).toMatchObject({
        type: 'graph-changed',
        paths: ['main.py'],
        diff: { added: ['py:main.py::started'], changed: ['py:main.py'] },
        status: { unseenChanges: 1 },
      });
      socket.terminate();
    });

    it('should refuse a socket without the token or from another origin', async () => {
      await app.ready();
      const open = (headers: Record<string, string>): Promise<string> =>
        app.injectWS('/api/v1/watch', { headers }).then(
          (socket) => {
            socket.terminate();
            return 'open';
          },
          (error: unknown) => (error instanceof Error ? error.message : String(error)),
        );

      expect(await open({ host: 'localhost:3001', origin: ORIGIN })).toContain('401');
      expect(await open({ ...SOCKET_HEADERS, origin: 'https://evil.example' })).toContain('403');
      expect(await open(SOCKET_HEADERS)).toBe('open');
    });
  });

  it('should clear change marks through the seen routes', async () => {
    project.write('main.py', 'def started():\n    pass\n');
    project.write('shop/models.py', 'class Item:\n    pass\n');
    await graph.applyChanges(['main.py', 'shop/models.py']);

    const one = await call('POST', `/api/v1/seen/${node('py:main.py')}`);
    expect(one.status).toBe(200);
    expect(one.body.data).toEqual({ unseenChanges: 1 });

    const all = await call('POST', '/api/v1/seen');
    expect(all.body.data).toEqual({ unseenChanges: 0 });

    const missing = await call('POST', `/api/v1/seen/${node('py:nope.py')}`);
    expect(missing.status).toBe(404);
  });

  it('should move saved positions with a renamed file', async () => {
    await call('PUT', `/api/v1/layout/${node('dir:shop')}`, {
      positions: { 'py:shop/cart.py': { x: 7, y: 9 } },
    });

    renameSync(join(project.root, 'shop', 'cart.py'), join(project.root, 'shop', 'basket.py'));
    await graph.applyChanges(['shop/cart.py', 'shop/basket.py']);

    const { body } = await call('GET', `/api/v1/graph/${node('dir:shop')}`);
    expect(LevelViewSchema.parse(body.data).positions).toEqual({
      'py:shop/basket.py': { x: 7, y: 9 },
    });
  });

  // ── Editing ──

  describe('saving a file', () => {
    const MAIN = `/api/v1/source/${node('py:main.py')}`;
    const read = async (): Promise<{ text: string; hash: string }> =>
      NodeSourceSchema.parse((await call('GET', MAIN)).body.data);
    const onDisk = (): string => readFileSync(join(project.root, 'main.py'), 'utf8');

    it('should write the file and rebuild the graph', async () => {
      const { hash } = await read();
      const text = 'def started():\n    return 1\n';
      const changed = new Promise<string[]>((resolve) => {
        graph.onChange((change) => {
          resolve(change.diff.added);
        });
      });

      const saved = await call('PUT', MAIN, { text, baseHash: hash });

      expect(saved.status).toBe(200);
      expect(onDisk()).toBe(text);
      const after = await read();
      expect(saved.body.data).toEqual({ path: 'main.py', hash: after.hash });
      expect(await changed).toEqual(['py:main.py::started']);
      expect(existsSync(join(project.root, '.main.py.flowcode-tmp'))).toBe(false);
    });

    it('should not overwrite a file that changed on disk, and send back what is there', async () => {
      const { hash } = await read();
      project.write('main.py', 'print("changed by someone else")\n');

      const refused = await call('PUT', MAIN, { text: 'print("mine")\n', baseHash: hash });

      expect(refused.status).toBe(409);
      expect(refused.body.error?.code).toBe('SOURCE_CONFLICT');
      const conflict = SourceConflictSchema.parse(refused.body.error?.details);
      expect(conflict.text).toBe('print("changed by someone else")\n');
      expect(onDisk()).toBe('print("changed by someone else")\n');

      // Sending the hash of what is there now is the user's choice to overwrite it.
      const forced = await call('PUT', MAIN, { text: 'print("mine")\n', baseHash: conflict.hash });
      expect(forced.status).toBe(200);
      expect(onDisk()).toBe('print("mine")\n');
    });

    it('should keep the byte-order mark of a file that has one', async () => {
      project.write('main.py', '\uFEFFprint("bom")\n');
      const { hash, text } = await read();
      expect(text).toBe('print("bom")\n');

      await call('PUT', MAIN, { text: 'print("still bom")\n', baseHash: hash });

      expect(onDisk()).toBe('\uFEFFprint("still bom")\n');
    });

    it('should refuse a malformed save, a folder, a deleted file and a missing token', async () => {
      const { hash } = await read();
      expect((await call('PUT', MAIN, { text: 'x' })).status).toBe(400);
      expect((await call('PUT', MAIN, { baseHash: hash })).status).toBe(400);
      expect(
        (await call('PUT', `/api/v1/source/${node('dir:shop')}`, { text: 'x', baseHash: hash }))
          .status,
      ).toBe(400);
      const unauthorised = await call(
        'PUT',
        MAIN,
        { text: 'x', baseHash: hash },
        { origin: ORIGIN },
        false,
      );
      expect(unauthorised.status).toBe(401);
      expect(onDisk()).toContain('make_item');

      unlinkSync(join(project.root, 'main.py'));
      const gone = await call('PUT', MAIN, { text: 'x', baseHash: hash });
      expect(gone.status).toBe(404);
      expect(existsSync(join(project.root, 'main.py'))).toBe(false);
    });
  });

  // ── Session token ──

  it('should refuse every route without the session token', async () => {
    for (const url of [
      '/api/v1/health',
      '/api/v1/index',
      `/api/v1/graph/${node('project:.')}`,
      `/api/v1/source/${node('py:main.py')}`,
      '/api/v1/search?q=cart',
      '/api/v1/no-such-route',
    ]) {
      const answer = await call('GET', url, undefined, { origin: ORIGIN }, false);
      expect(answer.status, url).toBe(401);
      expect(answer.body.error?.code, url).toBe('SESSION_TOKEN_REQUIRED');
      expect(answer.body.data, url).toBeUndefined();
    }

    const write = await call(
      'PUT',
      `/api/v1/layout/${node('project:.')}`,
      { positions: { 'dir:shop': { x: 1, y: 2 } } },
      { origin: ORIGIN },
      false,
    );
    expect(write.status).toBe(401);
    expect(existsSync(join(project.root, '.flowcode'))).toBe(false);
  });

  it('should refuse a wrong token and a token in the wrong place', async () => {
    const wrong = await call('GET', '/api/v1/index', undefined, {
      origin: ORIGIN,
      authorization: 'Bearer not-the-token',
    });
    expect(wrong.status).toBe(401);

    const basic = await call('GET', '/api/v1/index', undefined, {
      origin: ORIGIN,
      authorization: `Basic ${TOKEN}`,
    });
    expect(basic.status).toBe(401);

    const inQuery = await call(
      'GET',
      `/api/v1/index?token=${TOKEN}`,
      undefined,
      { origin: ORIGIN },
      false,
    );
    expect(inQuery.status).toBe(401);
  });

  it('should refuse a program that sends no Origin and no token', async () => {
    const { status } = await call('GET', '/api/v1/index', undefined, {}, false);
    expect(status).toBe(401);
  });

  it('should check the origin before the token, and need both', async () => {
    const foreign = await call('GET', '/api/v1/index', undefined, {
      origin: 'https://evil.example',
    });
    expect(foreign.status).toBe(403);
    expect(foreign.body.error?.code).toBe('FORBIDDEN_ORIGIN');
  });

  it('should answer a CORS preflight, which cannot carry a token, without running a route', async () => {
    const response = await app.inject({
      method: 'OPTIONS',
      url: `/api/v1/layout/${node('project:.')}`,
      headers: {
        origin: ORIGIN,
        'access-control-request-method': 'PUT',
        'access-control-request-headers': 'authorization,content-type',
      },
    });

    expect(response.statusCode).toBe(204);
    expect(response.headers['access-control-allow-headers']).toContain('Authorization');
    expect(response.body).toBe('');

    // An OPTIONS request that is not a preflight is an ordinary request.
    const plain = await call('OPTIONS', '/api/v1/index', undefined, { origin: ORIGIN }, false);
    expect(plain.status).toBe(401);
  });

  it('should never send the token back', async () => {
    const answers = await Promise.all([
      app.inject({ method: 'GET', url: '/api/v1/health', headers: { ...BEARER, origin: ORIGIN } }),
      app.inject({ method: 'GET', url: '/api/v1/index', headers: { ...BEARER, origin: ORIGIN } }),
      app.inject({ method: 'GET', url: '/api/v1/index', headers: { origin: ORIGIN } }),
    ]);
    for (const answer of answers) {
      expect(answer.body).not.toContain(TOKEN);
      expect(JSON.stringify(answer.headers)).not.toContain(TOKEN);
    }
  });

  it('should make a new token for every server unless one is given', async () => {
    const other = createTempProject({});
    const first = await buildLocalApp({ projectRoot: other.root, allowedOrigins: [ORIGIN] });
    const second = await buildLocalApp({ projectRoot: other.root, allowedOrigins: [ORIGIN] });
    try {
      expect(first.token).not.toBe(second.token);
      expect(first.token.length).toBeGreaterThanOrEqual(43);
      const crossed = await second.app.inject({
        method: 'GET',
        url: '/api/v1/health',
        headers: { origin: ORIGIN, authorization: `Bearer ${first.token}` },
      });
      expect(crossed.statusCode).toBe(401);
    } finally {
      await first.app.close();
      await second.app.close();
      other.remove();
    }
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
      token: TOKEN,
      index: () =>
        new Promise<CodeGraph>((resolve) => {
          finish = resolve;
        }),
    });

    try {
      const status = await app.inject({ method: 'GET', url: '/api/v1/index', headers: BEARER });
      expect(IndexStatusSchema.parse(status.json<Body>().data).status).toBe('indexing');

      const level = await app.inject({
        method: 'GET',
        url: '/api/v1/graph/project%3A.',
        headers: BEARER,
      });
      expect(level.statusCode).toBe(503);
      expect(level.json<Body>().error?.code).toBe('INDEX_NOT_READY');

      finish(createTestCodeGraph());
      await graph.reindex();
      const ready = await app.inject({
        method: 'GET',
        url: '/api/v1/graph/project%3A.',
        headers: BEARER,
      });
      expect(ready.statusCode).toBe(200);
    } finally {
      await app.close();
      project.remove();
    }
  });
});

describe('local server with the terminal on', () => {
  const SOCKET_HEADERS = {
    host: 'localhost:3001',
    origin: ORIGIN,
    'sec-websocket-protocol': sessionProtocols(TOKEN).join(', '),
  };

  /** A shell the test can watch: it records its input and never prints by itself. */
  const fakeShell = (): {
    written: string[];
    sizes: number[][];
    killed: boolean;
    pty: PtyProcess;
  } => {
    const state = { written: [] as string[], sizes: [] as number[][], killed: false };
    const pty: PtyProcess = {
      onData: (listener) => {
        listener('ready> ');
      },
      onExit: () => undefined,
      write: (data) => state.written.push(data),
      resize: (cols, rows) => state.sizes.push([cols, rows]),
      kill: () => {
        state.killed = true;
      },
    };
    return Object.assign(state, { pty });
  };

  it('should give a shell only to a socket with the origin and the token', async () => {
    const project = createTempProject();
    const shell = fakeShell();
    let spawned = 0;
    const { app } = await buildLocalApp({
      projectRoot: project.root,
      allowedOrigins: [ORIGIN],
      token: TOKEN,
      terminal: {
        spawn: () => {
          spawned += 1;
          return shell.pty;
        },
      },
    });
    await app.ready();
    const open = (headers: Record<string, string>): Promise<string> =>
      app.injectWS('/api/v1/terminal', { headers }).then(
        (socket) => {
          socket.terminate();
          return 'open';
        },
        (error: unknown) => (error instanceof Error ? error.message : String(error)),
      );

    try {
      expect(await open({ host: 'localhost:3001', origin: ORIGIN })).toContain('401');
      expect(
        await open({
          host: 'localhost:3001',
          origin: ORIGIN,
          'sec-websocket-protocol': sessionProtocols('wrong-token').join(', '),
        }),
      ).toContain('401');
      expect(await open({ ...SOCKET_HEADERS, origin: 'https://evil.example' })).toContain('403');
      expect(await open({ ...SOCKET_HEADERS, host: 'evil.example' })).toContain('403');
      // Not one of the refused sockets reached the shell.
      expect(spawned).toBe(0);

      expect(await open(SOCKET_HEADERS)).toBe('open');
      expect(spawned).toBe(1);
    } finally {
      await app.close();
      project.remove();
    }
    expect(shell.killed).toBe(true);
  });

  it('should carry keys and sizes to the shell and its output back', async () => {
    const project = createTempProject();
    const shell = fakeShell();
    const { app } = await buildLocalApp({
      projectRoot: project.root,
      allowedOrigins: [ORIGIN],
      token: TOKEN,
      terminal: { spawn: () => shell.pty, shell: { file: 'test-shell', args: [] } },
    });
    await app.ready();
    const messages: TerminalServerMessage[] = [];

    try {
      const socket = await app.injectWS(
        '/api/v1/terminal',
        { headers: SOCKET_HEADERS },
        {
          onInit: (client) => {
            client.on('message', (data: Buffer) => {
              messages.push(TerminalServerMessageSchema.parse(JSON.parse(data.toString())));
            });
          },
        },
      );
      await vi.waitFor(() => {
        expect(messages).toHaveLength(2);
      });
      expect(messages[0]).toMatchObject({ type: 'ready', shell: 'test-shell' });
      expect(messages[1]).toEqual({ type: 'output', data: 'ready> ' });

      socket.send(JSON.stringify({ type: 'input', data: 'echo hi\r' }));
      socket.send(JSON.stringify({ type: 'resize', cols: 120, rows: 40 }));
      socket.send('not json');
      socket.send(JSON.stringify({ type: 'resize', cols: 100000, rows: 1 }));
      socket.send(JSON.stringify({ type: 'run', command: 'rm -rf' }));
      await vi.waitFor(() => {
        expect(shell.sizes).toEqual([[120, 40]]);
      });
      expect(shell.written).toEqual(['echo hi\r']);
      socket.terminate();
    } finally {
      await app.close();
      project.remove();
    }
  });

  it('should serve no terminal unless it is asked for', async () => {
    const project = createTempProject();
    const { app, terminal } = await buildLocalApp({
      projectRoot: project.root,
      allowedOrigins: [ORIGIN],
      token: TOKEN,
    });
    try {
      expect(terminal).toBeNull();
      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/terminal',
        headers: { ...BEARER, origin: ORIGIN },
      });
      expect(response.statusCode).toBe(404);
    } finally {
      await app.close();
      project.remove();
    }
  });
});

describe('local server with the watcher on', () => {
  it('should rebuild the graph when a file changes on disk', async () => {
    const project = createTempProject();
    const { app, graph, watcher } = await buildLocalApp({
      projectRoot: project.root,
      allowedOrigins: [ORIGIN],
      token: TOKEN,
      watch: true,
    });
    try {
      await graph.reindex();
      await watcher?.ready;
      const changed = new Promise<string[]>((resolve) => {
        graph.onChange((change) => {
          resolve(change.diff.added);
        });
      });

      project.write('shop/cart.py', 'def brand_new():\n    pass\n');

      expect(await changed).toEqual(['py:shop/cart.py::brand_new']);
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
