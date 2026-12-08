import { describe, expect, it } from 'vitest';

import { PythonModuleIndex } from './modules';

describe('PythonModuleIndex relative imports', () => {
  const index = new PythonModuleIndex([
    'pkg/__init__.py',
    'pkg/a.py',
    'pkg/sub/__init__.py',
    'pkg/sub/b.py',
    'pkg/sub/c.py',
    'loose/x.py',
    'loose/y.py',
  ]);

  it('should resolve a sibling module', () => {
    expect(index.resolve('pkg/sub/b.py', 'c', 1)).toEqual({
      file: 'pkg/sub/c.py',
      packageDir: null,
      confidence: 'exact',
    });
  });

  it('should resolve the current package for a bare dot', () => {
    expect(index.resolve('pkg/sub/b.py', '', 1)).toEqual({
      file: 'pkg/sub/__init__.py',
      packageDir: 'pkg/sub',
      confidence: 'exact',
    });
  });

  it('should go up one package for each extra dot', () => {
    expect(index.resolve('pkg/sub/b.py', 'a', 2)?.file).toBe('pkg/a.py');
    expect(index.resolve('pkg/sub/b.py', '', 2)?.file).toBe('pkg/__init__.py');
  });

  it('should resolve a bare dot in a folder with no __init__.py to the folder', () => {
    expect(index.resolve('loose/x.py', '', 1)).toEqual({
      file: null,
      packageDir: 'loose',
      confidence: 'exact',
    });
  });

  it('should return null when the module does not exist or the dots leave the project', () => {
    expect(index.resolve('pkg/sub/b.py', 'missing', 1)).toBeNull();
    expect(index.resolve('pkg/a.py', 'x', 4)).toBeNull();
  });

  it('should find a submodule of a package', () => {
    expect(index.submodule('pkg', 'sub')).toEqual({
      file: 'pkg/sub/__init__.py',
      packageDir: 'pkg/sub',
    });
    expect(index.submodule('pkg', 'a')).toEqual({ file: 'pkg/a.py', packageDir: null });
    expect(index.submodule('pkg', 'missing')).toBeNull();
  });
});

describe('PythonModuleIndex absolute imports', () => {
  it('should resolve from the project root', () => {
    const index = new PythonModuleIndex(['pkg/__init__.py', 'pkg/a.py', 'main.py']);

    expect(index.resolve('main.py', 'pkg.a', 0)).toEqual({
      file: 'pkg/a.py',
      packageDir: null,
      confidence: 'exact',
    });
    expect(index.resolve('main.py', 'pkg', 0)?.file).toBe('pkg/__init__.py');
  });

  it('should resolve a sibling script from a script folder', () => {
    const index = new PythonModuleIndex(['scripts/run.py', 'scripts/helpers.py']);

    expect(index.resolve('scripts/run.py', 'helpers', 0)).toEqual({
      file: 'scripts/helpers.py',
      packageDir: null,
      confidence: 'exact',
    });
  });

  it('should not treat a sibling inside a package as an absolute module', () => {
    // In Python 3 `import json` inside a package never means pkg/json.py.
    const index = new PythonModuleIndex(['pkg/__init__.py', 'pkg/a.py', 'pkg/json.py']);

    expect(index.resolve('pkg/a.py', 'json', 0)).toBeNull();
  });

  it('should resolve a package under a src folder from anywhere in the project', () => {
    const index = new PythonModuleIndex([
      'src/mypkg/__init__.py',
      'src/mypkg/core.py',
      'tests/test_core.py',
    ]);

    expect(index.resolve('tests/test_core.py', 'mypkg.core', 0)).toEqual({
      file: 'src/mypkg/core.py',
      packageDir: null,
      confidence: 'exact',
    });
    expect(index.resolve('src/mypkg/core.py', 'mypkg', 0)?.file).toBe('src/mypkg/__init__.py');
  });

  it('should resolve a sibling package in a monorepo when the name is unique', () => {
    const index = new PythonModuleIndex([
      'libs/core/corelib/__init__.py',
      'libs/core/corelib/graph.py',
      'libs/cli/clilib/__init__.py',
      'libs/cli/clilib/main.py',
    ]);

    expect(index.resolve('libs/cli/clilib/main.py', 'corelib.graph', 0)).toEqual({
      file: 'libs/core/corelib/graph.py',
      packageDir: null,
      confidence: 'exact',
    });
  });

  it('should mark the match heuristic when two packages share the name', () => {
    const index = new PythonModuleIndex([
      'a/shared/__init__.py',
      'b/shared/__init__.py',
      'tools/run.py',
    ]);

    expect(index.resolve('tools/run.py', 'shared', 0)).toEqual({
      file: 'a/shared/__init__.py',
      packageDir: 'a/shared',
      confidence: 'heuristic',
    });
  });

  it('should mark a loose module found in an unrelated folder heuristic', () => {
    const index = new PythonModuleIndex(['tools/util.py', 'app/main.py']);

    expect(index.resolve('app/main.py', 'util', 0)).toEqual({
      file: 'tools/util.py',
      packageDir: null,
      confidence: 'heuristic',
    });
  });

  it('should resolve a folder with no __init__.py as a namespace package', () => {
    const index = new PythonModuleIndex(['ns/mod.py', 'main.py']);

    expect(index.resolve('main.py', 'ns', 0)).toEqual({
      file: null,
      packageDir: 'ns',
      confidence: 'exact',
    });
    expect(index.resolve('main.py', 'ns.mod', 0)?.file).toBe('ns/mod.py');
  });

  it('should return null for modules outside the project', () => {
    const index = new PythonModuleIndex(['main.py']);

    expect(index.resolve('main.py', 'numpy.linalg', 0)).toBeNull();
    expect(index.resolve('main.py', 'os', 0)).toBeNull();
  });
});
