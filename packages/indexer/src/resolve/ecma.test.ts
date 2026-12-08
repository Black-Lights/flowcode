import { describe, expect, it } from 'vitest';

import type { CodeGraph } from '@flowcode/types';

import { edgeOf, edgesOf, nodeOf, projectGraphOf } from '../test-utils/graph-of';

const lines = (...text: string[]): string => `${text.join('\n')}\n`;
const calls = (graph: CodeGraph): string[] => edgesOf(graph, 'calls');

describe('JavaScript and TypeScript: imports', () => {
  it('should resolve named, default, namespace and re-exported names to their definitions', async () => {
    const graph = await projectGraphOf({
      'src/cart.ts': lines(
        'export function total() {}',
        'export default class Cart {}',
        'export const tax = () => 1;',
      ),
      'src/index.ts': lines(
        "export { total as sum } from './cart';",
        "export * from './cart';",
        "export * as cart from './cart';",
      ),
      'src/app.ts': lines(
        "import Cart, { total, tax as vat } from './cart';",
        "import * as all from './cart';",
        "import { sum, tax, cart } from './index';",
        'total(); vat(); new Cart(); all.total(); sum(); tax(); cart.total();',
      ),
    });

    expect(calls(graph)).toEqual([
      'ts:src/app.ts -> ts:src/cart.ts::Cart',
      'ts:src/app.ts -> ts:src/cart.ts::tax',
      'ts:src/app.ts -> ts:src/cart.ts::total',
    ]);
    expect(edgeOf(graph, 'calls', 'ts:src/app.ts', 'ts:src/cart.ts::total')?.confidence).toBe(
      'exact',
    );
    expect(nodeOf(graph, 'ts:src/app.ts').callStats).toEqual({
      total: 7,
      resolved: 7,
      ambiguous: 0,
      unmatched: 0,
    });
    expect(edgesOf(graph, 'imports')).toEqual([
      'ts:src/app.ts -> ts:src/cart.ts',
      'ts:src/app.ts -> ts:src/index.ts',
      'ts:src/index.ts -> ts:src/cart.ts',
    ]);
  });

  it('should follow `export default name` and `export { a as b }`', async () => {
    const graph = await projectGraphOf({
      'page.tsx': lines(
        'const Page = () => null;',
        'function helper() {}',
        'export default Page;',
        'export { helper as tool };',
      ),
      'app.tsx': lines(
        "import Home, { tool } from './page';",
        'export const App = () => { tool(); return <Home />; };',
      ),
    });

    expect(calls(graph)).toEqual([
      'ts:app.tsx::App -> ts:page.tsx::Page',
      'ts:app.tsx::App -> ts:page.tsx::helper',
    ]);
  });

  it('should list an import that leaves the project, with the specifier as written', async () => {
    const graph = await projectGraphOf({
      'a.ts': lines(
        "import React from 'react';",
        "import { join } from 'node:path';",
        "import './missing';",
        'React.use(); join();',
      ),
    });

    expect(graph.externalImports).toEqual([
      { source: 'ts:a.ts', module: 'react', line: 1 },
      { source: 'ts:a.ts', module: 'node:path', line: 2 },
      { source: 'ts:a.ts', module: './missing', line: 3 },
    ]);
    expect(graph.edges).toEqual([]);
    expect(nodeOf(graph, 'ts:a.ts').callStats).toMatchObject({ total: 2, unmatched: 2 });
  });

  it('should resolve a workspace package name and bind names from require and await import', async () => {
    const graph = await projectGraphOf(
      {
        'packages/lib/src/index.ts': lines('export function shared() {}'),
        'apps/api/main.js': lines(
          "const { shared } = require('@acme/lib');",
          'async function run() {',
          "  const { shared: again } = await import('@acme/lib');",
          '  shared(); again();',
          '}',
        ),
      },
      {
        tsconfigs: [],
        packages: [
          { dir: 'packages/lib', name: '@acme/lib', entries: ['./dist/index.js'], subpaths: {} },
        ],
      },
    );

    expect(edgesOf(graph, 'imports')).toEqual([
      'js:apps/api/main.js -> ts:packages/lib/src/index.ts',
    ]);
    expect(
      edgeOf(graph, 'calls', 'js:apps/api/main.js::run', 'ts:packages/lib/src/index.ts::shared')
        ?.lines,
    ).toEqual([4]);
  });
});

describe('JavaScript and TypeScript: calls', () => {
  it('should resolve this, super, static and constructor calls through the class and its bases', async () => {
    const graph = await projectGraphOf({
      'base.ts': lines(
        'export class Base {',
        '  constructor() {}',
        '  save() {}',
        '  static make() {}',
        '}',
      ),
      'plain.ts': lines('export class Plain { run() {} }'),
      'child.ts': lines(
        "import { Base } from './base';",
        "import { Plain } from './plain';",
        'export class Child extends Base {',
        '  constructor() { super(); }',
        '  go() { this.save(); this.own(); super.save(); Base.make(); this.missing(); }',
        '  own() {}',
        '}',
        'class Quiet extends Plain { constructor() { super(); } }',
      ),
    });

    expect(calls(graph)).toEqual([
      // `super()` reaches the constructor the base class writes, or the base itself.
      'ts:child.ts::Child.constructor -> ts:base.ts::Base.constructor',
      'ts:child.ts::Child.go -> ts:base.ts::Base.make',
      'ts:child.ts::Child.go -> ts:base.ts::Base.save',
      'ts:child.ts::Child.go -> ts:child.ts::Child.own',
      'ts:child.ts::Quiet.constructor -> ts:plain.ts::Plain',
    ]);
    expect(edgesOf(graph, 'inherits')).toEqual([
      'ts:child.ts::Child -> ts:base.ts::Base',
      'ts:child.ts::Quiet -> ts:plain.ts::Plain',
    ]);
    expect(nodeOf(graph, 'ts:child.ts::Child.go').callStats).toEqual({
      total: 5,
      resolved: 4,
      ambiguous: 0,
      unmatched: 1,
    });
  });

  it('should not see a class member as a bare name, unlike Python', async () => {
    const graph = await projectGraphOf({
      'a.ts': lines(
        'function helper() {}',
        'class C {',
        '  helper() {}',
        '  static value = helper();',
        '  m() { helper(); }',
        '}',
      ),
    });

    expect(calls(graph)).toEqual([
      'ts:a.ts::C -> ts:a.ts::helper',
      'ts:a.ts::C.m -> ts:a.ts::helper',
    ]);
  });

  it('should let a parameter or a local variable shadow an outer function', async () => {
    const graph = await projectGraphOf({
      'a.ts': lines(
        'function send() {}',
        'function viaParameter(send: () => void) { send(); }',
        'function viaLocal() { const send = pick(); send(); }',
        'function direct() { send(); }',
        'function pick() { return () => {}; }',
      ),
    });

    expect(calls(graph)).toEqual([
      'ts:a.ts::direct -> ts:a.ts::send',
      'ts:a.ts::viaLocal -> ts:a.ts::pick',
    ]);
  });

  it('should pick the nearest definition written before the call when a name repeats', async () => {
    const graph = await projectGraphOf({
      'a.test.ts': lines(
        "it('one', () => {",
        '  const x = () => 1;',
        '  x();',
        '});',
        "it('two', () => {",
        '  const x = () => 2;',
        '  x();',
        '});',
      ),
    });

    expect(edgeOf(graph, 'calls', 'ts:a.test.ts', 'ts:a.test.ts::x')?.lines).toEqual([3]);
    expect(edgeOf(graph, 'calls', 'ts:a.test.ts', 'ts:a.test.ts::x~2')?.lines).toEqual([7]);
  });

  it('should leave calls on the objects JavaScript provides unmatched, whatever the project defines', async () => {
    const graph = await projectGraphOf({
      'a.ts': lines(
        'class Logger { log() {} stringify() {} }',
        'function parseInt() {}',
        'export function f() { console.log(1); JSON.stringify({}); Math.max(1); setTimeout(() => {}); }',
      ),
    });

    expect(calls(graph)).toEqual([]);
    expect(nodeOf(graph, 'ts:a.ts::f').callStats).toEqual({
      total: 4,
      resolved: 0,
      ambiguous: 0,
      unmatched: 4,
    });
  });

  it('should link a method call on an unknown receiver by name only when the name is unique', async () => {
    const graph = await projectGraphOf({
      'service.ts': lines(
        'export function createService() {',
        '  return { reindex() {}, push() {} };',
        '}',
        'export class Other { refresh() {} }',
        'export class Twin { refresh() {} }',
      ),
      'route.ts': lines(
        'export function register(service: Service, other: unknown, list: string[]) {',
        '  service.reindex();',
        '  other.refresh();',
        '  list.push("x");',
        '}',
      ),
    });

    // `reindex` is a function on an object literal: one candidate, linked as a guess.
    const guess = edgeOf(
      graph,
      'calls',
      'ts:route.ts::register',
      'ts:service.ts::createService.reindex',
    );
    expect(guess?.confidence).toBe('heuristic');
    expect(calls(graph)).toHaveLength(1);
    // Two classes define `refresh`; `push` is an array method.
    expect(nodeOf(graph, 'ts:route.ts::register').callStats).toEqual({
      total: 3,
      resolved: 1,
      ambiguous: 2,
      unmatched: 0,
    });
  });

  it('should treat a JSX element as a call to the component', async () => {
    const graph = await projectGraphOf({
      'ui.tsx': lines(
        'export const Row = () => <li />;',
        'export const Tabs = { Item: () => <b /> };',
      ),
      'app.tsx': lines(
        "import { Row, Tabs } from './ui';",
        'export function App() {',
        '  return <ul><Row /><Row></Row><Tabs.Item /></ul>;',
        '}',
      ),
    });

    expect(edgeOf(graph, 'calls', 'ts:app.tsx::App', 'ts:ui.tsx::Row')?.lines).toEqual([3]);
    expect(nodeOf(graph, 'ts:app.tsx::App').callStats?.total).toBe(3);
  });
});

describe('mixed projects', () => {
  it('should never match a name across language families', async () => {
    const graph = await projectGraphOf({
      'tool.py': lines(
        'class Runner:',
        '    def execute_plan(self):',
        '        pass',
        '',
        'def boot(x):',
        '    x.render_page()',
      ),
      'web.ts': lines(
        'export class View { render_page() {} }',
        'export function go(x: unknown) { x.execute_plan(); }',
      ),
    });

    expect(graph.edges).toEqual([]);
    expect(nodeOf(graph, 'py:tool.py::boot').callStats).toMatchObject({ unmatched: 1 });
    expect(nodeOf(graph, 'ts:web.ts::go').callStats).toMatchObject({ unmatched: 1 });
    expect(graph.nodes.filter((node) => node.kind === 'file').map((node) => node.id)).toEqual([
      'py:tool.py',
      'ts:web.ts',
    ]);
  });

  it('should let JavaScript and TypeScript files import each other', async () => {
    const graph = await projectGraphOf({
      'a.js': lines("import { b } from './b';", 'export function a() { b(); }'),
      'b.ts': lines("import { a } from './a.js';", 'export function b() { a(); }'),
    });

    expect(calls(graph)).toEqual(['js:a.js::a -> ts:b.ts::b', 'ts:b.ts::b -> js:a.js::a']);
  });
});
