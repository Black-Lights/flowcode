import { describe, expect, it } from 'vitest';

import { edgeOf, edgesOf, graphOf, nodeOf, py } from '../test-utils/graph-of';

describe('calls: where the edge starts', () => {
  it('should start a module-level call at the file node', async () => {
    const graph = await graphOf({
      'app.py': py(
        'def setup(): pass',
        'def main(): pass',
        '',
        'setup()',
        'if __name__ == "__main__":',
        '    main()',
      ),
    });

    expect(edgesOf(graph, 'calls')).toEqual([
      'py:app.py -> py:app.py::main',
      'py:app.py -> py:app.py::setup',
    ]);
    expect(edgeOf(graph, 'calls', 'py:app.py', 'py:app.py::main')?.lines).toEqual([6]);
    expect(nodeOf(graph, 'py:app.py').callStats).toEqual({
      total: 2,
      resolved: 2,
      ambiguous: 0,
      unmatched: 0,
    });
  });

  it('should start a call at its innermost enclosing definition', async () => {
    const graph = await graphOf({
      'app.py': py(
        'def target(): pass',
        'def outer():',
        '    def inner():',
        '        target()',
        'class C:',
        '    def m(self):',
        '        target()',
      ),
    });

    expect(edgesOf(graph, 'calls')).toEqual([
      'py:app.py::C.m -> py:app.py::target',
      'py:app.py::outer.inner -> py:app.py::target',
    ]);
  });

  it('should treat a decorator with no parentheses as a call from the enclosing scope', async () => {
    const graph = await graphOf({
      'app.py': py(
        'def deco(fn): return fn',
        '@deco',
        'def target(): pass',
        'class K:',
        '    @deco',
        '    def m(self): pass',
      ),
    });

    expect(edgesOf(graph, 'calls')).toEqual([
      'py:app.py -> py:app.py::deco',
      'py:app.py::K -> py:app.py::deco',
    ]);
  });
});

describe('calls: exact resolution', () => {
  it('should resolve imported functions, aliases and module attributes', async () => {
    const graph = await graphOf({
      'pkg/__init__.py': '',
      'pkg/mod.py': py('def f(): pass', 'def g(): pass', 'def h(): pass'),
      'app.py': py(
        'import pkg.mod',
        'import pkg.mod as m',
        'from pkg.mod import f, g as renamed',
        'def run():',
        '    f()',
        '    renamed()',
        '    m.h()',
        '    pkg.mod.h()',
      ),
    });

    expect(edgesOf(graph, 'calls')).toEqual([
      'py:app.py::run -> py:pkg/mod.py::f',
      'py:app.py::run -> py:pkg/mod.py::g',
      'py:app.py::run -> py:pkg/mod.py::h',
    ]);
    expect(edgeOf(graph, 'calls', 'py:app.py::run', 'py:pkg/mod.py::h')).toMatchObject({
      confidence: 'exact',
      lines: [7, 8],
    });
  });

  it('should follow a re-export chain to the definition', async () => {
    const graph = await graphOf({
      'core/impl.py': py('def make(): pass'),
      'core/api.py': py('from .impl import make'),
      'core/__init__.py': py('from .api import make as create'),
      'app.py': py('from core import create', 'create()'),
    });

    expect(edgesOf(graph, 'calls')).toEqual(['py:app.py -> py:core/impl.py::make']);
    expect(graph.edges.every((edge) => edge.confidence === 'exact')).toBe(true);
  });

  it('should treat calling a class as an edge to the class', async () => {
    const graph = await graphOf({
      'app.py': py('class Thing: pass', 'def run():', '    return Thing()'),
    });

    expect(edgesOf(graph, 'calls')).toEqual(['py:app.py::run -> py:app.py::Thing']);
  });

  it('should resolve static calls through a class', async () => {
    const graph = await graphOf({
      'm.py': py('class Tool:', '    @staticmethod', '    def build(): pass'),
      'u.py': py(
        'import m',
        'from m import Tool',
        'def run():',
        '    Tool.build()',
        '    m.Tool.build()',
      ),
    });

    expect(edgeOf(graph, 'calls', 'py:u.py::run', 'py:m.py::Tool.build')).toMatchObject({
      confidence: 'exact',
      lines: [4, 5],
    });
  });

  it('should resolve self and cls calls on the class', async () => {
    const graph = await graphOf({
      'app.py': py(
        'class F:',
        '    @classmethod',
        '    def make(cls):',
        '        return cls.build()',
        '    @classmethod',
        '    def build(cls): pass',
        '    def run(self):',
        '        self.make()',
        '        def later():',
        '            self.build()',
      ),
    });

    expect(edgesOf(graph, 'calls')).toEqual([
      'py:app.py::F.make -> py:app.py::F.build',
      'py:app.py::F.run -> py:app.py::F.make',
      'py:app.py::F.run.later -> py:app.py::F.build',
    ]);
  });

  it('should resolve an inherited method through a base class in another file', async () => {
    const graph = await graphOf({
      'base.py': py('class Base:', '    def describe(self): pass'),
      'mid.py': py('from base import Base', 'class Mid(Base): pass'),
      'leaf.py': py(
        'from mid import Mid',
        'class Leaf(Mid):',
        '    def run(self):',
        '        self.describe()',
      ),
    });

    expect(
      edgeOf(graph, 'calls', 'py:leaf.py::Leaf.run', 'py:base.py::Base.describe'),
    ).toMatchObject({ confidence: 'exact' });
  });

  it('should resolve super() to the base class method, not to itself', async () => {
    const graph = await graphOf({
      'app.py': py(
        'class Base:',
        '    def setup(self): pass',
        'class Child(Base):',
        '    def setup(self):',
        '        super().setup()',
      ),
    });

    expect(edgesOf(graph, 'calls')).toEqual(['py:app.py::Child.setup -> py:app.py::Base.setup']);
  });

  it('should resolve a call to the last definition of a repeated name', async () => {
    const graph = await graphOf({
      'app.py': py('def f(): pass', 'def f(): pass', 'def run(): f()'),
    });

    expect(edgesOf(graph, 'calls')).toEqual(['py:app.py::run -> py:app.py::f~2']);
  });

  it('should bind the public names of a wildcard import', async () => {
    const graph = await graphOf({
      'star.py': py('def exported(): pass', 'def _private(): pass'),
      'user.py': py('from star import *', 'def run():', '    exported()', '    _private()'),
    });

    expect(edgesOf(graph, 'calls')).toEqual(['py:user.py::run -> py:star.py::exported']);
    expect(nodeOf(graph, 'py:user.py::run').callStats).toMatchObject({ resolved: 1, ambiguous: 1 });
  });
});

describe('calls: Python scoping', () => {
  it('should not resolve a parameter that shadows a module-level function', async () => {
    const graph = await graphOf({
      'app.py': py('def handler(): pass', 'def run(handler):', '    handler()'),
    });

    expect(edgesOf(graph, 'calls')).toEqual([]);
    expect(nodeOf(graph, 'py:app.py::run').callStats).toEqual({
      total: 1,
      resolved: 0,
      ambiguous: 0,
      unmatched: 1,
    });
  });

  it('should not resolve a local variable that shadows a module-level function', async () => {
    const graph = await graphOf({
      'app.py': py('def make(): pass', 'def run():', '    make = pick()', '    make()'),
    });

    expect(edgesOf(graph, 'calls')).toEqual([]);
  });

  it('should prefer a nested definition over a module-level one', async () => {
    const graph = await graphOf({
      'app.py': py('def helper(): pass', 'def run():', '    def helper(): pass', '    helper()'),
    });

    expect(edgesOf(graph, 'calls')).toEqual(['py:app.py::run -> py:app.py::run.helper']);
  });

  it('should see class-body names from the class body but not from its methods', async () => {
    const graph = await graphOf({
      'app.py': py(
        'def helper(): pass',
        'class C:',
        '    def helper(): pass',
        '    value = helper()',
        '    def m(self):',
        '        helper()',
      ),
    });

    expect(edgesOf(graph, 'calls')).toEqual([
      'py:app.py::C -> py:app.py::C.helper',
      'py:app.py::C.m -> py:app.py::helper',
    ]);
  });
});

describe('calls: name matching and dropped calls', () => {
  it('should add a heuristic edge when one project method has the name', async () => {
    const graph = await graphOf({
      'a.py': py('class Engine:', '    def ignite(self): pass'),
      'b.py': py('def run(engine):', '    engine.ignite()', '    make().ignite()'),
    });

    expect(edgeOf(graph, 'calls', 'py:b.py::run', 'py:a.py::Engine.ignite')).toMatchObject({
      confidence: 'heuristic',
      lines: [2, 3],
    });
  });

  it('should drop and count a call when two project methods have the name', async () => {
    const graph = await graphOf({
      'a.py': py('class A:', '    def go(self): pass', 'class B:', '    def go(self): pass'),
      'b.py': py('def run(x):', '    x.go()'),
    });

    expect(edgesOf(graph, 'calls')).toEqual([]);
    expect(nodeOf(graph, 'py:b.py::run').callStats).toEqual({
      total: 1,
      resolved: 0,
      ambiguous: 1,
      unmatched: 0,
    });
  });

  it('should not trust a name match for a built-in type method or a dunder', async () => {
    const graph = await graphOf({
      'a.py': py('class Bag:', '    def add(self, item): pass', '    def __enter__(self): pass'),
      'b.py': py('def run(items, ctx):', '    items.add(1)', '    ctx.__enter__()'),
    });

    expect(edgesOf(graph, 'calls')).toEqual([]);
    expect(nodeOf(graph, 'py:b.py::run').callStats).toMatchObject({ total: 2, ambiguous: 2 });
  });

  it('should not trust a name match for a common standard-library method', async () => {
    const graph = await graphOf({
      'a.py': py(
        'class Stub:',
        '    def read_text(self): pass',
        '    def parse_args(self): pass',
        '    def result(self): pass',
      ),
      'b.py': py(
        'def run(path, parser, future):',
        '    path.read_text()',
        '    parser.parse_args()',
        '    future.result()',
      ),
    });

    expect(edgesOf(graph, 'calls')).toEqual([]);
    expect(nodeOf(graph, 'py:b.py::run').callStats).toMatchObject({ total: 3, ambiguous: 3 });
  });

  it('should not match a method of a class defined inside another function', async () => {
    const graph = await graphOf({
      'a.py': py(
        'def make_stub():',
        '    class Stub:',
        '        def poke(self): pass',
        '    def use(thing):',
        '        thing.poke()',
        '    return Stub()',
        'def elsewhere(thing):',
        '    thing.poke()',
      ),
      'b.py': py('def run(thing):', '    thing.poke()'),
    });

    // Only the call inside the function that defines the class can reach it.
    expect(edgesOf(graph, 'calls')).toEqual([
      'py:a.py::make_stub -> py:a.py::make_stub.Stub',
      'py:a.py::make_stub.use -> py:a.py::make_stub.Stub.poke',
    ]);
    expect(nodeOf(graph, 'py:b.py::run').callStats).toMatchObject({ unmatched: 1, ambiguous: 0 });
    expect(nodeOf(graph, 'py:a.py::elsewhere').callStats).toMatchObject({ unmatched: 1 });
  });

  it('should ignore a class inside a function when one module-level method shares the name', async () => {
    const graph = await graphOf({
      'a.py': py('class Real:', '    def poke(self): pass'),
      'b.py': py('def helper():', '    class Fake:', '        def poke(self): pass'),
      'c.py': py('def run(thing):', '    thing.poke()'),
    });

    expect(edgesOf(graph, 'calls')).toEqual(['py:c.py::run -> py:a.py::Real.poke']);
  });

  it('should count builtins and third-party calls as unmatched', async () => {
    const graph = await graphOf({
      'lib.py': py('def array(): pass'),
      'app.py': py(
        'import numpy as np',
        'from numpy import array',
        'def run(rows):',
        '    print(len(rows))',
        '    np.zeros(3)',
        '    array()',
        '    rows[0]()',
      ),
    });

    expect(edgesOf(graph, 'calls')).toEqual([]);
    expect(nodeOf(graph, 'py:app.py::run').callStats).toEqual({
      total: 5,
      resolved: 0,
      ambiguous: 0,
      unmatched: 5,
    });
  });

  it('should drop a bare name the file never binds, even when the project defines it', async () => {
    const graph = await graphOf({
      'a.py': py('def orphan(): pass'),
      'b.py': py('def run():', '    orphan()'),
    });

    expect(edgesOf(graph, 'calls')).toEqual([]);
    expect(nodeOf(graph, 'py:b.py::run').callStats).toMatchObject({ ambiguous: 1, unmatched: 0 });
  });

  it('should not guess when self.method is missing on the class and its bases', async () => {
    const graph = await graphOf({
      'a.py': py('class Other:', '    def render(self): pass'),
      'b.py': py('class View:', '    def show(self):', '        self.render()'),
    });

    expect(edgesOf(graph, 'calls')).toEqual([]);
    expect(nodeOf(graph, 'py:b.py::View.show').callStats).toMatchObject({ ambiguous: 1 });
  });

  it('should keep one edge per pair, merge its lines and let exact win', async () => {
    const graph = await graphOf({
      'app.py': py(
        'class A:',
        '    def only(self): pass',
        '    def run(self, other):',
        '        other.only()',
        '        self.only()',
        '        other.only()',
      ),
    });

    expect(graph.edges.filter((edge) => edge.kind === 'calls')).toEqual([
      {
        id: 'calls:py:app.py::A.run->py:app.py::A.only',
        source: 'py:app.py::A.run',
        target: 'py:app.py::A.only',
        kind: 'calls',
        confidence: 'exact',
        lines: [4, 5, 6],
      },
    ]);
  });

  it('should account for every call site on every node', async () => {
    const graph = await graphOf({
      'a.py': py('class A:', '    def go(self): pass', 'class B:', '    def go(self): pass'),
      'b.py': py('import os', 'def run(x):', '    x.go()', '    os.getcwd()', '    run(x)'),
    });

    for (const node of graph.nodes) {
      if (!node.callStats) continue;
      const { total, resolved, ambiguous, unmatched } = node.callStats;
      expect(resolved + ambiguous + unmatched).toBe(total);
    }
    expect(nodeOf(graph, 'py:b.py::run').callStats).toEqual({
      total: 3,
      resolved: 1,
      ambiguous: 1,
      unmatched: 1,
    });
  });
});

describe('inherits', () => {
  it('should resolve bases in the same file, imported and dotted', async () => {
    const graph = await graphOf({
      'models.py': py('class Base: pass', 'class Local(Base): pass'),
      'app.py': py(
        'import models',
        'from models import Base as Root',
        'class One(Root): pass',
        'class Two(models.Base): pass',
      ),
    });

    expect(edgesOf(graph, 'inherits')).toEqual([
      'py:app.py::One -> py:models.py::Base',
      'py:app.py::Two -> py:models.py::Base',
      'py:models.py::Local -> py:models.py::Base',
    ]);
    expect(edgeOf(graph, 'inherits', 'py:app.py::Two', 'py:models.py::Base')).toMatchObject({
      confidence: 'exact',
      lines: [4],
    });
  });

  it('should match an unbound base by name only when one project class has it', async () => {
    const unique = await graphOf({
      'a.py': py('class Widget:', '    def draw(self): pass'),
      'b.py': py('class Button(Widget):', '    def click(self):', '        self.draw()'),
    });

    expect(edgeOf(unique, 'inherits', 'py:b.py::Button', 'py:a.py::Widget')?.confidence).toBe(
      'heuristic',
    );
    // A method found through a guessed base is itself a guess.
    expect(
      edgeOf(unique, 'calls', 'py:b.py::Button.click', 'py:a.py::Widget.draw')?.confidence,
    ).toBe('heuristic');

    const twice = await graphOf({
      'a.py': py('class Widget: pass'),
      'c.py': py('class Widget: pass'),
      'b.py': py('class Button(Widget): pass'),
    });

    expect(edgesOf(twice, 'inherits')).toEqual([]);
  });

  it('should not match an unbound base to a class defined inside a function', async () => {
    const graph = await graphOf({
      'a.py': py('def make():', '    class Widget: pass'),
      'b.py': py('class Button(Widget): pass'),
    });

    expect(edgesOf(graph, 'inherits')).toEqual([]);
  });

  it('should add no edge for a base outside the project', async () => {
    const graph = await graphOf({
      'app.py': py('import abc', 'class X(abc.ABC, Exception): pass'),
    });

    expect(edgesOf(graph, 'inherits')).toEqual([]);
  });

  it('should survive an inheritance cycle', async () => {
    const graph = await graphOf({
      'app.py': py('class A(B):', '    def m(self):', '        self.missing()', 'class B(A): pass'),
    });

    expect(edgesOf(graph, 'inherits')).toEqual([
      'py:app.py::A -> py:app.py::B',
      'py:app.py::B -> py:app.py::A',
    ]);
  });
});

describe('imports', () => {
  it('should link files and record modules outside the project', async () => {
    const graph = await graphOf({
      'pkg/__init__.py': py('from . import a'),
      'pkg/a.py': py('import os', 'from ..missing import x', 'from . import b'),
      'pkg/b.py': py('import numpy.linalg as la'),
    });

    expect(edgesOf(graph, 'imports')).toEqual([
      'py:pkg/__init__.py -> py:pkg/a.py',
      'py:pkg/a.py -> py:pkg/__init__.py',
      'py:pkg/a.py -> py:pkg/b.py',
    ]);
    expect(graph.externalImports).toEqual([
      { source: 'py:pkg/a.py', module: 'os', line: 1 },
      { source: 'py:pkg/a.py', module: '..missing', line: 2 },
      { source: 'py:pkg/b.py', module: 'numpy.linalg', line: 1 },
    ]);
  });

  it('should carry the confidence of a guessed module to the edge', async () => {
    const graph = await graphOf({
      'tools/util.py': py('def helper(): pass'),
      'app/main.py': py('import util', 'util.helper()'),
    });

    expect(edgeOf(graph, 'imports', 'py:app/main.py', 'py:tools/util.py')?.confidence).toBe(
      'heuristic',
    );
    expect(edgeOf(graph, 'calls', 'py:app/main.py', 'py:tools/util.py::helper')?.confidence).toBe(
      'heuristic',
    );
  });

  it('should survive an import cycle with a name neither file defines', async () => {
    const graph = await graphOf({
      'a.py': py('from b import thing', 'def run(): thing()'),
      'b.py': py('from a import thing'),
    });

    expect(edgesOf(graph, 'imports')).toEqual(['py:a.py -> py:b.py', 'py:b.py -> py:a.py']);
    expect(edgesOf(graph, 'calls')).toEqual([]);
    expect(nodeOf(graph, 'py:a.py::run').callStats).toMatchObject({ unmatched: 1 });
  });
});
