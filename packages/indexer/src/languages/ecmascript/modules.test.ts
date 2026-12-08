import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { normalize, readEcmaProjectConfig, stripJsonComments } from './config';
import type { EcmaProjectConfig } from './config';
import { EcmaModuleIndex } from './modules';

const NONE: EcmaProjectConfig = { packages: [], tsconfigs: [] };

function resolve(
  paths: string[],
  from: string,
  specifier: string,
  config: EcmaProjectConfig = NONE,
): string | null {
  return new EcmaModuleIndex(paths, config).resolve(from, specifier)?.file ?? null;
}

describe('EcmaModuleIndex: relative specifiers', () => {
  const paths = [
    'src/app.ts',
    'src/cart.ts',
    'src/view.tsx',
    'src/util/index.ts',
    'src/util/text.js',
    'src/both.ts',
    'src/both/index.ts',
    'lib/legacy.cjs',
  ];

  it('should add the extension and look for an index file', () => {
    expect(resolve(paths, 'src/app.ts', './cart')).toBe('src/cart.ts');
    expect(resolve(paths, 'src/app.ts', './view')).toBe('src/view.tsx');
    expect(resolve(paths, 'src/app.ts', './util')).toBe('src/util/index.ts');
    expect(resolve(paths, 'src/app.ts', './util/text')).toBe('src/util/text.js');
    expect(resolve(paths, 'src/util/index.ts', '../cart')).toBe('src/cart.ts');
    expect(resolve(paths, 'src/util/index.ts', '..')).toBeNull();
    expect(resolve(paths, 'src/app.ts', '../lib/legacy.cjs')).toBe('lib/legacy.cjs');
  });

  it('should prefer a file to a folder of the same name', () => {
    expect(resolve(paths, 'src/app.ts', './both')).toBe('src/both.ts');
    expect(resolve(paths, 'src/app.ts', './both/index')).toBe('src/both/index.ts');
  });

  it('should read an output extension as the source it is built from', () => {
    expect(resolve(paths, 'src/app.ts', './cart.js')).toBe('src/cart.ts');
    expect(resolve(paths, 'src/app.ts', './view.js')).toBe('src/view.tsx');
    expect(resolve(paths, 'src/app.ts', './util/text.js')).toBe('src/util/text.js');
  });

  it('should return null for a file that is not there or a path out of the project', () => {
    expect(resolve(paths, 'src/app.ts', './missing')).toBeNull();
    expect(resolve(paths, 'src/app.ts', '../../outside')).toBeNull();
    expect(resolve(paths, 'src/app.ts', '/absolute')).toBeNull();
    expect(resolve(paths, 'src/app.ts', '')).toBeNull();
  });

  it('should leave packages that are not in the project alone', () => {
    expect(resolve(paths, 'src/app.ts', 'react')).toBeNull();
    expect(resolve(paths, 'src/app.ts', 'node:fs')).toBeNull();
    expect(resolve(paths, 'src/app.ts', '@scope/pkg/sub')).toBeNull();
  });
});

describe('EcmaModuleIndex: workspace packages', () => {
  const paths = [
    'apps/web/src/main.ts',
    'packages/types/src/index.ts',
    'packages/types/src/graph.ts',
    'packages/client/src/index.ts',
    'packages/client/src/server.ts',
    'packages/plain/index.js',
    'packages/odd/source/start.ts',
  ];
  const config: EcmaProjectConfig = {
    tsconfigs: [],
    packages: [
      {
        dir: 'packages/types',
        name: '@acme/types',
        entries: ['./dist/index.d.ts', './dist/index.js'],
        subpaths: {},
      },
      {
        dir: 'packages/client',
        name: '@acme/client',
        entries: ['./dist/index.js'],
        subpaths: { './server': './dist/server.js' },
      },
      { dir: 'packages/plain', name: 'plain', entries: ['index.js'], subpaths: {} },
      { dir: 'packages/odd', name: 'odd', entries: ['./source/start.ts'], subpaths: {} },
      { dir: 'packages/empty', name: 'empty', entries: ['./dist/index.js'], subpaths: {} },
    ],
  };
  const from = 'apps/web/src/main.ts';

  it('should map an entry in a build folder to the source of the same name', () => {
    expect(resolve(paths, from, '@acme/types', config)).toBe('packages/types/src/index.ts');
    expect(resolve(paths, from, '@acme/client', config)).toBe('packages/client/src/index.ts');
  });

  it('should use an entry that is itself an indexed file', () => {
    expect(resolve(paths, from, 'plain', config)).toBe('packages/plain/index.js');
    expect(resolve(paths, from, 'odd', config)).toBe('packages/odd/source/start.ts');
  });

  it('should resolve a subpath through the exports map or the source folder', () => {
    expect(resolve(paths, from, '@acme/client/server', config)).toBe(
      'packages/client/src/server.ts',
    );
    expect(resolve(paths, from, '@acme/types/graph', config)).toBe('packages/types/src/graph.ts');
    expect(resolve(paths, from, '@acme/types/missing', config)).toBeNull();
  });

  it('should return null for a package of the project with no indexed entry', () => {
    expect(resolve(paths, from, 'empty', config)).toBeNull();
    expect(resolve(paths, from, '@acme/unknown', config)).toBeNull();
  });
});

describe('EcmaModuleIndex: tsconfig paths', () => {
  const paths = [
    'apps/web/src/main.ts',
    'apps/web/src/lib/api.ts',
    'apps/web/src/ui/index.ts',
    'shared/log.ts',
  ];
  const config: EcmaProjectConfig = {
    packages: [],
    tsconfigs: [
      {
        dir: 'apps/web',
        baseUrl: 'apps/web',
        paths: { '@/*': ['src/*'], '~ui': ['src/ui/index.ts'], '#shared/*': ['../../shared/*'] },
      },
    ],
  };

  it('should apply an alias of the nearest tsconfig', () => {
    expect(resolve(paths, 'apps/web/src/main.ts', '@/lib/api', config)).toBe(
      'apps/web/src/lib/api.ts',
    );
    expect(resolve(paths, 'apps/web/src/main.ts', '~ui', config)).toBe('apps/web/src/ui/index.ts');
    expect(resolve(paths, 'apps/web/src/main.ts', '#shared/log', config)).toBe('shared/log.ts');
    expect(resolve(paths, 'apps/web/src/main.ts', 'src/lib/api', config)).toBe(
      'apps/web/src/lib/api.ts',
    );
  });

  it('should not apply an alias to a file outside that tsconfig', () => {
    expect(resolve(paths, 'shared/log.ts', '@/lib/api', config)).toBeNull();
  });
});

describe('readEcmaProjectConfig', () => {
  let root = '';
  const write = (path: string, text: string): void => {
    const target = join(root, ...path.split('/'));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text, 'utf8');
  };

  afterEach(() => {
    if (root !== '') rmSync(root, { recursive: true, force: true });
  });

  it('should read manifests and path aliases above the source files', () => {
    root = mkdtempSync(join(tmpdir(), 'flowcode-ecma-'));
    write('package.json', '{ "name": "root", "private": true }');
    write(
      'packages/types/package.json',
      JSON.stringify({
        name: '@acme/types',
        main: './dist/index.js',
        types: './dist/index.d.ts',
        exports: {
          '.': { types: './dist/index.d.ts', import: './dist/index.js' },
          './sub': './dist/sub.js',
        },
      }),
    );
    write(
      'tsconfig.base.json',
      '{ "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["apps/web/src/*"] } } }',
    );
    write(
      'apps/web/tsconfig.json',
      '{\n  // comments and a trailing comma are allowed here\n  "extends": "../../tsconfig.base.json",\n  "compilerOptions": { "strict": true, },\n}',
    );
    write('apps/web/nameless/package.json', '{ "private": true }');

    const config = readEcmaProjectConfig(root, [
      'packages/types/src/index.ts',
      'apps/web/src/main.ts',
      'apps/web/nameless/x.ts',
    ]);

    expect(config.packages).toEqual([
      { dir: '', name: 'root', entries: [], subpaths: {} },
      {
        dir: 'packages/types',
        name: '@acme/types',
        entries: ['./dist/index.d.ts', './dist/index.js'],
        subpaths: { './sub': './dist/sub.js' },
      },
    ]);
    // The alias is inherited through `extends`, relative to the file that declares it.
    expect(config.tsconfigs).toEqual([
      { dir: 'apps/web', baseUrl: '', paths: { '@/*': ['apps/web/src/*'] } },
    ]);
  });

  it('should return nothing for a project with no manifest', () => {
    root = mkdtempSync(join(tmpdir(), 'flowcode-ecma-'));
    expect(readEcmaProjectConfig(root, ['a.ts'])).toEqual({ packages: [], tsconfigs: [] });
  });
});

describe('helpers', () => {
  it('should strip comments and trailing commas but not the inside of strings', () => {
    const text = '{\n  // line\n  "a": "http://x/*y*/", /* block */\n  "b": [1, 2,],\n}';
    expect(JSON.parse(stripJsonComments(text))).toEqual({ a: 'http://x/*y*/', b: [1, 2] });
  });

  it('should normalise dots and refuse to climb out of the project', () => {
    expect(normalize('a/./b/../c')).toBe('a/c');
    expect(normalize('./a')).toBe('a');
    expect(normalize('a/../..')).toBeNull();
  });
});
