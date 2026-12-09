import { describe, expect, it } from 'vitest';

import { edgeOf, edgesOf, graphOf, nodeOf, projectGraphOf, py } from '../test-utils/graph-of';

describe('module-level variables (Python)', () => {
  it('should make a block of a name assigned at module level', async () => {
    const graph = await graphOf({
      'rules.py': py(
        'LIMIT = 10',
        'TABLE: dict[str, int] = {',
        '    "a": 1,',
        '}',
        'first, second = 1, 2',
        'def run():',
        '    local = 1',
        'class Config:',
        '    retries = 3',
      ),
    });

    const variables = graph.nodes.filter((node) => node.kind === 'variable').map((node) => node.id);
    expect(variables).toEqual([
      'py:rules.py::LIMIT',
      'py:rules.py::TABLE',
      'py:rules.py::first',
      'py:rules.py::second',
    ]);
    const table = nodeOf(graph, 'py:rules.py::TABLE');
    expect(table.parentId).toBe('py:rules.py');
    expect(table.range).toMatchObject({ startLine: 2, endLine: 4 });
    expect(table.signature).toBe('dict[str, int]');
  });

  it('should keep one block for a name assigned twice, and none for dunder names', async () => {
    const graph = await graphOf({
      'app.py': py('__all__ = ["x"]', '_ = 1', 'x = 1', 'x = 2'),
    });

    expect(graph.nodes.filter((node) => node.kind === 'variable').map((node) => node.id)).toEqual([
      'py:app.py::x',
    ]);
    expect(nodeOf(graph, 'py:app.py::x').range?.startLine).toBe(3);
  });

  it('should not make a second block for a name that is also a function', async () => {
    const graph = await graphOf({
      'app.py': py('def traced(fn): return fn', 'def run(): pass', 'run = traced(run)'),
    });

    expect(graph.nodes.filter((node) => node.kind === 'variable')).toEqual([]);
    // The call in the assignment stays with the file.
    expect(edgesOf(graph, 'calls')).toEqual(['py:app.py -> py:app.py::traced']);
  });

  it('should give the calls in a variable to the variable', async () => {
    const graph = await graphOf({
      'app.py': py(
        'def keep(): pass',
        'def gives(kind): pass',
        'EFFECTS = {"a": keep(), "b": gives(1)}',
      ),
    });

    expect(edgesOf(graph, 'calls')).toEqual([
      'py:app.py::EFFECTS -> py:app.py::gives',
      'py:app.py::EFFECTS -> py:app.py::keep',
    ]);
    expect(nodeOf(graph, 'py:app.py::EFFECTS').callStats?.total).toBe(2);
    expect(nodeOf(graph, 'py:app.py').callStats?.total).toBe(0);
  });
});

describe('references (Python)', () => {
  it('should link a table to the functions registered in it, and its readers to the table', async () => {
    const graph = await graphOf({
      'rules.py': py(
        'def _ndvi(inputs): pass',
        'def _load(inputs): pass',
        'def unused(): pass',
        'EFFECTS = {',
        '    "ndvi": _ndvi,',
        '    "load": _load,',
        '}',
        'def output_type(name, inputs):',
        '    return EFFECTS.get(name)(inputs)',
      ),
    });

    expect(edgesOf(graph, 'references')).toEqual([
      'py:rules.py::EFFECTS -> py:rules.py::_load',
      'py:rules.py::EFFECTS -> py:rules.py::_ndvi',
      'py:rules.py::output_type -> py:rules.py::EFFECTS',
    ]);
    expect(edgeOf(graph, 'references', 'py:rules.py::EFFECTS', 'py:rules.py::_ndvi')).toMatchObject(
      {
        confidence: 'exact',
        lines: [5],
      },
    );
    // Calling through the table is not a call to anything the code names.
    expect(edgesOf(graph, 'calls')).toEqual([]);
  });

  it('should see a function passed as an argument, assigned, returned or put in a list', async () => {
    const graph = await graphOf({
      'app.py': py(
        'def handler(): pass',
        'def other(): pass',
        'class Job: pass',
        'def register(fn): pass',
        'def setup():',
        '    register(handler)',
        '    chosen = other',
        '    jobs = [Job, handler]',
        '    return chosen',
      ),
    });

    expect(edgesOf(graph, 'references')).toEqual([
      'py:app.py::setup -> py:app.py::Job',
      'py:app.py::setup -> py:app.py::handler',
      'py:app.py::setup -> py:app.py::other',
    ]);
    expect(edgeOf(graph, 'references', 'py:app.py::setup', 'py:app.py::handler')?.lines).toEqual([
      6, 8,
    ]);
    expect(edgesOf(graph, 'calls')).toEqual(['py:app.py::setup -> py:app.py::register']);
  });

  it('should follow an imported name and a module attribute to another file', async () => {
    const graph = await graphOf({
      'rules.py': py('def keep(): pass', 'TABLE = {}'),
      'app.py': py(
        'import rules',
        'from rules import keep as keeper',
        'def run():',
        '    return [keeper, rules.TABLE, rules.keep]',
      ),
    });

    expect(edgesOf(graph, 'references')).toEqual([
      'py:app.py::run -> py:rules.py::TABLE',
      'py:app.py::run -> py:rules.py::keep',
    ]);
  });

  it('should not take a parameter, a local or an annotation for a use', async () => {
    const graph = await graphOf({
      'app.py': py(
        'class Tool: pass',
        'def handler(): pass',
        'def run(handler, tool: Tool) -> Tool:',
        '    Tool = 1',
        '    return [handler, Tool]',
        'def typed(x: Tool) -> Tool:',
        '    return x',
      ),
    });

    expect(edgesOf(graph, 'references')).toEqual([]);
  });

  it('should stop at the class when an attribute of it is read', async () => {
    const graph = await graphOf({
      'app.py': py(
        'class Kind:',
        '    RASTER = 1',
        'def run(x):',
        '    return isinstance(x, Kind) or Kind.RASTER.name',
      ),
    });

    expect(edgesOf(graph, 'references')).toEqual(['py:app.py::run -> py:app.py::Kind']);
  });

  it('should see a method passed as a callback through self', async () => {
    const graph = await graphOf({
      'app.py': py(
        'class Panel:',
        '    def on_click(self): pass',
        '    def mount(self, bus):',
        '        bus.subscribe(self.on_click)',
        '        self.count = 1',
      ),
    });

    expect(edgesOf(graph, 'references')).toEqual([
      'py:app.py::Panel.mount -> py:app.py::Panel.on_click',
    ]);
  });

  it('should leave out an edge between a block and what it is inside of', async () => {
    const graph = await graphOf({
      'app.py': py('class Node:', '    def clone(self):', '        return [Node]'),
    });

    expect(edgesOf(graph, 'references')).toEqual([]);
  });

  it('should not add a reference for a base class or a decorator', async () => {
    const graph = await graphOf({
      'app.py': py(
        'class Base: pass',
        'def deco(fn): return fn',
        'class Child(Base):',
        '    @deco',
        '    def run(self): pass',
      ),
    });

    expect(edgesOf(graph, 'references')).toEqual([]);
    expect(edgesOf(graph, 'inherits')).toEqual(['py:app.py::Child -> py:app.py::Base']);
  });
});

describe('variables and references (TypeScript)', () => {
  it('should make a block of a module-level name that holds no function or class', async () => {
    const graph = await projectGraphOf({
      'app.ts': [
        'export const LIMIT = 10;',
        'const TABLE: Record<string, number> = { a: 1 };',
        'export const run = () => 1;',
        'for (let i = 0; i < 2; i++) {}',
        'if (LIMIT) { const inner = 1; }',
        "const fs = require('node:fs');",
        'function f() { const local = 1; }',
        '',
      ].join('\n'),
    });

    expect(graph.nodes.filter((node) => node.kind === 'variable').map((node) => node.id)).toEqual([
      'ts:app.ts::LIMIT',
      'ts:app.ts::TABLE',
    ]);
    expect(nodeOf(graph, 'ts:app.ts::TABLE').signature).toBe('Record<string, number>');
  });

  it('should link a registry to its handlers and a reader to the registry', async () => {
    const graph = await projectGraphOf({
      'handlers.ts': 'export function onOpen() {}\nexport function onClose() {}\n',
      'app.ts': [
        "import { onOpen, onClose } from './handlers';",
        'export const HANDLERS = { open: onOpen, close: onClose };',
        'export function dispatch(name: string) {',
        '  return HANDLERS[name]();',
        '}',
        'export function wire(bus: { on(fn: () => void): void }) {',
        '  bus.on(onOpen);',
        '}',
        '',
      ].join('\n'),
    });

    expect(edgesOf(graph, 'references')).toEqual([
      'ts:app.ts::HANDLERS -> ts:handlers.ts::onClose',
      'ts:app.ts::HANDLERS -> ts:handlers.ts::onOpen',
      'ts:app.ts::dispatch -> ts:app.ts::HANDLERS',
      'ts:app.ts::wire -> ts:handlers.ts::onOpen',
    ]);
  });

  it('should give the calls in a variable to the variable, and keep nested names as they were', async () => {
    const graph = await projectGraphOf({
      'app.ts': [
        'function create() { return 1; }',
        'export const api = { value: create(), fetchAll() { return create(); } };',
        'export function read() { return api.fetchAll(); }',
        '',
      ].join('\n'),
    });

    expect(edgesOf(graph, 'calls')).toEqual([
      'ts:app.ts::api -> ts:app.ts::create',
      'ts:app.ts::fetchAll -> ts:app.ts::create',
      'ts:app.ts::read -> ts:app.ts::fetchAll',
    ]);
    // Reading `api` to call `api.fetchAll()` is a use of the variable.
    expect(edgesOf(graph, 'references')).toEqual(['ts:app.ts::read -> ts:app.ts::api']);
  });

  it('should not take a parameter, a type or a JSX tag for a use', async () => {
    const graph = await projectGraphOf({
      'app.tsx': [
        'export const Panel = () => null;',
        'export function handler() {}',
        'export class Tool {}',
        'export function run(handler: () => void, tool: Tool): Tool {',
        '  return tool;',
        '}',
        'export const View = () => <Panel />;',
        '',
      ].join('\n'),
    });

    expect(edgesOf(graph, 'references')).toEqual([]);
    expect(edgesOf(graph, 'calls')).toEqual(['ts:app.tsx::View -> ts:app.tsx::Panel']);
  });
});
