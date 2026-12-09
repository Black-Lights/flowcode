import { beforeAll, describe, expect, it } from 'vitest';

import { hashText } from '../../parse/text';
import type { FileFacts, LanguageExtractor, RawCall, RawDef } from '../language';

import { createPythonExtractor } from './extract';

let extractor: LanguageExtractor;

beforeAll(async () => {
  extractor = await createPythonExtractor();
});

function extract(source: string): FileFacts {
  return extractor.extract('pkg/mod.py', source);
}

function def(facts: FileFacts, qualifiedName: string): RawDef {
  const found = facts.defs.find((candidate) => candidate.qualifiedName === qualifiedName);
  if (!found) throw new Error(`No definition named ${qualifiedName}`);
  return found;
}

function call(facts: FileFacts, ...parts: string[]): RawCall {
  const found = facts.calls.find((candidate) => candidate.parts.join('.') === parts.join('.'));
  if (!found) throw new Error(`No call to ${parts.join('.')}`);
  return found;
}

describe('Python definitions', () => {
  it('should find functions, classes and methods with their nesting', () => {
    const facts = extract(
      [
        'def top():',
        '    def inner():',
        '        pass',
        '',
        'class Parser:',
        '    def parse(self):',
        '        def helper():',
        '            pass',
        '    class Options:',
        '        def get(self): pass',
        '',
      ].join('\n'),
    );

    expect(facts.defs.map((d) => [d.qualifiedName, d.kind, d.parent])).toEqual([
      ['top', 'function', null],
      ['top.inner', 'function', 'top'],
      ['Parser', 'class', null],
      ['Parser.parse', 'method', 'Parser'],
      ['Parser.parse.helper', 'function', 'Parser.parse'],
      ['Parser.Options', 'class', 'Parser'],
      ['Parser.Options.get', 'method', 'Parser.Options'],
    ]);
  });

  it('should number a repeated name in one scope from the second occurrence', () => {
    const facts = extract(
      [
        'class C:',
        '    @property',
        '    def x(self): return 1',
        '    @x.setter',
        '    def x(self, value):',
        '        def check(): pass',
        'def f(): pass',
        'def f(): pass',
        'def f(): pass',
        '',
      ].join('\n'),
    );

    expect(facts.defs.map((d) => d.qualifiedName)).toEqual([
      'C',
      'C.x',
      'C.x~2',
      'C.x~2.check',
      'f',
      'f~2',
      'f~3',
    ]);
    expect(def(facts, 'C.x~2').name).toBe('x');
  });

  it('should find definitions nested in if, try and with blocks', () => {
    const facts = extract(
      [
        'if FAST:',
        '    def run(): pass',
        'else:',
        '    def run(): pass',
        'try:',
        '    class A: pass',
        'except ImportError:',
        '    A = None',
        '',
      ].join('\n'),
    );

    expect(facts.defs.map((d) => d.qualifiedName)).toEqual(['run', 'run~2', 'A']);
  });

  it('should record line and byte ranges, including decorators', () => {
    const source = ['import os', '', '@cache', 'def f(a):', '    return a', ''].join('\n');
    const facts = extract(source);
    const f = def(facts, 'f');

    expect(f.range).toEqual({ startLine: 3, endLine: 5, startByte: 11, endByte: 40 });
    expect(source.slice(f.range.startByte, f.range.endByte)).toBe(
      '@cache\ndef f(a):\n    return a',
    );
    expect(f.hash).toBe(hashText('@cache\ndef f(a):\n    return a'));
    expect(facts.range).toEqual({ startLine: 1, endLine: 5, startByte: 0, endByte: 41 });
    expect(facts.hash).toBe(hashText(source));
  });

  it('should report UTF-8 byte offsets when the file has non-ASCII text', () => {
    const source = 'x = "é€😀"\ndef f(): pass\n';
    const f = def(extract(source), 'f');
    const bytes = Buffer.from(source, 'utf8');

    expect(f.range.startByte).toBe(16);
    expect(bytes.subarray(f.range.startByte, f.range.endByte).toString('utf8')).toBe(
      'def f(): pass',
    );
  });

  it('should count a byte-order mark in byte offsets', () => {
    const source = '﻿def f(): pass\n';
    const facts = extract(source);
    const bytes = Buffer.from(source, 'utf8');
    const f = def(facts, 'f');

    expect(facts.diagnostics).toEqual([]);
    expect(f.range.startByte).toBe(3);
    expect(bytes.subarray(f.range.startByte, f.range.endByte).toString('utf8')).toBe(
      'def f(): pass',
    );
    expect(facts.range.endByte).toBe(bytes.length);
  });

  it('should build signatures from parameters, return type and base list', () => {
    const facts = extract(
      [
        'async def fetch(url: str,',
        '                *, timeout: float = 1.0) -> bytes: ...',
        'def plain(): ...',
        'class Child(Base, metaclass=Meta): ...',
        'class Alone: ...',
        '',
      ].join('\n'),
    );

    expect(def(facts, 'fetch').signature).toBe('(url: str, *, timeout: float = 1.0) -> bytes');
    expect(def(facts, 'plain').signature).toBe('()');
    expect(def(facts, 'Child').signature).toBe('(Base, metaclass=Meta)');
    expect(def(facts, 'Alone').signature).toBeUndefined();
  });

  it('should keep comments and multi-line padding out of a signature', () => {
    const facts = extract(
      [
        'def build(  # noqa: C901, PLR0912  # Complex by design',
        '    model: str | None = None,',
        '    tools: list[str] = (1,),  # the tools',
        '    *,',
        '    debug: bool = False,',
        ') -> dict[',
        '    str,  # key',
        '    int,',
        ']: ...',
        'class Store(',
        '    Base,  # storage',
        '    Mixin,',
        '): ...',
        'def one(a=(1,)): ...',
        '',
      ].join('\n'),
    );

    expect(def(facts, 'build').signature).toBe(
      '(model: str | None = None, tools: list[str] = (1,), *, debug: bool = False) -> dict[ str, int, ]',
    );
    expect(def(facts, 'Store').signature).toBe('(Base, Mixin)');
    // A one-element tuple keeps its comma: only the list's own trailing comma goes.
    expect(def(facts, 'one').signature).toBe('(a=(1,))');
  });

  it('should record decorators without the at sign', () => {
    const facts = extract(
      ['@staticmethod', '@app.route("/x",  methods=["GET"])', 'def view(): ...', ''].join('\n'),
    );

    expect(def(facts, 'view').decorators).toEqual([
      'staticmethod',
      'app.route("/x", methods=["GET"])',
    ]);
    expect(def(extract('def bare(): ...\n'), 'bare').decorators).toBeUndefined();
  });

  it('should record base classes as dotted names and skip keyword arguments', () => {
    const facts = extract('class C(Base, pkg.mod.Mixin, Generic[T], metaclass=M, *extra): ...\n');

    expect(def(facts, 'C').bases.map((base) => base.parts)).toEqual([
      ['Base'],
      ['pkg', 'mod', 'Mixin'],
      ['Generic'],
    ]);
  });

  it('should record parameters and assigned names as locals of a function', () => {
    const facts = extract(
      [
        'def f(a, b: int, c=1, d: str = "x", *args, e, **kwargs):',
        '    local = 1',
        '    first, (second, third) = pair',
        '    for item in items: pass',
        '    with open(p) as handle: pass',
        '    try: pass',
        '    except Error as err: pass',
        '    if (found := lookup()): pass',
        '    self.attr = 1',
        '    squares = [n for n in numbers]',
        '    key = lambda row: row()',
        '',
      ].join('\n'),
    );

    expect(def(facts, 'f').locals).toEqual(
      [
        'a',
        'args',
        'b',
        'c',
        'd',
        'e',
        'err',
        'first',
        'found',
        'handle',
        'item',
        'key',
        'kwargs',
        'local',
        'n',
        'row',
        'second',
        'squares',
        'third',
      ].sort(),
    );
  });

  it('should keep the locals of a nested function separate', () => {
    const facts = extract(
      ['def outer(a):', '    def inner(b):', '        c = 1', '    d = 2', ''].join('\n'),
    );

    expect(def(facts, 'outer').locals).toEqual(['a', 'd']);
    expect(def(facts, 'outer.inner').locals).toEqual(['b', 'c']);
  });
});

describe('Python calls', () => {
  it('should attribute a call to its innermost enclosing definition', () => {
    const facts = extract(
      [
        'setup()',
        'def f():',
        '    work()',
        '    def g():',
        '        deep()',
        'class C:',
        '    registry = build()',
        '    def m(self):',
        '        self.run()',
        'if __name__ == "__main__":',
        '    main()',
        '',
      ].join('\n'),
    );

    expect(call(facts, 'setup').scope).toBeNull();
    expect(call(facts, 'main').scope).toBeNull();
    expect(call(facts, 'work').scope).toBe('f');
    expect(call(facts, 'deep').scope).toBe('f.g');
    expect(call(facts, 'build').scope).toBe('C');
    expect(call(facts, 'self', 'run').scope).toBe('C.m');
  });

  it('should classify the receiver of a call', () => {
    const facts = extract(
      [
        'class C(B):',
        '    def m(self):',
        '        super().m()',
        '        make().run()',
        '        items[0].go()',
        '        handlers[0]()',
        '        a.b.c()',
        '',
      ].join('\n'),
    );

    expect(call(facts, 'm')).toMatchObject({ receiver: 'super', line: 3 });
    expect(call(facts, 'run').receiver).toBe('dynamic');
    expect(call(facts, 'make').receiver).toBe('name');
    expect(call(facts, 'go').receiver).toBe('dynamic');
    expect(call(facts, 'a', 'b', 'c').receiver).toBe('name');
    expect(facts.calls.filter((c) => c.parts.length === 0)).toHaveLength(1);
  });

  it('should evaluate decorators, default values and base classes in the enclosing scope', () => {
    const facts = extract(
      [
        'class C:',
        '    @register("x")',
        '    @plain',
        '    def m(self, value=default()): pass',
        'def outer():',
        '    class Inner(make_base()): pass',
        '',
      ].join('\n'),
    );

    expect(call(facts, 'register').scope).toBe('C');
    expect(call(facts, 'plain').scope).toBe('C');
    expect(call(facts, 'default').scope).toBe('C');
    expect(call(facts, 'make_base').scope).toBe('outer');
  });

  it('should find calls inside f-strings, lambdas and comprehensions', () => {
    const facts = extract(
      ['def f():', '    return f"{fmt(1)}", [g(x) for x in xs], lambda: h()', ''].join('\n'),
    );

    expect(facts.calls.map((c) => [c.parts.join('.'), c.scope])).toEqual([
      ['fmt', 'f'],
      ['g', 'f'],
      ['h', 'f'],
    ]);
  });

  it('should count type(x).attr = value as a call, which the grammar reads as a type alias', () => {
    const facts = extract(
      [
        'def f(dist):',
        '    type(dist).requires = make()',
        'type Alias = list[int]',
        'type Pair[T] = tuple[T, T]',
        '',
      ].join('\n'),
    );

    expect(facts.calls.map((c) => [c.parts.join('.'), c.scope, c.line])).toEqual([
      ['type', 'f', 2],
      ['make', 'f', 2],
    ]);
  });

  it('should use the line the callee name is on for a chained call', () => {
    const facts = extract(['result = (', '    builder', '    .step()', ')', ''].join('\n'));

    expect(call(facts, 'builder', 'step').line).toBe(3);
  });
});

describe('Python imports', () => {
  it('should record plain imports with aliases', () => {
    const facts = extract('import os\nimport a.b.c as abc, d\n');

    expect(facts.imports).toEqual([
      { module: 'os', level: 0, names: null, wildcard: false, alias: null, line: 1 },
      { module: 'a.b.c', level: 0, names: null, wildcard: false, alias: 'abc', line: 2 },
      { module: 'd', level: 0, names: null, wildcard: false, alias: null, line: 2 },
    ]);
  });

  it('should record from imports, relative levels and wildcards', () => {
    const facts = extract(
      [
        'from a.b import c, d as e',
        'from . import sibling',
        'from ..pkg.mod import (',
        '    One,',
        '    Two as Second,',
        ')',
        'from .star import *',
        '',
      ].join('\n'),
    );

    expect(facts.imports).toEqual([
      {
        module: 'a.b',
        level: 0,
        names: [
          { name: 'c', alias: null },
          { name: 'd', alias: 'e' },
        ],
        wildcard: false,
        alias: null,
        line: 1,
      },
      {
        module: '',
        level: 1,
        names: [{ name: 'sibling', alias: null }],
        wildcard: false,
        alias: null,
        line: 2,
      },
      {
        module: 'pkg.mod',
        level: 2,
        names: [
          { name: 'One', alias: null },
          { name: 'Two', alias: 'Second' },
        ],
        wildcard: false,
        alias: null,
        line: 3,
      },
      { module: 'star', level: 1, names: [], wildcard: true, alias: null, line: 7 },
    ]);
  });

  it('should ignore __future__ imports and find imports inside functions', () => {
    const facts = extract(
      ['from __future__ import annotations', 'def f():', '    import json', ''].join('\n'),
    );

    expect(facts.imports.map((i) => i.module)).toEqual(['json']);
  });
});

describe('Python diagnostics', () => {
  it('should report no diagnostics for valid code', () => {
    expect(extract('def f():\n    return 1\n').diagnostics).toEqual([]);
  });

  it('should report syntax errors and still index what it can', () => {
    const facts = extract(['def good(): pass', 'def broken(:', '    pass', ''].join('\n'));

    expect(facts.diagnostics.length).toBeGreaterThan(0);
    expect(facts.diagnostics[0]?.message).toMatch(/^Syntax error/);
    expect(facts.defs.map((d) => d.qualifiedName)).toContain('good');
  });

  it('should handle an empty file', () => {
    const facts = extract('');

    expect(facts.defs).toEqual([]);
    expect(facts.range).toEqual({ startLine: 1, endLine: 1, startByte: 0, endByte: 0 });
  });

  it('should not overflow the stack on a deeply nested expression', () => {
    const facts = extract(`x = ${'1 + '.repeat(5000)}1\ndef after(): pass\n`);

    expect(facts.defs.map((d) => d.qualifiedName)).toEqual(['x', 'after']);
  });
});
