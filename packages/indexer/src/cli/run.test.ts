import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CodeGraphSchema } from '@flowcode/types';

import { SAMPLE_PROJECT } from '../test-utils/fixtures';

import { runCli } from './run';

interface Result {
  code: number;
  stdout: string;
  stderr: string;
}

async function run(args: string[], cwd = SAMPLE_PROJECT): Promise<Result> {
  let stdout = '';
  let stderr = '';
  const code = await runCli(args, {
    stdout: (text) => {
      stdout += text;
    },
    stderr: (text) => {
      stderr += text;
    },
    cwd,
  });
  return { code, stdout, stderr };
}

function parse(result: Result): unknown {
  return JSON.parse(result.stdout);
}

describe('flowcode index', () => {
  let scratch: string;

  beforeEach(() => {
    scratch = mkdtempSync(join(tmpdir(), 'flowcode-cli-'));
  });

  afterEach(() => {
    rmSync(scratch, { recursive: true, force: true });
  });

  it('should print a summary that accounts for dropped calls', async () => {
    const result = await run(['index', '.']);

    expect(result.code).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toContain(
      'Indexed sample-project: 10 files, 43 nodes, 41 edges (24 calls, 13 imports, 3 inherits, 1 references)',
    );
    expect(result.stdout).toContain(
      'Call sites: 45 total, 25 resolved, 2 ambiguous (dropped), 18 unmatched',
    );
    expect(result.stdout).toContain('broken.py:5 Syntax error: missing )');
    expect(result.stdout).toMatch(/Time: \d+ ms/);
  });

  it('should print the whole graph as JSON with --json', async () => {
    const result = await run(['index', SAMPLE_PROJECT, '--json'], scratch);
    const graph = CodeGraphSchema.parse(parse(result));

    expect(result.code).toBe(0);
    expect(graph.rootName).toBe('sample-project');
    expect(graph.nodes).toHaveLength(43);
  });

  it('should default to the current folder', async () => {
    const result = await run(['index', '--json']);

    expect(CodeGraphSchema.parse(parse(result)).rootName).toBe('sample-project');
  });

  it('should save the graph with --out and answer queries from it with --graph', async () => {
    const saved = await run(['index', SAMPLE_PROJECT, '--out', 'out/graph.json'], scratch);
    const file = join(scratch, 'out', 'graph.json');

    expect(saved.code).toBe(0);
    expect(saved.stdout).toContain(`Saved: ${file}`);
    expect(CodeGraphSchema.safeParse(JSON.parse(readFileSync(file, 'utf8'))).success).toBe(true);

    // The working folder holds no Python: the answer can only come from the saved graph.
    const query = await run(['query', 'callers', 'round_up', '--graph', file, '--json'], scratch);

    expect(parse(query)).toEqual({
      node: 'py:shop/pricing.py::round_up',
      callers: [
        {
          id: 'py:shop/pricing.py::apply_discount',
          kind: 'function',
          confidence: 'exact',
          lines: [20],
        },
        {
          id: 'py:shop/pricing.py::total_price.with_tax',
          kind: 'function',
          confidence: 'exact',
          lines: [10],
        },
      ],
    });
  });

  it('should fail when the folder does not exist', async () => {
    const result = await run(['index', 'no-such-folder'], scratch);

    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(/^Error: Not a folder: /);
  });

  it('should reject a file that is not a code graph', async () => {
    const result = await run(['query', 'stats', '--graph', join(SAMPLE_PROJECT, 'main.py')]);

    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(/^Error: Cannot read graph file /);
  });
});

describe('flowcode query', () => {
  it('should list callers as aligned text', async () => {
    const result = await run(['query', 'callers', 'py:shop/pricing.py::total_price']);

    expect(result.code).toBe(0);
    expect(result.stdout).toBe(
      [
        'Callers of py:shop/pricing.py::total_price (3)',
        '  py:main.py::main             exact      L9',
        '  py:scripts/report.py::build  exact      L17',
        '  py:shop/cart.py::Cart.total  exact      L18',
        '',
      ].join('\n'),
    );
  });

  it('should index the folder given by --root', async () => {
    const result = await run(
      ['query', 'callers', 'Cart.total', '--root', SAMPLE_PROJECT],
      tmpdir(),
    );

    expect(result.stdout).toBe(
      [
        'Callers of py:shop/cart.py::Cart.total (1)',
        '  py:shop/cart.py::Cart.summary  exact      L26',
        '',
      ].join('\n'),
    );
  });

  it('should list who uses a node as a value, and what a node uses', async () => {
    const users = await run(['query', 'users', 'pricing.py::TAX']);
    expect(users.code).toBe(0);
    expect(users.stdout).toBe(
      [
        'Users of py:shop/pricing.py::TAX as a value (1)',
        '  py:shop/pricing.py::total_price.with_tax  exact      L10',
        '',
      ].join('\n'),
    );

    const uses = await run(['query', 'uses', 'total_price.with_tax', '--json']);
    expect(parse(uses)).toMatchObject({
      node: 'py:shop/pricing.py::total_price.with_tax',
      uses: [{ id: 'py:shop/pricing.py::TAX', confidence: 'exact', lines: [10] }],
    });

    const none = await run(['query', 'users', 'Cart.total']);
    expect(none.stdout).toContain('as a value: none');
  });

  it('should mark heuristic callers and name the inner node on a deep query', async () => {
    const result = await run(['query', 'callers', 'shop/cart.py::Cart', '--deep']);

    expect(result.stdout).toBe(
      [
        'Callers of py:shop/cart.py::Cart (2)',
        '  py:main.py::main                       exact      L7',
        '  py:shop/util/text.py::Renderer.render  heuristic  L7  (py:shop/cart.py::Cart.summary)',
        '',
      ].join('\n'),
    );
  });

  it('should report callees with the call statistics in JSON', async () => {
    const result = await run(['query', 'callees', 'main.py::main', '--json']);

    expect(parse(result)).toEqual({
      node: 'py:main.py::main',
      callees: [
        { id: 'py:shop/cart.py::Cart', kind: 'class', confidence: 'exact', lines: [7] },
        {
          id: 'py:shop/pricing.py::total_price',
          kind: 'function',
          confidence: 'exact',
          lines: [9],
        },
        { id: 'py:shop/util/text.py::slugify', kind: 'function', confidence: 'exact', lines: [10] },
      ],
      callStats: { total: 5, resolved: 3, ambiguous: 1, unmatched: 1 },
    });
  });

  it('should list imports inside and outside the project', async () => {
    const result = await run(['query', 'imports', 'scripts/report.py']);

    expect(result.stdout).toBe(
      [
        'py:scripts/report.py imports (3)',
        '  py:scripts/helpers.py  exact      L5',
        '  py:shop/__init__.py    exact      L8',
        '  py:shop/pricing.py     exact      L6',
        '  outside the project: os (L1), numpy (L3), missing_pkg.sub (L7)',
        '',
      ].join('\n'),
    );
  });

  it('should list importers', async () => {
    const result = await run(['query', 'importers', 'shop/models.py', '--json']);

    expect(parse(result)).toEqual({
      node: 'py:shop/models.py',
      importers: [
        { id: 'py:shop/cart.py', kind: 'file', confidence: 'exact', lines: [2] },
        { id: 'py:shop/pricing.py', kind: 'file', confidence: 'exact', lines: [3] },
      ],
    });
  });

  it('should print an outline with signatures and line ranges', async () => {
    const result = await run(['query', 'outline', 'shop/models.py']);

    expect(result.stdout).toBe(
      [
        'py:shop/models.py  L1-18',
        '  class Base  L1-9',
        '    method __init__(self, name)  L2-3',
        '    method describe(self)  L5-6',
        '    method label(self)  L8-9',
        '  class Item(Base)  L12-18',
        '    method __init__(self, name, price)  L13-15',
        '    method label(self)  L17-18',
        '',
      ].join('\n'),
    );
  });

  it('should limit an outline with --depth', async () => {
    const result = await run(['query', 'outline', 'shop/models.py', '--depth', '1']);

    expect(result.stdout.trimEnd().split('\n')).toHaveLength(3);
  });

  it('should list the children of the project', async () => {
    const result = await run(['query', 'children', 'project:.']);

    expect(result.stdout).toBe(
      [
        'Children of project:. (4)',
        '  dir:scripts  [folder]',
        '  dir:shop  [folder]',
        '  py:broken.py  [file]  L1-6',
        '  py:main.py  [file]  L1-14',
        '',
      ].join('\n'),
    );
  });

  it('should describe one node', async () => {
    const result = await run(['query', 'node', 'Cart.summary']);

    expect(result.stdout).toBe(
      [
        'py:shop/cart.py::Cart.summary  [method]  L23-26',
        '  path: shop/cart.py',
        '  bytes: 533-717',
        '  signature: (self)',
        '  parent: py:shop/cart.py::Cart',
        '  children: 0',
        '  call sites: 7 total, 4 resolved, 0 ambiguous (dropped), 3 unmatched',
        '',
      ].join('\n'),
    );
  });

  it('should print a path and say when there is none', async () => {
    const found = await run(['query', 'path', 'main.py', 'round_up']);
    const none = await run(['query', 'path', 'Base.label', 'main.py::main']);

    expect(found.stdout).toBe(
      [
        'py:main.py',
        '  calls -> py:main.py::main',
        '  calls -> py:shop/pricing.py::total_price',
        '  calls -> py:shop/pricing.py::total_price.with_tax',
        '  calls -> py:shop/pricing.py::round_up',
        '',
      ].join('\n'),
    );
    expect(none.code).toBe(0);
    expect(none.stdout).toBe('No path from py:shop/models.py::Base.label to py:main.py::main\n');
  });

  it('should report a path in JSON', async () => {
    const result = await run(['query', 'path', 'apply_discount', 'round_up', '--json']);

    expect(parse(result)).toEqual({
      from: 'py:shop/pricing.py::apply_discount',
      to: 'py:shop/pricing.py::round_up',
      found: true,
      steps: [
        { id: 'py:shop/pricing.py::apply_discount', via: null },
        { id: 'py:shop/pricing.py::round_up', via: 'calls' },
      ],
    });
  });

  it('should search by name with --kind and --limit', async () => {
    const result = await run(['query', 'find', 'label', '--kind', 'method', '--limit', '2']);

    expect(result.stdout).toBe(
      [
        'Nodes matching "label" (2)',
        '  py:shop/models.py::Base.label  [method]  L8-9',
        '  py:shop/models.py::Item.label  [method]  L17-18',
        '',
      ].join('\n'),
    );
  });

  it('should report graph statistics', async () => {
    const result = await run(['query', 'stats', '--json']);

    expect(parse(result)).toMatchObject({ files: 10, callSites: 45, ambiguousCalls: 2 });
  });
});

describe('flowcode errors', () => {
  it('should list candidates for an ambiguous node and exit with 1', async () => {
    const result = await run(['query', 'callers', 'label']);

    expect(result.code).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe(
      [
        'Error: "label" matches 2 nodes; use a full node ID',
        '  py:shop/models.py::Base.label',
        '  py:shop/models.py::Item.label',
        '',
      ].join('\n'),
    );
  });

  it('should report an unknown node as JSON on stdout with --json', async () => {
    const result = await run(['query', 'callers', 'nope', '--json']);

    expect(result.code).toBe(1);
    expect(result.stderr).toBe('');
    expect(parse(result)).toEqual({
      error: {
        code: 'CODE_NODE_NOT_FOUND',
        message: 'No node matches "nope"',
        context: { ref: 'nope' },
      },
    });
  });

  it('should print one level as blocks and lifted edges', async () => {
    const result = await run(['query', 'level', 'shop']);

    expect(result.code).toBe(0);
    expect(result.stdout).toBe(
      [
        'Level dir:shop: 5 blocks, 8 edges',
        '  dir:shop/util  [folder]  2 inside  outside: 3 in, 0 out',
        '  py:shop/__init__.py  [file]  L1-4  outside: 2 in, 0 out',
        '  py:shop/cart.py  [file]  L1-30  1 inside  outside: 2 in, 0 out',
        '  py:shop/models.py  [file]  L1-18  2 inside',
        '  py:shop/pricing.py  [file]  L1-24  5 inside  outside: 3 in, 0 out',
        'Edges:',
        '  dir:shop/util -> py:shop/cart.py  1 calls  heuristic',
        '  py:shop/__init__.py -> py:shop/cart.py  1 imports  exact',
        '  py:shop/__init__.py -> py:shop/pricing.py  1 imports  exact',
        '  py:shop/cart.py -> dir:shop/util  2 calls, 1 imports  1 heuristic',
        '  py:shop/cart.py -> py:shop/__init__.py  1 imports  exact',
        '  py:shop/cart.py -> py:shop/models.py  3 calls, 1 imports, 1 inherits  exact',
        '  py:shop/cart.py -> py:shop/pricing.py  2 calls, 1 imports  exact',
        '  py:shop/pricing.py -> py:shop/models.py  1 calls, 1 imports  exact',
        'Used from outside the level by:',
        '  py:main.py  [file]  L1-14  6 edges',
        '  dir:scripts  [folder]  4 edges',
        '',
      ].join('\n'),
    );
  });

  it('should print a level as JSON with rolled-up calls and outside edge counts', async () => {
    const result = await run(['query', 'level', 'project:.', '--json']);
    const data = parse(result) as {
      container: string;
      breadcrumbs: string[];
      blocks: { id: string; calls: { ambiguous: number } | null; external: unknown }[];
      edges: { id: string; count: number }[];
    };

    expect(result.code).toBe(0);
    expect(data.container).toBe('project:.');
    expect(data.breadcrumbs).toEqual(['project:.']);
    expect(data.blocks.map((block) => block.id)).toEqual([
      'dir:scripts',
      'dir:shop',
      'py:broken.py',
      'py:main.py',
    ]);
    expect(data.blocks[0]?.calls?.ambiguous).toBe(1);
    expect(data.blocks[0]?.external).toEqual({ in: 0, out: 0 });
    expect(data.edges.map((edge) => edge.id)).toContain('dir:scripts=>dir:shop');
  });

  it.each([
    [[], 'No command given'],
    [['bogus'], 'Unknown command: bogus'],
    [['query'], 'query needs a kind'],
    [['query', 'bogus', 'x'], 'Unknown query: bogus'],
    [['query', 'callers'], 'query callers takes one node'],
    [['query', 'users'], 'query users takes one node'],
    [['query', 'level'], 'query level takes one node'],
    [['query', 'path', 'main.py'], 'query path takes two nodes'],
    [['query', 'find', 'x', '--kind', 'statement'], '--kind must be one of'],
    [['query', 'find', 'x', '--limit', '0'], '--limit must be a positive integer'],
    [['index', 'a', 'b'], 'index takes one folder'],
    [['index', '--nope'], "Unknown option '--nope'"],
  ])('should exit with 2 for a usage error: %j', async (args, message) => {
    const result = await run(args);

    expect(result.code).toBe(2);
    expect(result.stderr).toContain(message);
    expect(result.stderr).toContain('Run "flowcode --help" for usage.');
  });

  it('should print help and exit with 0', async () => {
    for (const args of [['--help'], ['-h'], ['help']]) {
      const result = await run(args);

      expect(result.code).toBe(0);
      expect(result.stdout).toContain('flowcode query <what> <node...>');
    }
  });
});
