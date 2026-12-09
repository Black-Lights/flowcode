import { existsSync, readFileSync, renameSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { NodeNotFoundError } from '@flowcode/indexer';
import {
  GraphDiffSchema,
  IndexStatusSchema,
  LevelViewSchema,
  SearchResultSchema,
  createTestCodeGraph,
} from '@flowcode/types';
import type { CodeGraph } from '@flowcode/types';

import { IndexNotReadyError, NotASourceNodeError, SourceUnavailableError } from '../local/errors';
import { createTempProject } from '../test-utils/temp-project';
import type { TempProject } from '../test-utils/temp-project';

import { createCodeGraphService } from './code-graph-service';
import type { GraphChange } from './code-graph-service';

describe('createCodeGraphService', () => {
  let project: TempProject;

  beforeEach(() => {
    project = createTempProject();
  });

  afterEach(() => {
    project.remove();
  });

  it('should refuse graph queries before the first index', () => {
    const service = createCodeGraphService({ root: project.root });

    expect(() => service.getLevel('project:.')).toThrow(IndexNotReadyError);
    expect(() => service.getDetails('project:.')).toThrow(IndexNotReadyError);
    expect(() => service.getSource('py:main.py')).toThrow(IndexNotReadyError);
    expect(service.getStatus().status).toBe('failed');
    expect(service.getStatus().summary).toBeNull();
  });

  it('should report indexing while a run is in progress, then ready', async () => {
    const fixed = new Date('2026-12-08T10:00:00.000Z');
    const service = createCodeGraphService({ root: project.root, now: () => fixed });

    const run = service.reindex();
    const during = service.getStatus();
    expect(during.status).toBe('indexing');
    expect(during.error).toBeNull();
    expect(during.rootPath).toBe(project.root);

    await run;
    const after = service.getStatus();
    expect(IndexStatusSchema.safeParse(after).success).toBe(true);
    expect(after.status).toBe('ready');
    expect(after.indexedAt).toBe('2026-12-08T10:00:00.000Z');
    expect(after.rootId).toBe('project:.');
    expect(after.summary?.files).toBe(4);
    expect(after.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('should index once when asked twice at the same time', async () => {
    let runs = 0;
    const service = createCodeGraphService({
      root: project.root,
      index: () => {
        runs += 1;
        return Promise.resolve(createTestCodeGraph());
      },
    });

    await Promise.all([service.reindex(), service.reindex()]);
    expect(runs).toBe(1);

    await service.reindex();
    expect(runs).toBe(2);
  });

  it('should answer a level from memory', async () => {
    const service = createCodeGraphService({ root: project.root });
    await service.reindex();

    const view = service.getLevel('project:.');
    expect(LevelViewSchema.safeParse(view).success).toBe(true);
    expect(view.blocks.map((block) => block.node.id)).toEqual(['dir:shop', 'py:main.py']);
    expect(view.edges.map((edge) => edge.id)).toEqual(['py:main.py=>dir:shop']);
    expect([...service.getLayoutKeys('dir:shop', 'any')]).toEqual([
      ['py:shop/__init__.py', 'py:shop/__init__.py'],
      ['py:shop/cart.py', 'py:shop/cart.py'],
      ['py:shop/models.py', 'py:shop/models.py'],
    ]);
    expect(service.getLayoutKeys('dir:shop', 'groups').size).toBe(0);
    expect(service.getDetails('py:shop/cart.py::make_item').incoming.total).toBe(1);
    expect(() => service.getLevel('py:nope.py')).toThrow(NodeNotFoundError);
  });

  it('should search the project by name and by path', async () => {
    const service = createCodeGraphService({ root: project.root });
    expect(() => service.search('cart')).toThrow(IndexNotReadyError);
    await service.reindex();

    const byName = service.search('  make_item ');
    expect(SearchResultSchema.safeParse(byName).success).toBe(true);
    expect(byName.query).toBe('make_item');
    expect(byName.items[0]).toEqual({
      id: 'py:shop/cart.py::make_item',
      label: 'make_item',
      kind: 'function',
      parentId: 'py:shop/cart.py',
      path: 'shop/cart.py',
      line: 7,
    });

    const byPath = service.search('shop/models');
    expect(byPath.items[0]?.id).toBe('py:shop/models.py');
    expect(byPath.total).toBe(3);
    expect(service.search('shop', 1).items).toHaveLength(1);
    expect(service.search('').items).toEqual([]);
    expect(service.search('dir shop').items[0]).toMatchObject({ id: 'dir:shop', line: null });
  });

  // ── Changes on disk ──

  describe('after files change on disk', () => {
    const CART = [
      'from shop.models import Item',
      '',
      'class Cart:',
      '    def add(self, thing):',
      '        return thing.label() + "!"',
      '',
      'def make_item():',
      '    return Item()',
      '',
      'def fresh():',
      '    return 1',
      '',
    ].join('\n');

    it('should rebuild the graph from the changed file and report the difference', async () => {
      const service = createCodeGraphService({ root: project.root });
      await service.reindex();
      const heard: GraphChange[] = [];
      service.onChange((change) => heard.push(change));

      project.write('shop/cart.py', CART);
      const change = await service.applyChanges(['shop/cart.py']);

      expect(change?.paths).toEqual(['shop/cart.py']);
      expect(GraphDiffSchema.safeParse(change?.diff).success).toBe(true);
      expect(change?.diff.added).toEqual(['py:shop/cart.py::fresh']);
      expect(change?.diff.changed).toEqual([
        'py:shop/cart.py',
        'py:shop/cart.py::Cart',
        'py:shop/cart.py::Cart.add',
      ]);
      expect(heard).toEqual([change]);
      expect(service.getLevel('py:shop/cart.py').blocks.map((block) => block.node.label)).toEqual([
        'Cart',
        'make_item',
        'fresh',
      ]);
    });

    it('should mark the blocks that hold a change until it is looked at', async () => {
      const service = createCodeGraphService({ root: project.root });
      await service.reindex();
      expect(service.getStatus().unseenChanges).toBe(0);

      project.write('shop/cart.py', CART);
      await service.applyChanges(['shop/cart.py']);

      // Two places changed: the method that was edited and the function that is new.
      expect(service.getStatus().unseenChanges).toBe(2);
      const marks = (levelId: string): Record<string, number | undefined> =>
        Object.fromEntries(
          service.getLevel(levelId).blocks.map((block) => [block.node.label, block.changes]),
        );
      expect(marks('project:.')).toEqual({ shop: 2, 'main.py': undefined });
      expect(marks('dir:shop')).toEqual({
        '__init__.py': undefined,
        'cart.py': 2,
        'models.py': undefined,
      });
      expect(marks('py:shop/cart.py')).toEqual({ Cart: 1, make_item: undefined, fresh: 1 });
      expect(LevelViewSchema.safeParse(service.getLevel('py:shop/cart.py')).success).toBe(true);

      expect(service.markSeen('py:shop/cart.py::fresh')).toBe(1);
      expect(marks('py:shop/cart.py')).toEqual({ Cart: 1, make_item: undefined, fresh: undefined });
      expect(marks('project:.')).toEqual({ shop: 1, 'main.py': undefined });

      // Looking at the class is looking at the method inside it.
      expect(service.markSeen('py:shop/cart.py::Cart')).toBe(0);
      expect(marks('dir:shop')['cart.py']).toBeUndefined();
      expect(() => service.markSeen('py:nope.py')).toThrow(NodeNotFoundError);
    });

    it('should clear every mark at once', async () => {
      const service = createCodeGraphService({ root: project.root });
      await service.reindex();
      project.write('shop/cart.py', CART);
      project.write('main.py', 'print("changed")\n');
      await service.applyChanges(['shop/cart.py', 'main.py']);
      expect(service.getStatus().unseenChanges).toBe(3);

      expect(service.markSeen(null)).toBe(0);
      expect(service.getStatus().unseenChanges).toBe(0);
    });

    it('should say nothing when the files did not really change', async () => {
      const service = createCodeGraphService({ root: project.root });
      await service.reindex();
      const heard: GraphChange[] = [];
      service.onChange((change) => heard.push(change));

      expect(await service.applyChanges(['shop/cart.py', 'notes.txt'])).toBeNull();
      expect(heard).toEqual([]);
    });

    it('should keep a mark on a node whose file is renamed, and drop it when the node is gone', async () => {
      const service = createCodeGraphService({ root: project.root });
      await service.reindex();
      project.write('shop/cart.py', CART);
      await service.applyChanges(['shop/cart.py']);

      renameSync(join(project.root, 'shop', 'cart.py'), join(project.root, 'shop', 'basket.py'));
      const change = await service.applyChanges(['shop/cart.py', 'shop/basket.py']);

      expect(change?.diff.moved).toContainEqual({
        from: 'py:shop/cart.py::fresh',
        to: 'py:shop/basket.py::fresh',
      });
      const basket = service.getLevel('py:shop/basket.py');
      expect(basket.blocks.map((block) => [block.node.label, block.changes])).toEqual([
        ['Cart', 1],
        ['make_item', undefined],
        ['fresh', 1],
      ]);

      unlinkSync(join(project.root, 'shop', 'basket.py'));
      await service.applyChanges(['shop/basket.py']);
      // main.py imported make_item from the file that is gone: its edge changed, its text did not.
      expect(service.getStatus().unseenChanges).toBe(0);
    });

    it('should tell listeners about a full index that found changes', async () => {
      const service = createCodeGraphService({ root: project.root });
      await service.reindex();
      const heard: GraphChange[] = [];
      const stop = service.onChange((change) => heard.push(change));

      project.write('extra.py', 'def more():\n    pass\n');
      await service.reindex();
      expect(heard.map((change) => change.diff.added)).toEqual([
        ['py:extra.py', 'py:extra.py::more'],
      ]);

      stop();
      project.write('extra.py', 'def more():\n    return 2\n');
      await service.reindex();
      expect(heard).toHaveLength(1);
    });
  });

  it('should keep the old graph when a later index fails', async () => {
    let fail = false;
    const graph: CodeGraph = createTestCodeGraph();
    const service = createCodeGraphService({
      root: project.root,
      index: () => (fail ? Promise.reject(new Error('disk on fire')) : Promise.resolve(graph)),
    });
    await service.reindex();

    fail = true;
    await service.reindex();

    const status = service.getStatus();
    expect(status.status).toBe('failed');
    expect(status.error).toBe('disk on fire');
    expect(status.summary?.nodes).toBe(1);
    expect(service.getLevel('project:.').container.id).toBe('project:.');
  });

  it('should report a failed first index and stay not ready', async () => {
    const service = createCodeGraphService({ root: join(project.root, 'missing') });
    await service.reindex();

    expect(service.getStatus().status).toBe('failed');
    expect(service.getStatus().error).toContain('Not a folder');
    expect(() => service.getLevel('project:.')).toThrow(IndexNotReadyError);
  });

  describe('getSource', () => {
    it('should return the whole file with the range of the node', async () => {
      const service = createCodeGraphService({ root: project.root });
      await service.reindex();

      const source = service.getSource('py:shop/cart.py::Cart.add');
      expect(source).toMatchObject({
        nodeId: 'py:shop/cart.py::Cart.add',
        path: 'shop/cart.py',
        language: 'python',
        stale: false,
      });
      expect(source.text.startsWith('from shop.models import Item\n')).toBe(true);
      expect(source.range.startLine).toBe(4);
      expect(source.range.endLine).toBe(5);
      expect(source.text.split('\n')[source.range.startLine - 1]).toBe('    def add(self, thing):');
    });

    it('should return a file node with a range that covers the file', async () => {
      const service = createCodeGraphService({ root: project.root });
      await service.reindex();

      const source = service.getSource('py:main.py');
      expect(source.range.startLine).toBe(1);
      expect(source.stale).toBe(false);
    });

    it('should strip a byte-order mark from the text and still match the hash', async () => {
      project.write('bom.py', '﻿def f():\n    pass\n');
      const service = createCodeGraphService({ root: project.root });
      await service.reindex();

      const source = service.getSource('py:bom.py::f');
      expect(source.text).toBe('def f():\n    pass\n');
      expect(source.stale).toBe(false);
    });

    it('should mark the source stale when the file changed after indexing', async () => {
      const service = createCodeGraphService({ root: project.root });
      await service.reindex();

      project.write('main.py', '# moved down\nfrom shop.cart import make_item\n\nmake_item()\n');

      const source = service.getSource('py:main.py');
      expect(source.stale).toBe(true);
      expect(source.text.startsWith('# moved down')).toBe(true);

      await service.reindex();
      expect(service.getSource('py:main.py').stale).toBe(false);
    });

    it('should refuse a folder or the project, which have no text', async () => {
      const service = createCodeGraphService({ root: project.root });
      await service.reindex();

      expect(() => service.getSource('dir:shop')).toThrow(NotASourceNodeError);
      expect(() => service.getSource('project:.')).toThrow(NotASourceNodeError);
      expect(() => service.getSource('py:nope.py')).toThrow(NodeNotFoundError);
    });

    it('should say so when the file was deleted after indexing', async () => {
      const service = createCodeGraphService({ root: project.root });
      await service.reindex();

      unlinkSync(join(project.root, 'main.py'));
      expect(() => service.getSource('py:main.py')).toThrow(SourceUnavailableError);
    });
  });
});

describe('the fact cache of a served project', () => {
  let project: TempProject;
  const cacheFile = (): string => join(project.root, '.flowcode', 'cache', 'facts.json');

  beforeEach(() => {
    project = createTempProject();
  });

  afterEach(() => {
    project.remove();
  });

  it('should write nothing into the project unless the server is started with a cache', async () => {
    const service = createCodeGraphService({ root: project.root });
    await service.reindex();
    await service.saveCache();

    expect(existsSync(join(project.root, '.flowcode'))).toBe(false);
  });

  it('should write the facts after the first index and give the same graph from them', async () => {
    const first = createCodeGraphService({ root: project.root, cache: true });
    await first.reindex();
    await first.saveCache();
    expect(existsSync(cacheFile())).toBe(true);

    const second = createCodeGraphService({ root: project.root, cache: true });
    await second.reindex();

    expect(second.getStatus().summary).toEqual(first.getStatus().summary);
    expect(second.getLevel('py:shop/cart.py')).toEqual(first.getLevel('py:shop/cart.py'));
  });

  it('should see a file that changed while no server was running', async () => {
    const first = createCodeGraphService({ root: project.root, cache: true });
    await first.reindex();
    await first.saveCache();
    project.write(
      'shop/models.py',
      'class Item:\n    def label(self):\n        return "x"\n\ndef extra():\n    pass\n',
    );

    const second = createCodeGraphService({ root: project.root, cache: true });
    await second.reindex();

    expect(second.getLevel('py:shop/models.py').blocks.map((block) => block.node.label)).toEqual([
      'Item',
      'extra',
    ]);
  });

  it('should keep a change made after the first index for the next start', async () => {
    const first = createCodeGraphService({ root: project.root, cache: true });
    await first.reindex();
    project.write('main.py', 'print("changed")\n');
    await first.applyChanges(['main.py']);
    await first.saveCache();

    const stored = JSON.parse(readFileSync(cacheFile(), 'utf8')) as {
      facts: Record<string, { path: string; calls: unknown[] }>;
    };
    const main = Object.values(stored.facts).find((facts) => facts.path === 'main.py');
    expect(main?.calls).toHaveLength(1);
  });
});
