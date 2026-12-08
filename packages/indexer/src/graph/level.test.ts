import { beforeAll, describe, expect, it } from 'vitest';

import { LevelViewSchema, NodeDetailsSchema } from '@flowcode/types';
import type { LevelView } from '@flowcode/types';

import { NodeNotFoundError } from '../errors';
import { indexProject } from '../index-project';
import { SAMPLE_PROJECT } from '../test-utils/fixtures';
import { graphOf, py } from '../test-utils/graph-of';

import { getBreadcrumbs, getLevelView, getNodeDetails, getSubtreeCallStats } from './level';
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
