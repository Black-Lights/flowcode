import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { edgesOf, projectGraphOf, py } from '../test-utils/graph-of';

import { ProjectScopes, isTestPath, readProjectScopes } from './scopes';

describe('ProjectScopes', () => {
  const scopes = new ProjectScopes(['libs/a', 'libs/a/vendor/x', 'libs/b']);

  it('should place a path in the nearest sub-project around it', () => {
    expect(scopes.of('libs/a/src/app.py')).toBe('libs/a');
    expect(scopes.of('libs/a/vendor/x/lib.py')).toBe('libs/a/vendor/x');
    expect(scopes.of('libs/b/')).toBe('libs/b');
    expect(scopes.of('tools/run.py')).toBe('');
    expect(scopes.of('libs/another/app.py')).toBe('');
  });

  it('should list the sub-projects around a path, nearest first', () => {
    expect(scopes.chain('libs/a/vendor/x/lib.py')).toEqual(['libs/a/vendor/x', 'libs/a', '']);
    expect(scopes.chain('main.py')).toEqual(['']);
  });

  it('should keep the candidates that share the innermost sub-project with the file', () => {
    const place = (path: string): string => path;
    expect(scopes.nearest('libs/a/src/app.py', ['libs/a/pkg/', 'libs/b/pkg/'], place)).toEqual([
      'libs/a/pkg/',
    ]);
    // From outside both, the two copies are equally near.
    expect(scopes.nearest('main.py', ['libs/a/pkg/', 'libs/b/pkg/'], place)).toEqual([
      'libs/a/pkg/',
      'libs/b/pkg/',
    ]);
  });

  it('should be one scope when there are no sub-projects', () => {
    expect(new ProjectScopes().single).toBe(true);
    expect(scopes.single).toBe(false);
  });
});

describe('readProjectScopes', () => {
  const root = mkdtempSync(join(tmpdir(), 'flowcode-scopes-'));
  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('should find folders with a marker above the source files', () => {
    for (const dir of ['one/src', 'two/pkg', 'three/.git', 'plain/src']) {
      mkdirSync(join(root, dir), { recursive: true });
    }
    writeFileSync(join(root, 'one/pyproject.toml'), '');
    writeFileSync(join(root, 'two/package.json'), '{}');
    writeFileSync(join(root, 'pyproject.toml'), '');

    expect(
      readProjectScopes(root, [
        'one/src/a.py',
        'two/pkg/b.ts',
        'three/c.py',
        'plain/src/d.py',
        'e.py',
      ]),
    ).toEqual(['one', 'three', 'two']);
  });
});

describe('isTestPath', () => {
  it('should know test files of the indexed languages', () => {
    for (const path of [
      'tests/test_app.py',
      'pkg/test_app.py',
      'pkg/app_test.py',
      'pkg/conftest.py',
      'src/app.test.ts',
      'src/__tests__/app.ts',
      'src/app.spec.tsx',
    ]) {
      expect(isTestPath(path), path).toBe(true);
    }
    for (const path of ['pkg/app.py', 'pkg/latest.py', 'src/contest.ts', 'src/testing.ts']) {
      expect(isTestPath(path), path).toBe(false);
    }
  });
});

describe('sub-projects: copies of one project side by side', () => {
  const copy = (): Record<string, string> => ({
    'pkg/__init__.py': '',
    'pkg/store.py': py('class Store:', '    def save_all(self): pass'),
    'pkg/app.py': py('def run(store):', '    store.save_all()'),
    'tests/test_app.py': py('import helper', 'from pkg.store import Store', 'helper.make()'),
    'tests/helper.py': py('def make(): pass'),
  });
  const files = (): Record<string, string> => {
    const all: Record<string, string> = {};
    for (const name of ['one', 'two', 'three']) {
      for (const [path, text] of Object.entries(copy())) all[`${name}/${path}`] = text;
    }
    return all;
  };
  const SCOPES = ['one', 'two', 'three'];
  const crossing = (edges: string[]): string[] =>
    edges.filter((edge) => {
      const [source, target] = edge.split(' -> ').map((id) => id.slice(3).split('/')[0]);
      return source !== target;
    });

  it('should tie every copy together when it does not know they are sub-projects', async () => {
    const graph = await projectGraphOf(files());

    // Three definitions of `save_all`: no name match at all.
    expect(edgesOf(graph, 'calls').filter((edge) => edge.includes('save_all'))).toEqual([]);
    expect(crossing(edgesOf(graph, 'imports')).length).toBeGreaterThan(0);
  });

  it('should keep imports and name matches inside each copy', async () => {
    const graph = await projectGraphOf(files(), undefined, SCOPES);

    expect(crossing(edgesOf(graph, 'imports'))).toEqual([]);
    expect(crossing(edgesOf(graph, 'calls'))).toEqual([]);
    expect(edgesOf(graph, 'imports')).toContain('py:two/tests/test_app.py -> py:two/pkg/store.py');
    expect(edgesOf(graph, 'imports')).toContain(
      'py:two/tests/test_app.py -> py:two/tests/helper.py',
    );
    // The same method in three copies is one candidate: each copy calls its own.
    expect(edgesOf(graph, 'calls')).toContain(
      'py:two/pkg/app.py::run -> py:two/pkg/store.py::Store.save_all',
    );
  });

  it('should not make a name unique by hiding an unrelated sub-project', async () => {
    const graph = await projectGraphOf(
      {
        'a/ledger.py': py('class Ledger:', '    def commit(self): pass'),
        'a/app.py': py('def run(connection):', '    connection.commit()'),
        'b/records.py': py('class Records:', '    def commit(self): pass'),
      },
      undefined,
      ['a', 'b'],
    );

    expect(edgesOf(graph, 'calls')).toEqual([]);
  });

  it('should match into a sub-project the caller imports from, and not into another', async () => {
    const sources = {
      'core/pyproject.toml.py': '',
      'core/corelib/__init__.py': '',
      'core/corelib/engine.py': py('class Engine:', '    def ignite(self): pass'),
      'cli/climain/__init__.py': '',
      'cli/climain/main.py': py('import corelib', 'def run(engine):', '    engine.ignite()'),
      'other/tool.py': py('def run(engine):', '    engine.ignite()'),
    };
    const graph = await projectGraphOf(sources, undefined, ['core', 'cli', 'other']);

    expect(edgesOf(graph, 'calls')).toEqual([
      'py:cli/climain/main.py::run -> py:core/corelib/engine.py::Engine.ignite',
    ]);
  });

  it('should follow a package name into the one sub-project that has it', async () => {
    const graph = await projectGraphOf(
      {
        'core/corelib/__init__.py': 'def start(): pass\n',
        'cli/main.py': py('from corelib import start', 'start()'),
      },
      undefined,
      ['core', 'cli'],
    );

    expect(edgesOf(graph, 'calls')).toEqual([
      'py:cli/main.py -> py:core/corelib/__init__.py::start',
    ]);
  });

  it('should leave an import alone when two copies of the package are equally near', async () => {
    const graph = await projectGraphOf(
      {
        'one/corelib/__init__.py': 'def start(): pass\n',
        'two/corelib/__init__.py': 'def start(): pass\n',
        'bench/run.py': py('from corelib import start', 'start()'),
      },
      undefined,
      ['one', 'two'],
    );

    expect(edgesOf(graph, 'imports')).toEqual([]);
    expect(graph.externalImports.map((entry) => entry.module)).toEqual(['corelib']);
  });

  it('should give each copy of a class its own bases', async () => {
    const source = py(
      'class Designer:',
      '    def netlist(self): pass',
      'class Bmr(Designer):',
      '    def run(self):',
      '        self.netlist()',
    );
    const graph = await projectGraphOf({ 'one/ref.py': source, 'two/ref.py': source }, undefined, [
      'one',
      'two',
    ]);

    expect(edgesOf(graph, 'inherits')).toEqual([
      'py:one/ref.py::Bmr -> py:one/ref.py::Designer',
      'py:two/ref.py::Bmr -> py:two/ref.py::Designer',
    ]);
    expect(crossing(edgesOf(graph, 'calls'))).toEqual([]);
  });

  it('should choose the nearest copy of a workspace package', async () => {
    const manifest = (dir: string) => ({
      dir,
      name: '@acme/core',
      entries: ['src/index.ts'],
      subpaths: {},
    });
    const graph = await projectGraphOf(
      {
        'one/core/src/index.ts': 'export function start() {}\n',
        'one/app/main.ts': "import { start } from '@acme/core';\nstart();\n",
        'two/core/src/index.ts': 'export function start() {}\n',
        'two/app/main.ts': "import { start } from '@acme/core';\nstart();\n",
      },
      { packages: [manifest('one/core'), manifest('two/core')], tsconfigs: [] },
      ['one', 'one/core', 'two', 'two/core'],
    );

    expect(edgesOf(graph, 'calls')).toEqual([
      'ts:one/app/main.ts -> ts:one/core/src/index.ts::start',
      'ts:two/app/main.ts -> ts:two/core/src/index.ts::start',
    ]);
  });
});

describe('name matches and tests', () => {
  it('should not match code outside the tests to a fake defined in a test file', async () => {
    const graph = await projectGraphOf({
      'app/runner.py': py('def run(sandbox):', '    sandbox.read_file()'),
      'tests/test_runner.py': py(
        'class FakeSandbox:',
        '    def read_file(self): pass',
        'def test_run(sandbox):',
        '    sandbox.read_file()',
      ),
    });

    expect(edgesOf(graph, 'calls')).toEqual([
      'py:tests/test_runner.py::test_run -> py:tests/test_runner.py::FakeSandbox.read_file',
    ]);
  });

  it('should match the one real method when the only other one is a test fake', async () => {
    const graph = await projectGraphOf({
      'app/sandbox.py': py('class Sandbox:', '    def read_file(self): pass'),
      'app/runner.py': py('def run(sandbox):', '    sandbox.read_file()'),
      'tests/test_runner.py': py('class FakeSandbox:', '    def read_file(self): pass'),
    });

    expect(edgesOf(graph, 'calls')).toEqual([
      'py:app/runner.py::run -> py:app/sandbox.py::Sandbox.read_file',
    ]);
  });
});

describe('name matches and wrappers', () => {
  it('should not match self.inner.method() to the method of the class it is written in', async () => {
    const graph = await projectGraphOf({
      'saver.py': py(
        'class ConversationSaver:',
        '    def aget_tuple(self, config):',
        '        return self.checkpointer.aget_tuple(config)',
        '    def close(self):',
        '        self.checkpointer.aget_tuple(None)',
      ),
    });

    expect(edgesOf(graph, 'calls')).toEqual([]);
  });

  it('should still match self.attr.method() to the one method of another class', async () => {
    const graph = await projectGraphOf({
      'app.py': py(
        'class Engine:',
        '    def ignite(self): pass',
        'class Car:',
        '    def start(self):',
        '        self.engine.ignite()',
      ),
    });

    expect(edgesOf(graph, 'calls')).toEqual(['py:app.py::Car.start -> py:app.py::Engine.ignite']);
  });
});
