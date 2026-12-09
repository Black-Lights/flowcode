import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { diffGraphs, getChangeLoci } from './graph/diff';
import { createGraphIndex } from './graph/query';
import { createProjectIndexer, indexProject } from './project-indexer';
import type { ProjectIndexer } from './project-indexer';
import { py } from './test-utils/graph-of';

describe('createProjectIndexer', () => {
  let root: string;
  let indexer: ProjectIndexer;

  const write = (path: string, text: string): void => {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text, 'utf8');
  };
  const ids = (graph: { nodes: { id: string }[] }): string[] => graph.nodes.map((node) => node.id);

  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), 'flowcode-indexer-'));
    write('app/main.py', py('from app.util import helper', '', 'def run():', '    helper()'));
    write('app/util.py', py('def helper():', '    return 1'));
    write('web/view.ts', 'export function render(): number {\n  return 1;\n}\n');
    indexer = await createProjectIndexer(root);
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('should parse every file once and nothing on a second full run', async () => {
    const first = await indexer.indexAll();
    expect(first.parsed).toBe(3);
    expect(first.reused).toBe(0);

    // Same size and modification time: the files are not even read.
    const second = await indexer.indexAll();
    expect(second.parsed).toBe(0);
    expect(second.untouched).toBe(3);
    expect(second.resolved).toBe(0);
    expect(second.graph).toEqual(first.graph);
    expect(second.graph).toEqual(await indexProject(root));

    // Asked to look again, it reads them and finds content it knows.
    const third = await indexer.indexAll({ fresh: true });
    expect(third.parsed).toBe(0);
    expect(third.reused).toBe(3);
    expect(third.untouched).toBe(0);
  });

  it('should parse only the file that changed and give the graph of a full index', async () => {
    const before = await indexer.indexAll();
    write('app/util.py', py('def helper():', '    return 2', '', 'def extra():', '    pass'));

    const run = await indexer.update(['app/util.py']);

    expect(run.parsed).toBe(1);
    expect(run.graph).toEqual(await indexProject(root));
    const diff = diffGraphs(before.graph, run.graph);
    expect(diff.added).toEqual(['py:app/util.py::extra']);
    expect(diff.changed).toEqual(['py:app/util.py', 'py:app/util.py::helper']);
    expect(diff.removed).toEqual([]);
    expect(getChangeLoci(diff, createGraphIndex(run.graph))).toEqual([
      'py:app/util.py::extra',
      'py:app/util.py::helper',
    ]);
  });

  it('should add a new file, drop a deleted one, and drop a deleted folder', async () => {
    await indexer.indexAll();

    write('app/extra.py', py('def more():', '    pass'));
    expect(ids((await indexer.update(['app/extra.py'])).graph)).toContain('py:app/extra.py::more');

    rmSync(join(root, 'app/extra.py'));
    expect(ids((await indexer.update(['app/extra.py'])).graph)).not.toContain('py:app/extra.py');

    rmSync(join(root, 'web'), { recursive: true });
    const run = await indexer.update(['web']);
    expect(ids(run.graph).filter((id) => id.includes('web'))).toEqual([]);
    expect(run.graph).toEqual(await indexProject(root));
  });

  it('should not parse a moved file again, and report it as moved', async () => {
    const before = await indexer.indexAll();
    mkdirSync(join(root, 'lib'));
    renameSync(join(root, 'app/util.py'), join(root, 'lib/tools.py'));

    const run = await indexer.update(['app/util.py', 'lib/tools.py']);

    expect(run.parsed).toBe(0);
    expect(run.reused).toBe(1);
    expect(run.graph).toEqual(await indexProject(root));
    const diff = diffGraphs(before.graph, run.graph);
    expect(diff.moved).toEqual([
      { from: 'py:app/util.py', to: 'py:lib/tools.py' },
      { from: 'py:app/util.py::helper', to: 'py:lib/tools.py::helper' },
    ]);
    expect(diff.added).toEqual(['dir:lib']);
    expect(diff.removed).toEqual([]);
  });

  it('should ignore files the scan ignores, and look again when a .gitignore changes', async () => {
    await indexer.indexAll();
    write('node_modules/pkg/index.js', 'export function dep() {}\n');
    write('notes.txt', 'not code');
    write('build/out.py', py('def built():', '    pass'));

    const run = await indexer.update(['node_modules/pkg/index.js', 'notes.txt', 'build/out.py']);
    expect(ids(run.graph)).toContain('py:build/out.py');
    expect(ids(run.graph).filter((id) => id.includes('node_modules'))).toEqual([]);

    write('.gitignore', 'build/\n');
    const after = await indexer.update(['.gitignore']);
    expect(ids(after.graph)).not.toContain('py:build/out.py');
    expect(after.graph).toEqual(await indexProject(root));
  });
});

describe('diffGraphs', () => {
  let root: string;
  const write = (path: string, text: string): void => {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text, 'utf8');
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'flowcode-diff-'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('should report nothing for the same graph', async () => {
    write('a.py', py('def f():', '    pass'));
    const graph = await indexProject(root);

    expect(diffGraphs(graph, graph)).toEqual({
      added: [],
      removed: [],
      changed: [],
      moved: [],
      edges: { added: 0, removed: 0 },
    });
  });

  it('should move a folder with the files in it', async () => {
    write('old/pkg/a.py', py('class A:', '    def go(self):', '        pass'));
    write('old/pkg/b.py', py('def b():', '    pass'));
    write('keep.py', py('def keep():', '    pass'));
    const before = await indexProject(root);
    renameSync(join(root, 'old'), join(root, 'new'));
    const after = await indexProject(root);

    const diff = diffGraphs(before, after);

    expect(diff.added).toEqual([]);
    expect(diff.removed).toEqual([]);
    expect(diff.changed).toEqual([]);
    expect(diff.moved.map((move) => `${move.from} -> ${move.to}`)).toEqual([
      'dir:old -> dir:new',
      'dir:old/pkg -> dir:new/pkg',
      'py:old/pkg/a.py -> py:new/pkg/a.py',
      'py:old/pkg/a.py::A -> py:new/pkg/a.py::A',
      'py:old/pkg/a.py::A.go -> py:new/pkg/a.py::A.go',
      'py:old/pkg/b.py -> py:new/pkg/b.py',
      'py:old/pkg/b.py::b -> py:new/pkg/b.py::b',
    ]);
  });

  it('should report a file that was moved and edited as removed and added', async () => {
    write('a.py', py('def f():', '    pass'));
    const before = await indexProject(root);
    rmSync(join(root, 'a.py'));
    write('b.py', py('def f():', '    pass', '', 'def g():', '    pass'));
    const after = await indexProject(root);

    const diff = diffGraphs(before, after);

    expect(diff.removed).toEqual(['py:a.py']);
    expect(diff.added).toEqual(['py:b.py', 'py:b.py::g']);
    // The one function that arrived unchanged is still recognised.
    expect(diff.moved).toEqual([{ from: 'py:a.py::f', to: 'py:b.py::f' }]);
  });

  it('should pair files with the same content by name, and leave twins it cannot tell apart', async () => {
    write('x/__init__.py', '');
    write('y/__init__.py', '');
    write('x/one.py', py('def same():', '    pass'));
    const before = await indexProject(root);
    renameSync(join(root, 'x'), join(root, 'z'));
    const after = await indexProject(root);

    const diff = diffGraphs(before, after);

    expect(diff.moved.map((move) => `${move.from} -> ${move.to}`)).toEqual([
      'dir:x -> dir:z',
      'py:x/__init__.py -> py:z/__init__.py',
      'py:x/one.py -> py:z/one.py',
      'py:x/one.py::same -> py:z/one.py::same',
    ]);
    expect(diff.removed).toEqual([]);
    expect(diff.added).toEqual([]);
  });

  it('should count the edges that came and went', async () => {
    write('a.py', py('def f():', '    pass', '', 'def g():', '    f()'));
    const before = await indexProject(root);
    write('a.py', py('def f():', '    pass', '', 'def g():', '    pass'));
    const after = await indexProject(root);

    const diff = diffGraphs(before, after);

    expect(diff.edges).toEqual({ added: 0, removed: 1 });
    expect(diff.changed).toEqual(['py:a.py', 'py:a.py::g']);
    expect(getChangeLoci(diff, createGraphIndex(after))).toEqual(['py:a.py::g']);
  });
});

describe('the fact cache on disk', () => {
  let root: string;

  const write = (path: string, text: string): void => {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text, 'utf8');
  };
  const cacheFile = (): string => join(root, '.flowcode', 'cache', 'facts.json');

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'flowcode-cache-'));
    write('app/main.py', py('from app.util import helper', '', 'def run():', '    helper()'));
    write('app/util.py', py('def helper():', '    return 1'));
    write('copy/util.py', py('def helper():', '    return 1'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('should write nothing into the project unless asked to', async () => {
    const indexer = await createProjectIndexer(root);
    await indexer.indexAll();

    expect(await indexer.saveCache()).toBe(false);
    expect(existsSync(join(root, '.flowcode'))).toBe(false);
  });

  it('should start from the cache without reading a file that did not change', async () => {
    const first = await createProjectIndexer(root, { cache: true });
    const before = await first.indexAll();
    expect(before.parsed).toBe(2);
    expect(await first.saveCache()).toBe(true);
    // Nothing changed since: nothing to write.
    expect(await first.saveCache()).toBe(false);

    const second = await createProjectIndexer(root, { cache: true });
    const run = await second.indexAll();

    expect(run).toMatchObject({ parsed: 0, reused: 0, untouched: 3 });
    expect(run.graph).toEqual(before.graph);
  });

  it('should keep one copy of the facts for files with the same content', async () => {
    const indexer = await createProjectIndexer(root, { cache: true });
    await indexer.indexAll();
    await indexer.saveCache();

    const stored = JSON.parse(readFileSync(cacheFile(), 'utf8')) as {
      files: Record<string, unknown>;
      facts: Record<string, unknown>;
    };
    expect(Object.keys(stored.files)).toHaveLength(3);
    expect(Object.keys(stored.facts)).toHaveLength(2);
  });

  it('should parse a file again when it changed while the server was off', async () => {
    const first = await createProjectIndexer(root, { cache: true });
    await first.indexAll();
    await first.saveCache();
    write('app/util.py', py('def helper():', '    return 2', '', 'def extra():', '    pass'));

    const second = await createProjectIndexer(root, { cache: true });
    const run = await second.indexAll();

    expect(run).toMatchObject({ parsed: 1, untouched: 2 });
    expect(run.graph).toEqual(await indexProject(root));
    expect(run.graph.nodes.map((node) => node.id)).toContain('py:app/util.py::extra');
  });

  it('should drop a file that was removed while the server was off', async () => {
    const first = await createProjectIndexer(root, { cache: true });
    await first.indexAll();
    await first.saveCache();
    rmSync(join(root, 'copy'), { recursive: true });

    const second = await createProjectIndexer(root, { cache: true });
    const run = await second.indexAll();
    expect(run.graph.nodes.map((node) => node.id)).not.toContain('py:copy/util.py');
    expect(await second.saveCache()).toBe(true);
    const stored = JSON.parse(readFileSync(cacheFile(), 'utf8')) as { files: object };
    expect(Object.keys(stored.files)).toEqual(['app/main.py', 'app/util.py']);
  });

  it('should ignore a cache written by another version or a broken one', async () => {
    const first = await createProjectIndexer(root, { cache: true });
    await first.indexAll();
    await first.saveCache();

    const stored = JSON.parse(readFileSync(cacheFile(), 'utf8')) as { version: string };
    writeFileSync(cacheFile(), JSON.stringify({ ...stored, version: 'older' }), 'utf8');
    const other = await createProjectIndexer(root, { cache: true });
    expect((await other.indexAll()).parsed).toBe(2);

    writeFileSync(cacheFile(), '{ not json', 'utf8');
    const broken = await createProjectIndexer(root, { cache: true });
    expect((await broken.indexAll()).parsed).toBe(2);
  });

  it('should keep the cache out of the project history and not index it', async () => {
    const indexer = await createProjectIndexer(root, { cache: true });
    await indexer.indexAll();
    await indexer.saveCache();

    expect(readFileSync(join(root, '.flowcode', '.gitignore'), 'utf8')).toBe('cache/\n');
    const again = await indexer.indexAll({ fresh: true });
    expect(again.graph.nodes.some((node) => node.path.startsWith('.flowcode'))).toBe(false);
  });

  it('should save after an update and read that file from the cache next time', async () => {
    const first = await createProjectIndexer(root, { cache: true });
    await first.indexAll();
    await first.saveCache();
    write('app/util.py', py('def helper():', '    return 3'));
    await first.update(['app/util.py']);
    expect(await first.saveCache()).toBe(true);

    const second = await createProjectIndexer(root, { cache: true });
    expect(await second.indexAll()).toMatchObject({ parsed: 0, untouched: 3 });
  });
});
