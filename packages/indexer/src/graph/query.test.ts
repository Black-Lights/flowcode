import { beforeAll, describe, expect, it } from 'vitest';

import { AmbiguousNodeError, NodeNotFoundError } from '../errors';
import { indexProject } from '../index-project';
import { SAMPLE_PROJECT } from '../test-utils/fixtures';

import {
  createGraphIndex,
  findNodes,
  findPath,
  getCallees,
  getCallers,
  getChildren,
  getImporters,
  getImports,
  getOutline,
  resolveNodeRef,
  summarizeGraph,
} from './query';
import type { EdgeHit, GraphIndex, OutlineEntry } from './query';

let index: GraphIndex;

beforeAll(async () => {
  index = createGraphIndex(await indexProject(SAMPLE_PROJECT));
});

function ids(hits: readonly EdgeHit[]): string[] {
  return hits.map((hit) => hit.node.id);
}

describe('resolveNodeRef', () => {
  it('should accept a full ID, the end of an ID and a unique label', () => {
    const id = 'py:shop/cart.py::Cart.total';

    expect(resolveNodeRef(index, id).id).toBe(id);
    expect(resolveNodeRef(index, 'cart.py::Cart.total').id).toBe(id);
    expect(resolveNodeRef(index, 'Cart.total').id).toBe(id);
    expect(resolveNodeRef(index, 'total').id).toBe(id);
    expect(resolveNodeRef(index, 'shop/cart.py').id).toBe('py:shop/cart.py');
    expect(resolveNodeRef(index, 'cart.py').id).toBe('py:shop/cart.py');
  });

  it('should not match the middle of a name', () => {
    // "otal" ends "Cart.total" but does not start at a boundary.
    expect(() => resolveNodeRef(index, 'otal')).toThrow(NodeNotFoundError);
  });

  it('should list the candidates when a reference is ambiguous', () => {
    let caught: unknown;
    try {
      resolveNodeRef(index, 'label');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(AmbiguousNodeError);
    expect((caught as AmbiguousNodeError).candidates.map((node) => node.id)).toEqual([
      'py:shop/models.py::Base.label',
      'py:shop/models.py::Item.label',
    ]);
  });

  it('should throw when nothing matches', () => {
    expect(() => resolveNodeRef(index, 'nope')).toThrow(NodeNotFoundError);
  });
});

describe('findNodes', () => {
  it('should rank an exact label before a prefix and a substring', () => {
    expect(findNodes(index, 'label').map((node) => node.id)).toEqual([
      'py:shop/models.py::Base.label',
      'py:shop/models.py::Item.label',
      'py:scripts/report.py::Report.label_all',
    ]);
  });

  it('should ignore case, filter by kind and respect the limit', () => {
    expect(findNodes(index, 'CART', { kind: 'class' }).map((node) => node.id)).toEqual([
      'py:shop/cart.py::Cart',
    ]);
    expect(findNodes(index, 'e', { limit: 3 })).toHaveLength(3);
    expect(findNodes(index, 'zzz')).toEqual([]);
  });
});

describe('getCallers and getCallees', () => {
  it('should list who calls a function, with the edge', () => {
    const hits = getCallers(index, 'py:shop/pricing.py::total_price');

    expect(ids(hits)).toEqual([
      'py:main.py::main',
      'py:scripts/report.py::build',
      'py:shop/cart.py::Cart.total',
    ]);
    expect(hits[0]?.edge).toMatchObject({ confidence: 'exact', lines: [9] });
  });

  it('should list what a function calls', () => {
    expect(ids(getCallees(index, 'py:shop/cart.py::Cart.summary'))).toEqual([
      'py:shop/cart.py::Cart.total',
      'py:shop/models.py::Base.describe',
      'py:shop/util/text.py::slugify',
    ]);
  });

  it('should count only instantiations for a class unless asked to go deep', () => {
    const cart = 'py:shop/cart.py::Cart';

    expect(ids(getCallers(index, cart))).toEqual(['py:main.py::main']);
    expect(ids(getCallers(index, cart, { deep: true }))).toEqual([
      'py:main.py::main',
      'py:shop/util/text.py::Renderer.render',
    ]);
  });

  it('should go deep by default for a file and leave out calls inside it', () => {
    expect(ids(getCallers(index, 'py:shop/pricing.py'))).toEqual([
      'py:main.py::main',
      'py:scripts/report.py::build',
      'py:shop/cart.py::Cart.total',
      'py:shop/cart.py::Cart.total',
    ]);
    expect(ids(getCallees(index, 'py:shop/pricing.py'))).toEqual(['py:shop/models.py::Item']);
    expect(ids(getCallees(index, 'py:shop/pricing.py', { deep: false }))).toEqual([]);
  });

  it('should aggregate a folder', () => {
    expect(ids(getCallers(index, 'dir:scripts'))).toEqual([]);
    expect(ids(getCallees(index, 'dir:scripts'))).toEqual(['py:shop/pricing.py::total_price']);
  });

  it('should throw for an unknown node', () => {
    expect(() => getCallers(index, 'py:nope.py::f')).toThrow(NodeNotFoundError);
  });
});

describe('getImports and getImporters', () => {
  it('should split imports into project files and outside modules', () => {
    const imports = getImports(index, 'py:scripts/report.py');

    expect(ids(imports.internal)).toEqual([
      'py:scripts/helpers.py',
      'py:shop/__init__.py',
      'py:shop/pricing.py',
    ]);
    expect(imports.external.map((external) => external.module)).toEqual([
      'os',
      'numpy',
      'missing_pkg.sub',
    ]);
  });

  it('should answer for the file when asked about a symbol inside it', () => {
    expect(ids(getImports(index, 'py:shop/pricing.py::round_up').internal)).toEqual([
      'py:shop/models.py',
    ]);
    expect(ids(getImporters(index, 'py:shop/pricing.py::round_up'))).toEqual([
      'py:scripts/report.py',
      'py:shop/__init__.py',
      'py:shop/cart.py',
    ]);
  });

  it('should report only imports that cross the boundary of a folder', () => {
    expect(ids(getImports(index, 'dir:shop').internal)).toEqual([]);
    expect(getImports(index, 'dir:shop').external.map((e) => e.module)).toEqual(['math']);
    expect(ids(getImporters(index, 'dir:shop'))).toEqual([
      'py:main.py',
      'py:main.py',
      'py:main.py',
      'py:scripts/report.py',
      'py:scripts/report.py',
    ]);
  });
});

describe('getChildren and getOutline', () => {
  it('should list one level in file order', () => {
    expect(getChildren(index, 'py:shop/cart.py::Cart').map((node) => node.label)).toEqual([
      '__init__',
      'add',
      'total',
      'summary',
      'run',
    ]);
    expect(getChildren(index, 'project:.').map((node) => node.id)).toEqual([
      'dir:scripts',
      'dir:shop',
      'py:broken.py',
      'py:main.py',
    ]);
    expect(getChildren(index, 'py:shop/models.py::Base.label')).toEqual([]);
  });

  it('should build the tree below a node, to a depth when given', () => {
    const labels = (entry: OutlineEntry): unknown => [entry.node.label, entry.children.map(labels)];

    expect(labels(getOutline(index, 'py:shop/pricing.py'))).toEqual([
      'pricing.py',
      [
        ['total_price', [['with_tax', []]]],
        ['round_up', []],
        ['apply_discount', []],
        ['sample', []],
      ],
    ]);
    expect(labels(getOutline(index, 'dir:shop/util', 1))).toEqual([
      'util',
      [
        ['__init__.py', []],
        ['text.py', []],
      ],
    ]);
  });
});

describe('findPath', () => {
  const path = (from: string, to: string): string[] | null =>
    findPath(index, from, to)?.map((step) => `${step.via ?? 'start'} ${step.node.id}`) ?? null;

  it('should follow a call chain from a file into the functions it reaches', () => {
    expect(path('py:main.py', 'py:shop/pricing.py::round_up')).toEqual([
      'start py:main.py',
      'calls py:main.py::main',
      'calls py:shop/pricing.py::total_price',
      'calls py:shop/pricing.py::total_price.with_tax',
      'calls py:shop/pricing.py::round_up',
    ]);
  });

  it('should step down from the start node into what it contains', () => {
    expect(path('py:shop/util/text.py', 'py:shop/cart.py::Cart.total')).toEqual([
      'start py:shop/util/text.py',
      'contains py:shop/util/text.py::Renderer',
      'contains py:shop/util/text.py::Renderer.render',
      'calls py:shop/cart.py::Cart.summary',
      'calls py:shop/cart.py::Cart.total',
    ]);
  });

  it('should end at the first node inside a container target', () => {
    expect(path('py:scripts/report.py', 'py:shop/models.py')).toEqual([
      'start py:scripts/report.py',
      'imports py:shop/pricing.py',
      'imports py:shop/models.py',
    ]);
  });

  it('should not treat importing a file as reaching everything in it', () => {
    // helpers.py is imported by report.py, but nothing calls into report.py.
    expect(path('py:scripts/helpers.py', 'py:scripts/report.py::build')).toBeNull();
    expect(path('py:shop/models.py::Base.label', 'py:main.py::main')).toBeNull();
  });

  it('should return a single step when the start is already the target', () => {
    expect(path('py:main.py::main', 'py:main.py')).toEqual(['start py:main.py::main']);
  });
});

describe('summarizeGraph', () => {
  it('should count nodes, edges and call sites', () => {
    expect(summarizeGraph(index.graph)).toEqual({
      files: 10,
      nodes: 42,
      edges: 40,
      edgesByKind: { calls: 24, imports: 13, inherits: 3 },
      heuristicEdges: 2,
      callSites: 45,
      resolvedCalls: 25,
      ambiguousCalls: 2,
      unmatchedCalls: 18,
      externalImports: 4,
      diagnostics: 1,
    });
  });
});
