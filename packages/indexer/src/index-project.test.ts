import { beforeAll, describe, expect, it } from 'vitest';

import { CodeGraphSchema, PROJECT_NODE_ID } from '@flowcode/types';
import type { CodeGraph } from '@flowcode/types';

import { IndexerError } from './errors';
import { indexProject } from './index-project';
import { SAMPLE_PROJECT } from './test-utils/fixtures';
import { edgeOf, edgesOf, nodeOf } from './test-utils/graph-of';

let graph: CodeGraph;

beforeAll(async () => {
  graph = await indexProject(SAMPLE_PROJECT);
});

describe('indexProject on the sample project', () => {
  it('should produce a graph that matches the schema', () => {
    expect(CodeGraphSchema.safeParse(graph).success).toBe(true);
    expect(graph.rootId).toBe(PROJECT_NODE_ID);
    expect(graph.rootName).toBe('sample-project');
  });

  it('should be byte-identical on a second run and hold no absolute paths', async () => {
    const again = await indexProject(SAMPLE_PROJECT);

    expect(JSON.stringify(again)).toBe(JSON.stringify(graph));
    expect(JSON.stringify(graph)).not.toContain(SAMPLE_PROJECT);
  });

  it('should sort nodes and edges by ID', () => {
    const nodeIds = graph.nodes.map((node) => node.id);
    const edgeIds = graph.edges.map((edge) => edge.id);

    expect(nodeIds).toEqual([...nodeIds].sort());
    expect(edgeIds).toEqual([...edgeIds].sort());
    expect(new Set(nodeIds).size).toBe(nodeIds.length);
  });

  it('should build the project, folder and file hierarchy', () => {
    expect(nodeOf(graph, PROJECT_NODE_ID)).toMatchObject({
      kind: 'project',
      parentId: null,
      label: 'sample-project',
      language: null,
      path: '',
      range: null,
      childCount: 4,
    });
    expect(nodeOf(graph, 'dir:shop/util')).toMatchObject({
      kind: 'folder',
      parentId: 'dir:shop',
      label: 'util',
      path: 'shop/util',
      childCount: 2,
    });
    expect(nodeOf(graph, 'py:shop/cart.py')).toMatchObject({
      kind: 'file',
      parentId: 'dir:shop',
      label: 'cart.py',
      language: 'python',
      childCount: 1,
    });
    expect(nodeOf(graph, 'py:main.py').parentId).toBe(PROJECT_NODE_ID);
  });

  it('should give every node a parent that exists and a correct child count', () => {
    const ids = new Set(graph.nodes.map((node) => node.id));
    for (const node of graph.nodes) {
      if (node.parentId !== null) expect(ids.has(node.parentId)).toBe(true);
      const children = graph.nodes.filter((child) => child.parentId === node.id);
      expect(children).toHaveLength(node.childCount);
    }
  });

  it('should describe a method with its range, signature and parent', () => {
    expect(nodeOf(graph, 'py:shop/cart.py::Cart.total')).toMatchObject({
      kind: 'method',
      parentId: 'py:shop/cart.py::Cart',
      label: 'total',
      language: 'python',
      path: 'shop/cart.py',
      range: { startLine: 17, endLine: 21 },
      signature: '(self, percent=0)',
      childCount: 0,
    });
    expect(nodeOf(graph, 'py:shop/cart.py::Cart').signature).toBe('(Base)');
    expect(nodeOf(graph, 'py:shop/pricing.py::total_price.with_tax').parentId).toBe(
      'py:shop/pricing.py::total_price',
    );
  });

  it('should point every edge at nodes that exist', () => {
    const ids = new Set(graph.nodes.map((node) => node.id));
    for (const edge of graph.edges) {
      expect(ids.has(edge.source)).toBe(true);
      expect(ids.has(edge.target)).toBe(true);
    }
  });

  it('should resolve imports, including a re-export and a sibling script', () => {
    expect(edgesOf(graph, 'imports')).toEqual([
      'py:main.py -> py:shop/__init__.py',
      'py:main.py -> py:shop/util/__init__.py',
      'py:main.py -> py:shop/util/text.py',
      'py:scripts/report.py -> py:scripts/helpers.py',
      'py:scripts/report.py -> py:shop/__init__.py',
      'py:scripts/report.py -> py:shop/pricing.py',
      'py:shop/__init__.py -> py:shop/cart.py',
      'py:shop/__init__.py -> py:shop/pricing.py',
      'py:shop/cart.py -> py:shop/__init__.py',
      'py:shop/cart.py -> py:shop/models.py',
      'py:shop/cart.py -> py:shop/pricing.py',
      'py:shop/cart.py -> py:shop/util/text.py',
      'py:shop/pricing.py -> py:shop/models.py',
    ]);
    expect(graph.externalImports).toEqual([
      { source: 'py:scripts/report.py', module: 'os', line: 1 },
      { source: 'py:scripts/report.py', module: 'numpy', line: 3 },
      { source: 'py:scripts/report.py', module: 'missing_pkg.sub', line: 7 },
      { source: 'py:shop/pricing.py', module: 'math', line: 1 },
    ]);
  });

  it('should resolve inheritance, including through a re-exported class', () => {
    expect(edgesOf(graph, 'inherits')).toEqual([
      'py:scripts/report.py::Report -> py:shop/cart.py::Cart',
      'py:shop/cart.py::Cart -> py:shop/models.py::Base',
      'py:shop/models.py::Item -> py:shop/models.py::Base',
    ]);
  });

  it('should resolve calls across files with the right confidence and lines', () => {
    expect(edgesOf(graph, 'calls')).toEqual([
      'py:main.py -> py:main.py::main',
      'py:main.py::main -> py:shop/cart.py::Cart',
      'py:main.py::main -> py:shop/pricing.py::total_price',
      'py:main.py::main -> py:shop/util/text.py::slugify',
      'py:scripts/report.py -> py:scripts/report.py::Report',
      'py:scripts/report.py -> py:scripts/report.py::build',
      'py:scripts/report.py::build -> py:scripts/helpers.py::format_line',
      'py:scripts/report.py::build -> py:shop/pricing.py::total_price',
      'py:shop/cart.py::Cart.__init__ -> py:shop/models.py::Base.__init__',
      'py:shop/cart.py::Cart.add -> py:shop/models.py::Item',
      'py:shop/cart.py::Cart.run -> py:shop/util/text.py::Renderer.render',
      'py:shop/cart.py::Cart.summary -> py:shop/cart.py::Cart.total',
      'py:shop/cart.py::Cart.summary -> py:shop/models.py::Base.describe',
      'py:shop/cart.py::Cart.summary -> py:shop/util/text.py::slugify',
      'py:shop/cart.py::Cart.total -> py:shop/pricing.py::apply_discount',
      'py:shop/cart.py::Cart.total -> py:shop/pricing.py::total_price',
      'py:shop/models.py::Base.describe -> py:shop/models.py::Base.label',
      'py:shop/models.py::Item.__init__ -> py:shop/models.py::Base.__init__',
      'py:shop/pricing.py::apply_discount -> py:shop/pricing.py::round_up',
      'py:shop/pricing.py::sample -> py:shop/models.py::Item',
      'py:shop/pricing.py::total_price -> py:shop/pricing.py::total_price.with_tax',
      'py:shop/pricing.py::total_price.with_tax -> py:shop/pricing.py::round_up',
      'py:shop/util/text.py::Renderer.render -> py:shop/cart.py::Cart.summary',
      'py:shop/util/text.py::Renderer.render -> py:shop/util/text.py::slugify',
    ]);

    const heuristic = graph.edges.filter((edge) => edge.confidence === 'heuristic');
    expect(heuristic.map((edge) => edge.id)).toEqual([
      'calls:py:shop/cart.py::Cart.run->py:shop/util/text.py::Renderer.render',
      'calls:py:shop/util/text.py::Renderer.render->py:shop/cart.py::Cart.summary',
    ]);
    expect(
      edgeOf(graph, 'calls', 'py:shop/cart.py::Cart.summary', 'py:shop/models.py::Base.describe')
        ?.lines,
    ).toEqual([24, 25]);
  });

  it('should record dropped calls on the node instead of losing them', () => {
    // cart.add() on a local: `add` is also a set method, so the match is not trusted.
    expect(nodeOf(graph, 'py:main.py::main').callStats).toEqual({
      total: 5,
      resolved: 3,
      ambiguous: 1,
      unmatched: 1,
    });
    // thing.label(): Base and Item both define label.
    expect(nodeOf(graph, 'py:scripts/report.py::Report.label_all').callStats).toEqual({
      total: 1,
      resolved: 0,
      ambiguous: 1,
      unmatched: 0,
    });
    expect(nodeOf(graph, 'py:scripts/report.py::build').callStats).toEqual({
      total: 8,
      resolved: 2,
      ambiguous: 0,
      unmatched: 6,
    });
    expect(nodeOf(graph, PROJECT_NODE_ID).callStats).toBeNull();
    expect(nodeOf(graph, 'dir:shop').callStats).toBeNull();
  });

  it('should report a syntax error and still index the file', () => {
    expect(graph.diagnostics).toEqual([
      { path: 'broken.py', line: 5, message: 'Syntax error: missing )' },
    ]);
    expect(nodeOf(graph, 'py:broken.py::ok').kind).toBe('function');
  });
});

describe('indexProject options and errors', () => {
  it('should skip files over the size limit and say so', async () => {
    const small = await indexProject(SAMPLE_PROJECT, { maxFileBytes: 200 });

    expect(small.nodes.some((node) => node.id === 'py:shop/cart.py')).toBe(false);
    expect(small.nodes.some((node) => node.id === 'py:scripts/helpers.py')).toBe(true);
    expect(small.diagnostics.find((d) => d.path === 'shop/cart.py')?.message).toMatch(
      /^Skipped: \d+ bytes is over the 200 byte limit$/,
    );
  });

  it('should throw when the folder does not exist', async () => {
    await expect(indexProject(`${SAMPLE_PROJECT}-missing`)).rejects.toBeInstanceOf(IndexerError);
  });
});
