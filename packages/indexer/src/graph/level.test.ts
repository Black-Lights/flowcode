import { beforeAll, describe, expect, it } from 'vitest';

import { LevelViewSchema, NodeDetailsSchema } from '@flowcode/types';
import type { LevelView } from '@flowcode/types';

import { NodeNotFoundError } from '../errors';
import { indexProject } from '../index-project';
import { SAMPLE_PROJECT } from '../test-utils/fixtures';
import { graphOf, py } from '../test-utils/graph-of';

import {
  getBreadcrumbs,
  getLevelBlockIds,
  getLevelGroups,
  getLevelView,
  getNodeDetails,
  getSubtreeCallStats,
} from './level';
import { createGraphIndex } from './query';
import type { GraphIndex } from './query';

/**
 * Two packages and a script:
 *   app/main.py   run() calls core.engine.start() and Engine().stop() (by name), prints
 *   core/engine.py  class Engine(Base) with stop(); start() calls _boot() twice
 *   core/base.py    class Base
 *   tool.py         calls run() at module level
 */
async function sample(): Promise<GraphIndex> {
  return createGraphIndex(
    await graphOf({
      'app/__init__.py': '',
      'app/main.py': py(
        'from core.engine import start',
        '',
        'def run(worker):',
        '    start()',
        '    worker.stop()',
        '    print("done")',
      ),
      'core/__init__.py': '',
      'core/base.py': py('class Base:', '    pass'),
      'core/engine.py': py(
        'from core.base import Base',
        '',
        'class Engine(Base):',
        '    def stop(self):',
        '        _boot()',
        '',
        'def _boot():',
        '    pass',
        '',
        'def start():',
        '    _boot()',
        '    _boot()',
      ),
      'tool.py': py('from app.main import run', '', 'run(None)'),
    }),
  );
}

function edgeLines(view: LevelView): string[] {
  return view.edges.map(
    (edge) =>
      `${edge.source} -> ${edge.target} x${String(edge.count)} ` +
      `${JSON.stringify(edge.kinds)} exact=${String(edge.exact)} heuristic=${String(edge.heuristic)}`,
  );
}

describe('getLevelView', () => {
  let index: GraphIndex;

  beforeAll(async () => {
    index = await sample();
  });

  it('should list the direct children of the project as blocks', () => {
    const view = getLevelView(index, 'project:.');

    expect(view.container.id).toBe('project:.');
    expect(view.blocks.map((block) => block.node.id)).toEqual([
      'dir:app',
      'dir:core',
      'py:tool.py',
    ]);
    expect(view.positions).toEqual({});
    expect(LevelViewSchema.safeParse(view).success).toBe(true);
  });

  it('should lift deep edges onto the blocks that hold their ends', () => {
    const view = getLevelView(index, 'project:.');

    // app -> core: the import of core.engine, the exact call start(), and the name-matched
    // call worker.stop(). tool.py -> app: the import and the module-level call run().
    expect(edgeLines(view)).toEqual([
      'dir:app -> dir:core x3 {"calls":2,"imports":1} exact=2 heuristic=1',
      'py:tool.py -> dir:app x2 {"calls":1,"imports":1} exact=2 heuristic=0',
    ]);
  });

  it('should leave out edges that stay inside one block', () => {
    const view = getLevelView(index, 'project:.');

    // core/engine.py imports core/base.py and Engine inherits Base: all inside dir:core.
    expect(view.edges.some((edge) => edge.source === edge.target)).toBe(false);
    expect(view.edges.some((edge) => edge.source === 'dir:core')).toBe(false);
  });

  it('should show the same edges one level down, between files', () => {
    const view = getLevelView(index, 'dir:core');

    expect(view.blocks.map((block) => block.node.label)).toEqual([
      '__init__.py',
      'base.py',
      'engine.py',
    ]);
    expect(edgeLines(view)).toEqual([
      'py:core/engine.py -> py:core/base.py x2 {"imports":1,"inherits":1} exact=2 heuristic=0',
    ]);
  });

  it('should count edges that leave the level on the block they touch', () => {
    const view = getLevelView(index, 'dir:core');
    const engine = view.blocks.find((block) => block.node.label === 'engine.py');
    const base = view.blocks.find((block) => block.node.label === 'base.py');

    // From app/main.py into engine.py: the import, start() and worker.stop().
    expect(engine?.external).toEqual({ in: 3, out: 0 });
    expect(base?.external).toEqual({ in: 0, out: 0 });
  });

  it('should count an edge to or from the container itself as leaving the level', () => {
    const view = getLevelView(index, 'py:tool.py');

    // tool.py has no definitions, so the level is empty.
    expect(view.blocks).toEqual([]);
    expect(view.edges).toEqual([]);

    const main = getLevelView(index, 'py:app/main.py');
    const run = main.blocks.find((block) => block.node.label === 'run');
    // In: the module-level call from tool.py. Out: start() and worker.stop().
    expect(run?.external).toEqual({ in: 1, out: 2 });
  });

  it('should draw calls between definitions of one file', () => {
    const view = getLevelView(index, 'py:core/engine.py');

    expect(view.blocks.map((block) => block.node.label)).toEqual(['Engine', '_boot', 'start']);
    expect(edgeLines(view)).toEqual([
      'py:core/engine.py::Engine -> py:core/engine.py::_boot x1 {"calls":1} exact=1 heuristic=0',
      'py:core/engine.py::start -> py:core/engine.py::_boot x1 {"calls":1} exact=1 heuristic=0',
    ]);
  });

  it('should mark an edge heuristic only when nothing behind it is exact', () => {
    const view = getLevelView(index, 'py:app/main.py');
    expect(view.edges).toEqual([]);

    // One level up, app/main.py -> core/engine.py mixes exact and heuristic edges.
    const stop = index.graph.edges.find((edge) => edge.target === 'py:core/engine.py::Engine.stop');
    expect(stop?.confidence).toBe('heuristic');
    const lifted = getLevelView(index, 'project:.').edges.find((edge) => edge.source === 'dir:app');
    expect(lifted?.exact).toBeGreaterThan(0);
    expect(lifted?.heuristic).toBe(1);
  });

  it('should roll call stats up from everything inside a block', () => {
    const view = getLevelView(index, 'project:.');
    const app = view.blocks.find((block) => block.node.id === 'dir:app');
    const core = view.blocks.find((block) => block.node.id === 'dir:core');

    // run(): start() and worker.stop() resolve, print() is unmatched.
    expect(app?.calls).toEqual({ total: 3, resolved: 2, ambiguous: 0, unmatched: 1 });
    // Engine.stop() calls _boot once, start() twice.
    expect(core?.calls).toEqual({ total: 3, resolved: 3, ambiguous: 0, unmatched: 0 });
    // The folder node itself carries no stats.
    expect(app?.node.callStats).toBeNull();
  });

  it('should give the path from the project down to the container', () => {
    const view = getLevelView(index, 'py:core/engine.py::Engine');

    expect(view.breadcrumbs).toEqual([
      { id: 'project:.', label: 'test', kind: 'project' },
      { id: 'dir:core', label: 'core', kind: 'folder' },
      { id: 'py:core/engine.py', label: 'engine.py', kind: 'file' },
      { id: 'py:core/engine.py::Engine', label: 'Engine', kind: 'class' },
    ]);
    expect(view.blocks.map((block) => block.node.label)).toEqual(['stop']);
  });

  it('should return an empty level for a function with nothing inside', () => {
    const view = getLevelView(index, 'py:core/engine.py::start');

    expect(view.blocks).toEqual([]);
    expect(view.edges).toEqual([]);
    expect(view.breadcrumbs.at(-1)?.id).toBe('py:core/engine.py::start');
  });

  it('should throw for an unknown node', () => {
    expect(() => getLevelView(index, 'py:nope.py')).toThrow(NodeNotFoundError);
    expect(() => getBreadcrumbs(index, 'py:nope.py')).toThrow(NodeNotFoundError);
  });
});

describe('getLevelView on the sample project', () => {
  let index: GraphIndex;

  beforeAll(async () => {
    index = createGraphIndex(await indexProject(SAMPLE_PROJECT));
  });

  it('should account for every graph edge at every level', () => {
    // At each level an edge is lifted, internal to one block, or touches the outside.
    for (const node of index.graph.nodes) {
      if (node.childCount === 0) continue;
      const view = getLevelView(index, node.id);
      expect(view.blocks).toHaveLength(node.childCount);

      const inside = new Set<string>();
      const blockOf = new Map<string, string>();
      for (const block of view.blocks) {
        const stack = [block.node.id];
        for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
          inside.add(id);
          blockOf.set(id, block.node.id);
          for (const child of index.children.get(id) ?? []) stack.push(child.id);
        }
      }
      let lifted = 0;
      let out = 0;
      let incoming = 0;
      for (const edge of index.graph.edges) {
        const source = blockOf.get(edge.source);
        const target = blockOf.get(edge.target);
        if (source !== undefined && target !== undefined) {
          if (source !== target) lifted += 1;
        } else if (source !== undefined) out += 1;
        else if (target !== undefined) incoming += 1;
      }
      expect(view.edges.reduce((sum, edge) => sum + edge.count, 0)).toBe(lifted);
      expect(view.blocks.reduce((sum, block) => sum + block.external.out, 0)).toBe(out);
      expect(view.blocks.reduce((sum, block) => sum + block.external.in, 0)).toBe(incoming);
      for (const edge of view.edges) {
        expect(edge.exact + edge.heuristic).toBe(edge.count);
        expect(Object.values(edge.kinds).reduce((sum, value) => sum + value, 0)).toBe(edge.count);
      }
    }
  });

  it('should roll the whole project up to the totals of the graph', () => {
    const stats = getSubtreeCallStats(index, 'project:.');
    const total = index.graph.nodes.reduce((sum, node) => sum + (node.callStats?.total ?? 0), 0);

    expect(stats?.total).toBe(total);
    expect(stats?.total).toBe(
      (stats?.resolved ?? 0) + (stats?.ambiguous ?? 0) + (stats?.unmatched ?? 0),
    );
  });
});

describe('getNodeDetails', () => {
  let index: GraphIndex;

  beforeAll(async () => {
    index = await sample();
  });

  it('should list the edges that cross a block boundary in both directions', () => {
    const details = getNodeDetails(index, 'py:core/engine.py');

    expect(NodeDetailsSchema.safeParse(details).success).toBe(true);
    expect(details.outgoing.items.map((link) => `${link.kind} ${link.node.id}`)).toEqual([
      'imports py:core/base.py',
      'inherits py:core/base.py::Base',
    ]);
    expect(details.incoming.items.map((link) => `${link.kind} ${link.node.id}`)).toEqual([
      'imports py:app/main.py',
      'calls py:app/main.py::run',
      'calls py:app/main.py::run',
    ]);
    expect(details.incoming.total).toBe(3);
  });

  it('should name the inner node an edge touches, and null for the node itself', () => {
    const details = getNodeDetails(index, 'py:core/engine.py');
    const inherits = details.outgoing.items.find((link) => link.kind === 'inherits');
    const imports = details.outgoing.items.find((link) => link.kind === 'imports');

    expect(inherits?.member).toBe('py:core/engine.py::Engine');
    expect(imports?.member).toBeNull();
  });

  it('should carry what the UI needs to open the other end', () => {
    const details = getNodeDetails(index, 'py:core/engine.py::start');
    const [caller] = details.incoming.items;

    expect(caller?.node).toEqual({
      id: 'py:app/main.py::run',
      label: 'run',
      kind: 'function',
      parentId: 'py:app/main.py',
      path: 'app/main.py',
    });
    expect(caller?.confidence).toBe('exact');
    expect(caller?.lines).toEqual([4]);
  });

  it('should leave out edges between two nodes inside the block', () => {
    const details = getNodeDetails(index, 'dir:core');

    expect(details.outgoing.total).toBe(0);
    expect(details.incoming.total).toBe(3);
    expect(details.calls).toEqual({ total: 3, resolved: 3, ambiguous: 0, unmatched: 0 });
  });

  it('should cut the lists to the limit and keep the totals', () => {
    const details = getNodeDetails(index, 'dir:core', { limit: 1 });

    expect(details.incoming.items).toHaveLength(1);
    expect(details.incoming.total).toBe(3);
  });

  it('should throw for an unknown node', () => {
    expect(() => getNodeDetails(index, 'dir:nope')).toThrow(NodeNotFoundError);
  });
});

/**
 * A class with 152 methods, enough to be a large level: 80 `load_*`, 70 `save_*` and two
 * with names of their own. `load_0` calls `save_0`, `save_1` and `helper`; a function
 * outside the class calls `load_0`.
 */
async function largeClass(): Promise<GraphIndex> {
  const methods: string[] = [];
  for (let i = 0; i < 80; i++) {
    methods.push(`    def load_${String(i)}(self):`);
    methods.push(i === 0 ? '        self.save_0(); self.save_1(); self.helper()' : '        pass');
  }
  for (let i = 0; i < 70; i++) methods.push(`    def save_${String(i)}(self):`, '        pass');
  methods.push('    def helper(self):', '        pass', '    def other(self):', '        pass');
  return createGraphIndex(
    await graphOf({
      'big.py': py('class Big:', ...methods, '', 'def use(big: Big):', '    Big().load_0()'),
    }),
  );
}

describe('virtual groups of a large level', () => {
  const BIG = 'py:big.py::Big';
  let big: GraphIndex;

  beforeAll(async () => {
    big = await largeClass();
  });

  it('should name the group of every block and list the groups', () => {
    const view = getLevelView(big, BIG);

    expect(LevelViewSchema.safeParse(view).success).toBe(true);
    expect(view.blocks).toHaveLength(152);
    expect(view.grouping).toEqual({
      method: 'prefix',
      groups: [
        { id: `${BIG}#prefix:load`, label: 'load_*', size: 80 },
        { id: `${BIG}#prefix:save`, label: 'save_*', size: 70 },
        { id: `${BIG}#rest`, label: 'others', size: 2 },
      ],
    });
    expect(view.blocks[0]?.group).toBe(`${BIG}#prefix:load`);
    expect(view.blocks.every((block) => block.group !== undefined)).toBe(true);
    // The graph is untouched: the block is still the method, with its own ID and parent.
    expect(view.blocks[0]?.node).toBe(big.nodes.get(`${BIG}.load_0`));
  });

  it('should draw the groups as blocks, with the edges lifted between them', () => {
    const view = getLevelView(big, BIG, { groups: true });

    expect(LevelViewSchema.safeParse(view).success).toBe(true);
    expect(view.container.id).toBe(BIG);
    expect(
      view.blocks.map((block) => [block.node.id, block.node.kind, block.node.childCount]),
    ).toEqual([
      [`${BIG}#prefix:load`, 'group', 80],
      [`${BIG}#prefix:save`, 'group', 70],
      [`${BIG}#rest`, 'group', 2],
    ]);
    expect(view.blocks[0]?.node.parentId).toBe(BIG);
    expect(view.blocks[0]?.members?.slice(0, 2)).toEqual(['load_0', 'load_1']);
    // The call from `use` to `load_0` enters the class from outside.
    expect(view.blocks[0]?.external).toEqual({ in: 1, out: 0 });
    expect(edgeLines(view)).toEqual([
      `${BIG}#prefix:load -> ${BIG}#prefix:save x2 {"calls":2} exact=2 heuristic=0`,
      `${BIG}#prefix:load -> ${BIG}#rest x1 {"calls":1} exact=1 heuristic=0`,
    ]);
  });

  it('should open the level of one group', () => {
    const view = getLevelView(big, `${BIG}#prefix:save`);

    expect(LevelViewSchema.safeParse(view).success).toBe(true);
    expect(view.container).toMatchObject({
      id: `${BIG}#prefix:save`,
      kind: 'group',
      parentId: BIG,
    });
    expect(view.breadcrumbs.map((crumb) => [crumb.label, crumb.kind]).slice(-2)).toEqual([
      ['Big', 'class'],
      ['save_*', 'group'],
    ]);
    expect(view.blocks).toHaveLength(70);
    expect(view.grouping).toBeNull();
    // `load_0` is in another group, so its calls arrive from outside this level.
    expect(view.blocks[0]?.external).toEqual({ in: 1, out: 0 });
    expect(view.edges).toEqual([]);
    expect(getLevelBlockIds(big, `${BIG}#prefix:save`)).toHaveLength(70);
    expect(getLevelBlockIds(big, BIG)).toHaveLength(152);
  });

  it('should describe a group as its blocks taken together', () => {
    const details = getNodeDetails(big, `${BIG}#prefix:load`);

    expect(NodeDetailsSchema.safeParse(details).success).toBe(true);
    expect(details.node.kind).toBe('group');
    expect(details.calls?.total).toBe(3);
    expect(details.outgoing.items.map((link) => [link.node.label, link.member])).toEqual([
      ['helper', `${BIG}.load_0`],
      ['save_0', `${BIG}.load_0`],
      ['save_1', `${BIG}.load_0`],
    ]);
    expect(details.incoming.items.map((link) => link.node.label)).toEqual(['use']);
  });

  it('should report what each method gave', () => {
    expect(getLevelGroups(big, BIG)?.considered).toEqual({
      prefix: { groups: 3, largest: 80 },
      // `load_0` and the three methods it calls, and a rest group of everything else.
      calls: { groups: 2, largest: 148 },
    });
    expect(getLevelGroups(big, 'py:big.py')).toBeNull();
  });

  it('should reject a group that does not exist', () => {
    expect(() => getLevelView(big, `${BIG}#prefix:nope`)).toThrow(NodeNotFoundError);
    expect(() => getLevelView(big, 'py:big.py#rest')).toThrow(NodeNotFoundError);
    expect(() => getNodeDetails(big, `${BIG}#calls:nope`)).toThrow(NodeNotFoundError);
    expect(() => getLevelBlockIds(big, 'py:missing.py#rest')).toThrow(NodeNotFoundError);
  });
});

describe('boundary pins', () => {
  /**
   *   pkg/rules.py   check() calls obs.note(); TABLE lists check
   *   pkg/obs.py     note()
   *   tests/test_rules.py   calls check() twice, reads TABLE
   *   tests/deep/test_more.py   calls check()
   *   main.py        calls check()
   */
  async function project(): Promise<GraphIndex> {
    return createGraphIndex(
      await graphOf({
        'pkg/__init__.py': '',
        'pkg/rules.py': py(
          'from pkg import obs',
          'def check():',
          '    obs.note()',
          'def helper():',
          '    check()',
          'TABLE = {"a": check}',
        ),
        'pkg/obs.py': py('def note(): pass'),
        'tests/test_rules.py': py(
          'from pkg.rules import TABLE, check',
          'def test_one():',
          '    check()',
          'def test_two():',
          '    check()',
          '    return TABLE',
        ),
        'tests/deep/test_more.py': py(
          'from pkg.rules import check',
          'def test_three():',
          '    check()',
        ),
        'main.py': py('from pkg.rules import check', 'check()'),
      }),
    );
  }
  const pinsOf = (view: LevelView): string[] =>
    view.boundary.pins.map((pin) => `${pin.side} ${pin.node.id} ${String(pin.count)}`);
  const edgesOf = (view: LevelView): string[] =>
    view.boundary.edges.map((edge) => `${edge.source} -> ${edge.target} ${String(edge.count)}`);

  it('should give a file a pin for each outside block at the nearest shared level', async () => {
    const view = getLevelView(await project(), 'py:pkg/rules.py');

    // Seen from inside rules.py: the test folder as one pin (both test files are in it),
    // main.py, and its sibling obs.py.
    // A pin counts graph edges: three tests call check(), one of them reads TABLE.
    expect(pinsOf(view)).toEqual(['in dir:tests 4', 'in py:main.py 1', 'out py:pkg/obs.py 1']);
    expect(edgesOf(view)).toEqual([
      'pin:in:dir:tests -> py:pkg/rules.py::TABLE 1',
      'pin:in:dir:tests -> py:pkg/rules.py::check 3',
      'pin:in:py:main.py -> py:pkg/rules.py::check 1',
      'py:pkg/rules.py::check -> pin:out:py:pkg/obs.py 1',
    ]);
    expect(LevelViewSchema.safeParse(view).success).toBe(true);
  });

  it('should count every edge of a side on the pins or as hidden', async () => {
    const index = await project();
    for (const id of ['py:pkg/rules.py', 'dir:pkg', 'dir:tests', 'project:.']) {
      const view = getLevelView(index, id);
      for (const side of ['in', 'out'] as const) {
        const onPins = view.boundary.pins
          .filter((pin) => pin.side === side)
          .reduce((sum, pin) => sum + pin.count, 0);
        const leaving = view.blocks.reduce((sum, block) => sum + block.external[side], 0);
        // Edges to what the level is inside of get no pin.
        expect(onPins + view.boundary.hidden[side].edges, `${id} ${side}`).toBeLessThanOrEqual(
          leaving,
        );
      }
    }
  });

  it('should put the users of a folder on the left and what it uses on the right', async () => {
    const index = await project();

    // One level up the two imports of the test files count too.
    expect(pinsOf(getLevelView(index, 'dir:pkg'))).toEqual(['in dir:tests 6', 'in py:main.py 2']);
    expect(pinsOf(getLevelView(index, 'dir:tests'))).toEqual(['out dir:pkg 6']);
    // Nothing leaves the project.
    expect(getLevelView(index, 'project:.').boundary.pins).toEqual([]);
  });

  it('should keep the outside blocks with the most edges and count the others', async () => {
    const files: Record<string, string> = {
      'core.py': py('def run(): pass'),
    };
    // File number n has n + 1 functions that call run(): n + 1 edges into core.py.
    for (let user = 0; user < 11; user++) {
      const callers = Array.from({ length: user + 1 }, (_, at) => [
        `def go${String(at)}():`,
        '    run()',
      ]).flat();
      files[`user${String(user).padStart(2, '0')}.py`] = py('from core import run', ...callers);
    }
    const view = getLevelView(createGraphIndex(await graphOf(files)), 'py:core.py');

    expect(view.boundary.pins).toHaveLength(8);
    expect(view.boundary.pins[0]?.node.id).toBe('py:user10.py');
    // The three files with the fewest edges: 1 + 2 + 3.
    expect(view.boundary.hidden.in).toEqual({ pins: 3, edges: 6 });
    expect(view.boundary.edges.every((edge) => edge.source.startsWith('pin:in:'))).toBe(true);
  });
});
