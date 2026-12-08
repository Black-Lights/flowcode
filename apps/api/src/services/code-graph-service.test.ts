import { unlinkSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { NodeNotFoundError } from '@flowcode/indexer';
import {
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
