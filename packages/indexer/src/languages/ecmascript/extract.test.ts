import { beforeAll, describe, expect, it } from 'vitest';

import type { FileFacts, LanguageExtractor, RawCall, RawDef } from '../language';

import { createJavaScriptExtractor, createTypeScriptExtractor } from './extract';

let ts: LanguageExtractor;
let js: LanguageExtractor;

beforeAll(async () => {
  [ts, js] = await Promise.all([createTypeScriptExtractor(), createJavaScriptExtractor()]);
});

const lines = (...text: string[]): string => `${text.join('\n')}\n`;
const extract = (text: string, path = 'a.ts'): FileFacts => ts.extract(path, text);
const names = (facts: FileFacts): string[] =>
  facts.defs.map((def) => `${def.kind} ${def.qualifiedName}`);
const def = (facts: FileFacts, qualifiedName: string): RawDef => {
  const found = facts.defs.find((candidate) => candidate.qualifiedName === qualifiedName);
  if (!found) throw new Error(`No definition ${qualifiedName}`);
  return found;
};
const call = (facts: FileFacts, last: string): RawCall => {
  const found = facts.calls.find((candidate) => candidate.parts.at(-1) === last);
  if (!found) throw new Error(`No call to ${last}`);
  return found;
};

describe('extensions', () => {
  it('should cover the JavaScript and TypeScript file types', () => {
    expect(js.extensions).toEqual(['.js', '.jsx', '.mjs', '.cjs']);
    expect(ts.extensions).toEqual(['.ts', '.tsx', '.mts', '.cts']);
    expect(js.language).toBe('javascript');
    expect(ts.language).toBe('typescript');
  });
});

describe('definitions', () => {
  it('should find declarations, and functions and classes assigned to a name', () => {
    const facts = extract(
      lines(
        'export function plain() {}',
        'function* gen() {}',
        'export const arrow = async (x: number): Promise<void> => {};',
        'const expr = function inner() {};',
        'let Klass = class {};',
        'export class Service extends Base<T> implements Api {}',
        'export abstract class Shape {}',
        'const value = 1;',
        'const called = make(() => 1);',
      ),
    );

    expect(names(facts)).toEqual([
      'function plain',
      'function gen',
      'function arrow',
      'function expr',
      'class Klass',
      'class Service',
      'class Shape',
      'variable value',
      'variable called',
    ]);
  });

  it('should find methods, accessors, the constructor and fields that hold functions', () => {
    const facts = extract(
      lines(
        'class Cart {',
        '  static create = () => new Cart();',
        '  private total = 0;',
        '  #secret() {}',
        '  constructor(private readonly id: string) {}',
        '  get size() { return 0; }',
        '  set size(value: number) {}',
        '  add(item: Item): void {}',
        '  abstract later(): void;',
        '  [Symbol.iterator]() {}',
        '}',
      ),
    );

    expect(names(facts)).toEqual([
      'class Cart',
      'method Cart.create',
      'method Cart.#secret',
      'method Cart.constructor',
      'method Cart.size',
      'method Cart.size~2',
      'method Cart.add',
    ]);
  });

  it('should find functions on an object literal as properties of the enclosing definition', () => {
    const facts = extract(
      lines(
        'export function createService() {',
        '  const helper = () => 1;',
        '  return {',
        '    run() { helper(); },',
        '    stop: async () => {},',
        "    'quoted-name': () => {},",
        '    value: 1,',
        '  };',
        '}',
        'export const api = { get: () => 1 };',
      ),
    );

    expect(names(facts)).toEqual([
      'function createService',
      'function createService.helper',
      'function createService.run',
      'function createService.stop',
      'variable api',
      'function get',
    ]);
    expect(def(facts, 'createService.run').property).toBe(true);
    expect(def(facts, 'createService.helper').property).toBeUndefined();
    expect(def(facts, 'get').parent).toBeNull();
  });

  it('should number a name defined twice in one scope, in source order', () => {
    const facts = extract(
      lines(
        "it('a', () => { const x = () => 1; x(); });",
        "it('b', () => { const x = () => 2; x(); });",
      ),
    );

    expect(names(facts)).toEqual(['function x', 'function x~2']);
    expect(def(facts, 'x').range.startLine).toBe(1);
    expect(def(facts, 'x~2').range.startLine).toBe(2);
  });

  it('should take the whole statement as the range, with export and decorators', () => {
    const facts = extract(
      lines(
        '// a comment above',
        'export const f = () => {',
        '  return 1;',
        '};',
        'const a = () => 1, b = () => 2;',
        '@Component({})',
        'export class C {',
        '  @Input()',
        '  @Other',
        '  handle() {}',
        '}',
      ),
    );

    expect(def(facts, 'f').range).toMatchObject({ startLine: 2, endLine: 4 });
    // Two declarators in one statement: each definition is its own declarator.
    expect(def(facts, 'a').range).toMatchObject({ startLine: 5, endLine: 5 });
    expect(def(facts, 'C').range).toMatchObject({ startLine: 6, endLine: 11 });
    expect(def(facts, 'C').decorators).toEqual(['Component({})']);
    expect(def(facts, 'C.handle').range).toMatchObject({ startLine: 8, endLine: 10 });
    expect(def(facts, 'C.handle').decorators).toEqual(['Input()', 'Other']);
  });

  it('should build signatures from parameters, return type and heritage', () => {
    const facts = extract(
      lines(
        'function f(a: string, b = 1): Promise<void> {}',
        'const g = x => x;',
        'const h = (',
        '  first: number, // the first',
        '  second: number,',
        ') => first;',
        'class K extends ns.Base<T> implements A, B {}',
        'class Alone {}',
      ),
    );

    expect(def(facts, 'f').signature).toBe('(a: string, b = 1): Promise<void>');
    expect(def(facts, 'g').signature).toBe('(x)');
    expect(def(facts, 'h').signature).toBe('(first: number, second: number)');
    expect(def(facts, 'K').signature).toBe('extends ns.Base<T> implements A, B');
    expect(def(facts, 'K').bases).toEqual([{ parts: ['ns', 'Base'], line: 7 }]);
    expect(def(facts, 'Alone').signature).toBeUndefined();
  });

  it('should record parameters and declared variables as locals, not definitions', () => {
    const facts = extract(
      lines(
        'function f(a, { b, c: d }, [e], ...rest) {',
        '  const local = 1;',
        '  let { x, y: z } = pair;',
        '  for (const item of items) {}',
        '  try {} catch (error) {}',
        '  items.map((entry) => entry);',
        '  const inner = () => 1;',
        '}',
      ),
    );

    expect(def(facts, 'f').locals).toEqual(
      ['a', 'b', 'd', 'e', 'entry', 'error', 'item', 'local', 'rest', 'x', 'z'].sort(),
    );
  });

  it('should skip types, overloads and declaration-only syntax', () => {
    const facts = extract(
      lines(
        'interface Api { run(): void }',
        'type Fn = () => void;',
        'declare function ambient(): void;',
        'function over(a: string): void;',
        'function over(a: unknown): void {}',
        'enum Colour { Red }',
      ),
    );

    expect(names(facts)).toEqual(['function over']);
    expect(facts.calls).toEqual([]);
  });

  it('should read JSX in a .tsx file and plain JavaScript in a .js file', () => {
    const tsx = extract(
      lines(
        'export const Panel = () => <Tabs.Item title="a"><Row /><div /></Tabs.Item>;',
        'const id = <T,>(x: T) => x;',
      ),
      'panel.tsx',
    );
    expect(names(tsx)).toEqual(['function Panel', 'function id']);
    expect(tsx.calls.map((item) => item.parts.join('.'))).toEqual(['Tabs.Item', 'Row']);
    expect(tsx.diagnostics).toEqual([]);

    const plain = js.extract(
      'x.js',
      lines('class A extends B { m() { return <C />; } }', 'module.exports = { f() {} };'),
    );
    expect(names(plain)).toEqual(['class A', 'method A.m', 'function f']);
    expect(plain.defs[0]?.bases).toEqual([{ parts: ['B'], line: 1 }]);
    expect(plain.language).toBe('javascript');
  });
});

describe('calls', () => {
  it('should record calls with the innermost enclosing definition as their scope', () => {
    const facts = extract(
      lines(
        'top();',
        'function outer() {',
        '  first();',
        '  const inner = () => second();',
        '  [1].forEach(() => third());',
        '}',
        'class C { field = make(); m() { this.other(); } }',
      ),
    );
    const scopes = Object.fromEntries(
      facts.calls.map((item) => [item.parts.join('.'), item.scope]),
    );

    expect(scopes).toEqual({
      top: null,
      first: 'outer',
      second: 'outer.inner',
      forEach: 'outer',
      third: 'outer',
      make: 'C',
      'this.other': 'C.m',
    });
  });

  it('should tell names, super and dynamic receivers apart', () => {
    const facts = extract(
      lines(
        'class C extends B {',
        '  constructor() { super(); super.setup(); }',
        '  m() {',
        '    this.a.b();',
        '    make().run();',
        '    list[0].go();',
        '    (obj as Thing)!.cast();',
        '    obj?.maybe();',
        '    new Thing<T>(1);',
        '    new ns.Other();',
        '  }',
        '}',
      ),
    );
    const shape = (last: string): [string, string[]] => {
      const found = call(facts, last);
      return [found.receiver, found.parts];
    };

    expect(shape('constructor')).toEqual(['super', ['constructor']]);
    expect(shape('setup')).toEqual(['super', ['setup']]);
    expect(shape('b')).toEqual(['name', ['this', 'a', 'b']]);
    expect(shape('run')).toEqual(['dynamic', ['run']]);
    expect(shape('go')).toEqual(['dynamic', ['go']]);
    expect(shape('cast')).toEqual(['name', ['obj', 'cast']]);
    expect(shape('maybe')).toEqual(['name', ['obj', 'maybe']]);
    expect(shape('Thing')).toEqual(['name', ['Thing']]);
    expect(shape('Other')).toEqual(['name', ['ns', 'Other']]);
  });

  it('should count a bare decorator as a call and file a chained call under its last line', () => {
    const facts = extract(lines('@sealed', 'class C {}', 'builder', '  .one()', '  .two();'));

    expect(call(facts, 'sealed')).toMatchObject({ parts: ['sealed'], scope: null, line: 1 });
    expect(call(facts, 'one').line).toBe(4);
    expect(call(facts, 'two').line).toBe(5);
  });

  it('should read `await f<T>()` as a call to f', () => {
    const facts = extract(
      lines('async function load() {', '  return await apiPost<{', '    a: 1;', "  }>('/x');", '}'),
    );

    expect(call(facts, 'apiPost')).toMatchObject({
      receiver: 'name',
      parts: ['apiPost'],
      scope: 'load',
    });
  });
});

describe('imports and exports', () => {
  it('should record every form of import', () => {
    const facts = extract(
      lines(
        "import Default, { a, b as c, type T } from './m';",
        "import * as ns from 'pkg';",
        "import './side-effect';",
        "import type { Only } from '../types';",
      ),
    );

    expect(facts.imports).toEqual([
      {
        module: './m',
        level: 0,
        names: [
          { name: 'default', alias: 'Default' },
          { name: 'a', alias: null },
          { name: 'b', alias: 'c' },
          { name: 'T', alias: null },
        ],
        wildcard: false,
        alias: null,
        line: 1,
      },
      { module: 'pkg', level: 0, names: null, wildcard: false, alias: 'ns', line: 2 },
      { module: './side-effect', level: 0, names: null, wildcard: false, alias: null, line: 3 },
      {
        module: '../types',
        level: 0,
        names: [{ name: 'Only', alias: null }],
        wildcard: false,
        alias: null,
        line: 4,
      },
    ]);
  });

  it('should record re-exports without binding their names', () => {
    const facts = extract(
      lines(
        "export { a, b as c } from './m';",
        "export * from './all';",
        "export * as ns from './ns';",
      ),
    );

    expect(
      facts.imports.map((item) => [item.module, item.reexport, item.wildcard, item.alias]),
    ).toEqual([
      ['./m', true, false, null],
      ['./all', true, true, null],
      ['./ns', true, false, 'ns'],
    ]);
    expect(facts.imports[0]?.names).toEqual([
      { name: 'a', alias: null },
      { name: 'b', alias: 'c' },
    ]);
  });

  it('should record require and dynamic import, with the names they bind', () => {
    const facts = extract(
      lines(
        "const fs = require('node:fs');",
        "const { join, sep: separator } = require('node:path');",
        'async function main() {',
        "  const { start } = await import('./server');",
        "  const lazy = import('./lazy');",
        '  start();',
        '}',
        'require(name);',
      ),
    );

    expect(facts.imports.map((item) => [item.module, item.alias, item.names])).toEqual([
      ['node:fs', 'fs', null],
      [
        'node:path',
        null,
        [
          { name: 'join', alias: null },
          { name: 'sep', alias: 'separator' },
        ],
      ],
      ['./server', null, [{ name: 'start', alias: null }]],
      ['./lazy', null, null],
    ]);
    // A name taken from a module is an import, so it does not shadow anything.
    expect(def(facts, 'main').locals).toEqual(['lazy']);
  });

  it('should record default exports and renamed exports', () => {
    const facts = extract(
      lines(
        'function a() {}',
        'const App = () => null;',
        'export { a as renamed, App };',
        'export default App;',
      ),
    );
    expect(facts.exports).toEqual([
      { exported: 'renamed', local: 'a' },
      { exported: 'default', local: 'App' },
    ]);

    const named = extract(lines('export default function Page() {}'));
    expect(named.exports).toEqual([{ exported: 'default', local: 'Page' }]);
    expect(names(named)).toEqual(['function Page']);

    const anonymous = extract(lines('export default () => 1;'));
    expect(names(anonymous)).toEqual(['function default']);
    expect(anonymous.exports).toBeUndefined();
  });
});

describe('file facts', () => {
  it('should report syntax errors and still return what it could read', () => {
    const facts = extract(lines('function ok() {}', 'const broken = (;'));

    expect(names(facts)).toContain('function ok');
    expect(facts.diagnostics.length).toBeGreaterThan(0);
  });

  it('should give byte ranges in the file on disk, after a byte-order mark and non-ASCII text', () => {
    const text = '﻿const é = 1;\nfunction f() {}\n';
    const facts = extract(text);
    const bytes = Buffer.from(text, 'utf8');
    const { startByte, endByte } = def(facts, 'f').range;

    expect(bytes.subarray(startByte, endByte).toString('utf8')).toBe('function f() {}');
    expect(facts.range.endByte).toBe(bytes.length);
  });
});
