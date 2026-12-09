import { describe, expect, it } from 'vitest';

import {
  createJavaScriptExtractor,
  createTypeScriptExtractor,
} from '../languages/ecmascript/extract';
import type { FileFacts, LanguageExtractor } from '../languages/language';
import { createPythonExtractor } from '../languages/python/extract';
import { py } from '../test-utils/graph-of';

import { GraphBuilder, buildCodeGraph } from './build';
import type { ProjectConfig } from './build';

const extractors: LanguageExtractor[] = await Promise.all([
  createPythonExtractor(),
  createJavaScriptExtractor(),
  createTypeScriptExtractor(),
]);

function factsOf(files: Record<string, string>): FileFacts[] {
  return Object.entries(files).map(([path, text]) => {
    const extension = path.slice(path.lastIndexOf('.')).toLowerCase();
    const extractor = extractors.find((candidate) => candidate.extensions.includes(extension));
    if (!extractor) throw new Error(`No extractor for ${path}`);
    return extractor.extract(path, text);
  });
}

/**
 * A project that is edited step by step. After every step the graph the builder keeps up
 * to date must be the graph a build from nothing gives for the same files.
 */
class Project {
  private files: Record<string, string>;
  private facts = new Map<string, FileFacts>();
  private readonly builder = new GraphBuilder('test');

  constructor(
    files: Record<string, string>,
    private readonly config: ProjectConfig = {},
  ) {
    this.files = { ...files };
  }

  /** Applies edits (null removes a file) and checks the builder against a fresh build. */
  step(edits: Record<string, string | null> = {}): { full: boolean; resolved: number } {
    for (const [path, text] of Object.entries(edits)) {
      if (text === null) {
        this.files = Object.fromEntries(
          Object.entries(this.files).filter(([known]) => known !== path),
        );
        this.facts.delete(path);
      } else {
        this.files[path] = text;
        // Only an edited file gets new facts, as with the indexer's cache.
        const [facts] = factsOf({ [path]: text });
        if (facts) this.facts.set(path, facts);
      }
    }
    for (const [path, text] of Object.entries(this.files)) {
      if (!this.facts.has(path)) {
        const [facts] = factsOf({ [path]: text });
        if (facts) this.facts.set(path, facts);
      }
    }
    const all = [...this.facts.values()];
    const graph = this.builder.update(all, [], this.config);
    expect(graph).toEqual(buildCodeGraph('test', factsOf(this.files), [], this.config));
    return { ...this.builder.stats };
  }
}

const SHOP = {
  'shop/__init__.py': '',
  'shop/pricing.py': py(
    'TAX = 0.2',
    'def total(items):',
    '    return round_up(sum(items))',
    'def round_up(value):',
    '    return value',
  ),
  'shop/cart.py': py(
    'from shop.pricing import total',
    'from shop import pricing',
    'class Cart:',
    '    def checkout(self):',
    '        return total(self.items)',
    '    def tax(self):',
    '        return pricing.TAX',
  ),
  'shop/report.py': py('def show(cart):', '    cart.checkout()', '    cart.refresh()'),
  'main.py': py('from shop.cart import Cart', 'Cart().checkout()'),
};

describe('GraphBuilder', () => {
  it('should resolve every file the first time and nothing when nothing changed', () => {
    const project = new Project(SHOP);

    expect(project.step()).toEqual({ full: true, resolved: 5 });
    expect(project.step()).toEqual({ full: false, resolved: 0 });
  });

  it('should resolve one file when a function body changes', () => {
    const project = new Project(SHOP);
    project.step();

    const stats = project.step({
      'shop/pricing.py': py(
        'TAX = 0.2',
        'def total(items):',
        '    subtotal = sum(items)',
        '    return round_up(subtotal)',
        'def round_up(value):',
        '    return value + 1',
      ),
    });

    expect(stats).toEqual({ full: false, resolved: 1 });
  });

  it('should resolve the importers again when a definition is renamed', () => {
    const project = new Project(SHOP);
    project.step();

    const stats = project.step({
      'shop/pricing.py': py(
        'TAX = 0.2',
        'def grand_total(items):',
        '    return round_up(sum(items))',
        'def round_up(value):',
        '    return value',
      ),
    });

    // pricing.py itself and cart.py, which imports from it; not report.py or main.py.
    expect(stats.full).toBe(false);
    expect(stats.resolved).toBe(2);
  });

  it('should resolve a caller again when a method it could mean by name appears', () => {
    const project = new Project(SHOP);
    project.step();

    // `cart.refresh()` in report.py had no candidate; now it has exactly one.
    const stats = project.step({
      'shop/cart.py': py(
        'from shop.pricing import total',
        'from shop import pricing',
        'class Cart:',
        '    def checkout(self):',
        '        return total(self.items)',
        '    def tax(self):',
        '        return pricing.TAX',
        '    def refresh(self):',
        '        pass',
      ),
    });

    expect(stats.full).toBe(false);
    // cart.py and report.py (the name match). main.py imports Cart, and what it found in
    // cart.py is what it still finds there.
    expect(stats.resolved).toBe(2);
  });

  it('should resolve only the files that missed a name when a file gains it', () => {
    const project = new Project({
      'lib/core.py': py('def start(): pass'),
      'app.py': py('from lib import core', 'core.start()'),
      'later.py': py('from lib import core', 'core.stop()', 'TABLE = [core.LIMIT]'),
      'other.py': py('from lib.core import start', 'start()'),
    });
    project.step();

    const stats = project.step({
      'lib/core.py': py('def start(): pass', 'def stop(): pass', 'LIMIT = 3'),
    });

    // core.py and later.py, which had looked for `stop` and `LIMIT` in it.
    expect(stats).toEqual({ full: false, resolved: 2 });
  });

  it('should notice a method a subclass in another file was already calling', () => {
    const project = new Project({
      'base.py': py('class Base:', '    def run(self): pass'),
      'sub.py': py(
        'from base import Base',
        'class Sub(Base):',
        '    def go(self):',
        '        self.run()',
        '        self.halt()',
      ),
      'user.py': py('from base import Base', 'Base().run()'),
    });
    project.step();

    const stats = project.step({
      'base.py': py('class Base:', '    def run(self): pass', '    def halt(self): pass'),
    });
    expect(stats).toEqual({ full: false, resolved: 2 });

    // A method that hides the inherited one, added in the subclass itself.
    project.step({
      'sub.py': py(
        'from base import Base',
        'class Sub(Base):',
        '    def go(self):',
        '        self.run()',
        '    def run(self): pass',
      ),
    });
  });

  it('should treat a new name that the file also imports as a change of everything', () => {
    const project = new Project({
      'impl.py': py('def start(): pass'),
      'api.py': py('from impl import start'),
      'app.py': py('from api import start', 'start()'),
    });
    project.step();

    // api.py now defines `start` itself: app.py calls that one.
    const stats = project.step({ 'api.py': py('from impl import start', 'def start(): pass') });
    expect(stats.resolved).toBe(2);
  });

  it('should bind a new public name in a file that takes everything with a wildcard', () => {
    const project = new Project({
      'lib/core.py': py('def start(): pass'),
      'lib/api.py': py('from lib.core import *'),
      'app.py': py('from lib import api', 'api.stop()'),
      'idle.py': py('from lib.core import start', 'start()'),
    });
    project.step();

    const stats = project.step({ 'lib/core.py': py('def start(): pass', 'def stop(): pass') });
    // core.py, api.py (its wildcard binds one more name) and app.py; not idle.py.
    expect(stats).toEqual({ full: false, resolved: 3 });
  });

  it('should follow a change through a wildcard import and a re-export', () => {
    const project = new Project({
      'lib/core.py': py('def start(): pass'),
      'lib/api.py': py('from lib.core import *'),
      'app.py': py('from lib.api import start, stop', 'start()', 'stop()'),
    });
    project.step();

    // `stop` appears in core.py: api.py now binds it, and app.py's call finds it.
    const stats = project.step({ 'lib/core.py': py('def start(): pass', 'def stop(): pass') });

    expect(stats.full).toBe(false);
    expect(stats.resolved).toBe(3);
  });

  it('should follow a change of a base class to the classes that inherit from it', () => {
    const project = new Project({
      'base.py': py('class Base:', '    def run(self): pass'),
      'mid.py': py('from base import Base', 'class Mid(Base): pass'),
      'leaf.py': py(
        'from mid import Mid',
        'class Leaf(Mid):',
        '    def go(self):',
        '        self.run()',
        '        self.halt()',
      ),
    });
    project.step();

    project.step({
      'base.py': py('class Base:', '    def run(self): pass', '    def halt(self): pass'),
    });
    project.step({ 'base.py': py('class Base:', '    def halt(self): pass') });
    project.step({ 'mid.py': py('class Mid: pass') });
  });

  it('should resolve everything when a file is added or removed', () => {
    const project = new Project(SHOP);
    project.step();

    expect(project.step({ 'shop/extra.py': py('def more(): pass') }).full).toBe(true);
    expect(project.step({ 'shop/extra.py': null }).full).toBe(true);
    expect(project.step({ 'shop/report.py': null, 'main.py': py('print(1)') }).full).toBe(true);
  });

  it('should keep up through a long series of edits in two languages', () => {
    const project = new Project({
      ...SHOP,
      'web/api.ts': 'export function load() { return 1; }\nexport const TABLE = { load };\n',
      'web/app.ts':
        "import { TABLE, load } from './api';\nexport function run() { return TABLE.load() + load(); }\n",
    });
    project.step();

    project.step({
      'web/api.ts': 'export function load() { return 2; }\nexport const TABLE = { load };\n',
    });
    project.step({
      'web/api.ts':
        'export function fetchAll() { return 2; }\nexport const TABLE = { fetchAll };\n',
    });
    project.step({
      'web/app.ts':
        "import { TABLE } from './api';\nexport function run() { return TABLE.fetchAll(); }\n",
      'shop/pricing.py': py('def total(items):', '    return 0'),
    });
    project.step({ 'shop/cart.py': py('class Cart:', '    def checkout(self): pass') });
    project.step({
      'main.py': py('from shop.cart import Cart', 'from shop.report import show', 'show(Cart())'),
    });
    project.step({ 'shop/report.py': py('def show(cart):', '    cart.checkout()') });
  });

  it('should not let sub-projects that start to import each other go unnoticed', () => {
    const project = new Project(
      {
        'core/corelib/__init__.py': '',
        'core/corelib/engine.py': py('class Engine:', '    def ignite(self): pass'),
        'cli/main.py': py('def run(engine):', '    engine.ignite()'),
        'cli/other.py': py('def also(engine):', '    engine.ignite()'),
      },
      { scopes: ['core', 'cli'] },
    );
    project.step();

    // cli starts to import from core: both files of cli can now match into it.
    const stats = project.step({
      'cli/main.py': py('import corelib', 'def run(engine):', '    engine.ignite()'),
    });
    expect(stats.full).toBe(true);
  });

  it('should hand back the same node objects for files it did not resolve again', () => {
    const builder = new GraphBuilder('test');
    const facts = factsOf(SHOP);
    const first = builder.update(facts);
    const edited = factsOf({ 'main.py': py('from shop.cart import Cart', 'Cart().tax()') });
    const second = builder.update(
      facts.map((file) => (file.path === 'main.py' ? (edited[0] ?? file) : file)),
    );

    const node = (graph: typeof first, id: string) => graph.nodes.find((entry) => entry.id === id);
    expect(node(second, 'py:shop/cart.py::Cart')).toBe(node(first, 'py:shop/cart.py::Cart'));
    expect(node(second, 'py:main.py')).not.toBe(node(first, 'py:main.py'));
    // The graph of the run before is not altered by the next run.
    expect(first.edges.map((edge) => edge.id)).toContain(
      'calls:py:main.py->py:shop/cart.py::Cart.checkout',
    );
    expect(second.edges.map((edge) => edge.id)).not.toContain(
      'calls:py:main.py->py:shop/cart.py::Cart.checkout',
    );
  });
});
