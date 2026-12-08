import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTestCodeNode, createTestLevelBlock, createTestLevelView } from '@flowcode/types';
import type {
  CanvasCommand,
  GraphDiff,
  IndexStatus,
  LevelView,
  NodeDetails,
  NodeSource,
  WatchMessage,
} from '@flowcode/types';

import type { CodeApi } from '../lib/code-api';
import { CodeApiError } from '../lib/code-api';
import { gridLayout } from '../lib/level-layout';

import { createCodeCanvasStore, isDefaultViewMode } from './code-canvas-store';
import type { CodeCanvasStore } from './code-canvas-store';

// ============================================================
//  Fakes
// ============================================================

const MAIN = 'py:src/app.py::main';
const HELPER = 'py:src/app.py::helper';
const FILE = 'py:src/app.py';

const READY: IndexStatus = {
  status: 'ready',
  rootName: 'test-project',
  rootPath: '/work/test-project',
  rootId: 'project:.',
  indexedAt: '2026-12-08T10:00:00.000Z',
  durationMs: 12,
  summary: {
    files: 1,
    nodes: 5,
    edges: 1,
    edgesByKind: { calls: 1 },
    heuristicEdges: 0,
    callSites: 1,
    resolvedCalls: 1,
    ambiguousCalls: 0,
    unmatchedCalls: 0,
    externalImports: 0,
    diagnostics: 0,
  },
  error: null,
  unseenChanges: 0,
};

const INDEXING: IndexStatus = { ...READY, status: 'indexing', indexedAt: null, summary: null };

function levelFor(nodeId: string): LevelView {
  if (nodeId === FILE) return createTestLevelView();
  if (nodeId === 'project:.') {
    const project = createTestCodeNode({
      id: 'project:.',
      kind: 'project',
      parentId: null,
      label: 'test-project',
      language: null,
      path: '',
      range: null,
      hash: null,
      callStats: null,
      childCount: 1,
    });
    return createTestLevelView({
      container: project,
      breadcrumbs: [{ id: project.id, label: project.label, kind: project.kind }],
      blocks: [
        createTestLevelBlock({
          node: createTestCodeNode({
            id: FILE,
            kind: 'file',
            label: 'app.py',
            parentId: 'project:.',
          }),
        }),
      ],
      edges: [],
    });
  }
  throw new CodeApiError(`No node matches "${nodeId}"`, 'CODE_NODE_NOT_FOUND', 404);
}

function detailsFor(nodeId: string): NodeDetails {
  return {
    node: createTestCodeNode({ id: nodeId }),
    breadcrumbs: [{ id: 'project:.', label: 'test-project', kind: 'project' }],
    calls: null,
    outgoing: { total: 0, items: [] },
    incoming: { total: 0, items: [] },
  };
}

function sourceFor(nodeId: string): NodeSource {
  return {
    nodeId,
    path: 'src/app.py',
    language: 'python',
    range: { startLine: 1, endLine: 2, startByte: 0, endByte: 20 },
    text: 'def main():\n    helper()\n',
    stale: false,
    hash: 'abc123',
  };
}

function createFakeApi(): { [K in keyof CodeApi]: ReturnType<typeof vi.fn<CodeApi[K]>> } {
  return {
    getHealth: vi.fn<CodeApi['getHealth']>(() => Promise.resolve({ status: 'ok', mode: 'local' })),
    getIndex: vi.fn<CodeApi['getIndex']>(() => Promise.resolve(READY)),
    reindex: vi.fn<CodeApi['reindex']>(() => Promise.resolve(INDEXING)),
    getLevel: vi.fn<CodeApi['getLevel']>((nodeId) => {
      try {
        return Promise.resolve(levelFor(nodeId));
      } catch (error) {
        return Promise.reject(error as Error);
      }
    }),
    getNode: vi.fn<CodeApi['getNode']>((nodeId) => Promise.resolve(detailsFor(nodeId))),
    getSource: vi.fn<CodeApi['getSource']>((nodeId) => Promise.resolve(sourceFor(nodeId))),
    saveLayout: vi.fn<CodeApi['saveLayout']>((_levelId, positions) =>
      Promise.resolve({ saved: Object.keys(positions).length }),
    ),
    resetLayout: vi.fn<CodeApi['resetLayout']>(() => Promise.resolve({ saved: 0 })),
    markSeen: vi.fn<CodeApi['markSeen']>(() => Promise.resolve({ unseenChanges: 0 })),
    saveSource: vi.fn<CodeApi['saveSource']>(() =>
      Promise.resolve({ path: 'src/app.py', hash: 'saved1' }),
    ),
    search: vi.fn<CodeApi['search']>((text) =>
      Promise.resolve({ query: text, total: 0, items: [] }),
    ),
  };
}

const BIG = 'py:src/big.py::Big';
const BIG_GROUP = `${BIG}#prefix:load`;

/** A class of 151 methods, all in one group of the two the level is divided into. */
function bigLevel(groups: boolean): LevelView {
  const container = createTestCodeNode({ id: BIG, kind: 'class', label: 'Big', childCount: 151 });
  const grouping: LevelView['grouping'] = {
    method: 'prefix',
    groups: [
      { id: BIG_GROUP, label: 'load_*', size: 150 },
      { id: `${BIG}#rest`, label: 'others', size: 1 },
    ],
  };
  const blocks = groups
    ? grouping.groups.map((group) =>
        createTestLevelBlock({
          node: {
            ...createTestCodeNode({ id: group.id, label: group.label, parentId: BIG }),
            kind: 'group' as const,
            range: null,
          },
          members: ['load_0'],
        }),
      )
    : Array.from({ length: 151 }, (_, index) =>
        createTestLevelBlock({
          node: createTestCodeNode({ id: `${BIG}.load_${String(index)}`, kind: 'method' }),
          group: BIG_GROUP,
        }),
      );
  return createTestLevelView({ container, blocks, edges: [], grouping });
}

describe('code canvas store', () => {
  let api: ReturnType<typeof createFakeApi>;
  let store: CodeCanvasStore;
  const layout = vi.fn((view: LevelView) =>
    Promise.resolve({
      positions: { ...gridLayout(view.blocks.map((block) => block.node.id)), ...view.positions },
      mode: 'layered' as const,
      routes: Object.fromEntries(
        view.edges.map((edge) => [
          edge.id,
          [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
          ],
        ]),
      ),
    }),
  );

  const run = (command: CanvasCommand): Promise<void> => store.getState().dispatch(command);

  beforeEach(() => {
    api = createFakeApi();
    layout.mockClear();
    store = createCodeCanvasStore({ api, layout, sleep: () => Promise.resolve() });
  });

  // ── Views of a level ──

  describe('views of a level', () => {
    beforeEach(() => {
      api.getLevel.mockImplementation((nodeId, groups) =>
        nodeId === BIG
          ? Promise.resolve(bigLevel(groups === true))
          : Promise.resolve(levelFor(nodeId)),
      );
    });

    it('should open a small level as a drawing and a large one as a list', async () => {
      await run({ type: 'open-level', nodeId: FILE });
      expect(store.getState().viewMode).toBe('drawing');

      await run({ type: 'open-level', nodeId: BIG });
      expect(store.getState().viewMode).toBe('list');
      expect(store.getState().level?.blocks).toHaveLength(151);
    });

    it('should open a level in the view the command names', async () => {
      await run({ type: 'open-level', nodeId: BIG, view: 'drawing' });
      expect(store.getState().viewMode).toBe('drawing');

      await run({ type: 'open-level', nodeId: FILE, view: 'list' });
      expect(store.getState().viewMode).toBe('list');
    });

    it('should switch between the drawing and the list without reading the level again', async () => {
      await run({ type: 'open-level', nodeId: BIG });
      api.getLevel.mockClear();

      await run({ type: 'set-view', view: 'drawing' });

      expect(store.getState().viewMode).toBe('drawing');
      expect(api.getLevel).not.toHaveBeenCalled();
    });

    it('should read the level as groups for the groups view, and as blocks again after it', async () => {
      await run({ type: 'open-level', nodeId: BIG, select: `${BIG}.load_3` });

      await run({ type: 'set-view', view: 'groups' });
      expect(api.getLevel).toHaveBeenLastCalledWith(BIG, true);
      expect(store.getState().viewMode).toBe('groups');
      expect(store.getState().level?.blocks.map((block) => block.node.id)).toEqual([
        BIG_GROUP,
        `${BIG}#rest`,
      ]);
      // The selected method is not a block of the groups view.
      expect(store.getState().selectedId).toBeNull();

      await run({ type: 'select-node', nodeId: BIG_GROUP });
      await run({ type: 'set-view', view: 'list' });
      expect(api.getLevel).toHaveBeenLastCalledWith(BIG, false);
      expect(store.getState().viewMode).toBe('list');
      expect(store.getState().level?.blocks).toHaveLength(151);
    });

    it('should refuse the groups view for a level that has no groups', async () => {
      await run({ type: 'open-level', nodeId: FILE });

      await run({ type: 'set-view', view: 'groups' });

      expect(store.getState().viewMode).toBe('drawing');
      expect(store.getState().commandError).toContain('not divided into groups');
    });

    it('should show a level that has no groups as it opens when groups are asked for', async () => {
      await run({ type: 'open-level', nodeId: FILE, view: 'groups' });
      expect(store.getState().viewMode).toBe('drawing');
    });

    it('should reset the arrangement of the view that is shown', async () => {
      await run({ type: 'open-level', nodeId: BIG, view: 'groups' });
      await run({ type: 'reset-layout', levelId: BIG });
      expect(api.resetLayout).toHaveBeenLastCalledWith(BIG, true);

      await run({ type: 'set-view', view: 'drawing' });
      await run({ type: 'reset-layout', levelId: BIG });
      expect(api.resetLayout).toHaveBeenLastCalledWith(BIG, false);
    });

    it('should keep the view when the project is indexed again', async () => {
      await run({ type: 'open-level', nodeId: BIG, view: 'groups' });

      await run({ type: 'reindex' });

      expect(store.getState().viewMode).toBe('groups');
    });

    it('should say whether a view is the one a level opens in', async () => {
      await run({ type: 'open-level', nodeId: BIG });
      const level = store.getState().level;
      if (!level) throw new Error('the level did not load');

      expect(isDefaultViewMode(level, 'list')).toBe(true);
      expect(isDefaultViewMode(level, 'drawing')).toBe(false);
      expect(isDefaultViewMode(bigLevel(true), 'groups')).toBe(false);
      expect(isDefaultViewMode(levelFor(FILE), 'drawing')).toBe(true);
    });
  });

  // ── Changes on disk ──

  describe('changes on disk', () => {
    const changed = (overrides: Partial<GraphDiff> = {}): WatchMessage => ({
      type: 'graph-changed',
      paths: ['src/app.py'],
      diff: {
        added: [],
        removed: [],
        changed: [HELPER],
        moved: [],
        edges: { added: 0, removed: 0 },
        ...overrides,
      },
      status: { ...READY, unseenChanges: 1 },
      tookMs: 40,
    });
    /** The file level with `helper` marked as changed. */
    const markedLevel = (): LevelView => {
      const view = createTestLevelView();
      return {
        ...view,
        blocks: view.blocks.map((block) =>
          block.node.id === HELPER ? { ...block, changes: 1 } : block,
        ),
      };
    };

    it('should read the open level again and keep the selection, the view and the filter', async () => {
      await run({ type: 'open-level', nodeId: FILE, select: MAIN, view: 'list' });
      await run({ type: 'filter-level', text: 'ma' });
      api.getLevel.mockResolvedValueOnce(markedLevel());

      await store.getState().receive(changed());
      const state = store.getState();

      expect(state.index?.unseenChanges).toBe(1);
      expect(state.lastChange?.diff.changed).toEqual([HELPER]);
      expect(state.level?.blocks.map((block) => block.changes)).toEqual([undefined, 1]);
      expect(state.selectedId).toBe(MAIN);
      expect(state.viewMode).toBe('list');
      expect(state.filter).toBe('ma');
    });

    it('should only take the index state from a hello', async () => {
      await run({ type: 'open-level', nodeId: FILE });
      api.getLevel.mockClear();

      await store.getState().receive({ type: 'hello', status: { ...READY, unseenChanges: 4 } });

      expect(store.getState().index?.unseenChanges).toBe(4);
      expect(api.getLevel).not.toHaveBeenCalled();
    });

    it('should follow the open level and the selection to their new IDs after a rename', async () => {
      await run({ type: 'open-level', nodeId: FILE, select: MAIN });
      api.getLevel.mockClear();
      api.getLevel.mockRejectedValue(new CodeApiError('gone', 'CODE_NODE_NOT_FOUND', 404));

      await store.getState().receive(
        changed({
          changed: [],
          moved: [
            { from: FILE, to: 'py:src/main.py' },
            { from: MAIN, to: 'py:src/main.py::main' },
          ],
        }),
      );

      expect(api.getLevel).toHaveBeenNthCalledWith(1, 'py:src/main.py', false);
    });

    it('should go to the project when the open level is gone', async () => {
      await run({ type: 'open-level', nodeId: FILE });
      api.getLevel.mockRejectedValueOnce(new CodeApiError('gone', 'CODE_NODE_NOT_FOUND', 404));

      await store.getState().receive(changed({ changed: [], removed: [FILE, MAIN, HELPER] }));

      expect(store.getState().level?.container.id).toBe('project:.');
    });

    it('should count a change as looked at when its block is selected', async () => {
      api.getLevel.mockResolvedValue(markedLevel());
      api.getIndex.mockResolvedValue({ ...READY, unseenChanges: 1 });
      await store.getState().boot(FILE);
      expect(api.markSeen).not.toHaveBeenCalled();

      await run({ type: 'select-node', nodeId: HELPER });

      expect(api.markSeen).toHaveBeenCalledWith(HELPER);
      expect(store.getState().level?.blocks.map((block) => block.changes)).toEqual([
        undefined,
        undefined,
      ]);
      expect(store.getState().index?.unseenChanges).toBe(0);
    });

    it('should not count opening a file as looking at what changed inside it', async () => {
      api.getLevel.mockResolvedValue(markedLevel());
      api.getIndex.mockResolvedValue({ ...READY, unseenChanges: 1 });
      await store.getState().boot(FILE);
      await run({ type: 'select-node', nodeId: MAIN });

      expect(api.markSeen).not.toHaveBeenCalled();
    });

    it('should take every mark off on the mark-seen command', async () => {
      api.getLevel.mockResolvedValue(markedLevel());
      api.getIndex.mockResolvedValue({ ...READY, unseenChanges: 1 });
      await store.getState().boot(FILE);

      await run({ type: 'mark-seen', nodeId: null });

      expect(api.markSeen).toHaveBeenCalledWith(null);
      expect(store.getState().level?.blocks.some((block) => block.changes !== undefined)).toBe(
        false,
      );
    });

    it('should record the state of the connection', () => {
      store.getState().setWatch('offline');
      expect(store.getState().watch).toBe('offline');
    });
  });

  // ── Editing ──

  describe('editing the file in the code panel', () => {
    const EDITED = 'def main():\n    helper()\n    helper()\n';
    const conflictError = (): CodeApiError =>
      new CodeApiError('changed on disk', 'SOURCE_CONFLICT', 409, {
        path: 'src/app.py',
        text: 'def main():\n    pass\n',
        hash: 'disk2',
      });

    beforeEach(async () => {
      await run({ type: 'open-level', nodeId: FILE, select: MAIN });
    });

    it('should hold what is typed as a draft and drop it when the text is the file again', () => {
      store.getState().setDraft(EDITED);
      expect(store.getState().draft).toEqual({
        nodeId: MAIN,
        path: 'src/app.py',
        text: EDITED,
        baseHash: 'abc123',
      });

      store.getState().setDraft(sourceFor(MAIN).text);
      expect(store.getState().draft).toBeNull();
    });

    it('should save the draft against the hash the edit started from', async () => {
      store.getState().setDraft(EDITED);
      await run({ type: 'save-source', nodeId: MAIN, text: EDITED, baseHash: 'abc123' });
      const state = store.getState();

      expect(api.saveSource).toHaveBeenCalledWith(MAIN, EDITED, 'abc123');
      expect(state.draft).toBeNull();
      expect(state.saving).toBe(false);
      expect(state.focus?.source).toMatchObject({ text: EDITED, hash: 'saved1' });
    });

    it('should keep the edit and show the file on disk when the save meets a conflict', async () => {
      api.saveSource.mockRejectedValueOnce(conflictError());
      store.getState().setDraft(EDITED);

      await run({ type: 'save-source', nodeId: MAIN, text: EDITED, baseHash: 'abc123' });
      const state = store.getState();

      expect(state.draft?.text).toBe(EDITED);
      expect(state.conflict).toEqual({
        path: 'src/app.py',
        diskText: 'def main():\n    pass\n',
        diskHash: 'disk2',
      });
      expect(state.saveError).toBeNull();

      // Keeping the edit means saving over the file as it is now.
      await run({ type: 'save-source', nodeId: MAIN, text: EDITED, baseHash: 'disk2' });
      expect(api.saveSource).toHaveBeenLastCalledWith(MAIN, EDITED, 'disk2');
      expect(store.getState().conflict).toBeNull();
      expect(store.getState().draft).toBeNull();
    });

    it('should drop the edit and read the file again on discard', async () => {
      api.saveSource.mockRejectedValueOnce(conflictError());
      store.getState().setDraft(EDITED);
      await run({ type: 'save-source', nodeId: MAIN, text: EDITED, baseHash: 'abc123' });
      api.getSource.mockClear();

      await run({ type: 'discard-source' });

      expect(store.getState().draft).toBeNull();
      expect(store.getState().conflict).toBeNull();
      expect(api.getSource).toHaveBeenCalledWith(MAIN);
    });

    it('should report a save that failed for another reason and keep the edit', async () => {
      api.saveSource.mockRejectedValueOnce(new CodeApiError('disk full', 'INVALID_SOURCE', 400));
      store.getState().setDraft(EDITED);

      await run({ type: 'save-source', nodeId: MAIN, text: EDITED, baseHash: 'abc123' });

      expect(store.getState().saveError).toBe('disk full');
      expect(store.getState().draft?.text).toBe(EDITED);
      expect(store.getState().conflict).toBeNull();
    });

    it('should notice that the file changed on disk while it was being edited', async () => {
      store.getState().setDraft(EDITED);
      api.getSource.mockResolvedValue({ ...sourceFor(MAIN), text: 'changed\n', hash: 'disk9' });

      await store.getState().receive({
        type: 'graph-changed',
        paths: ['src/app.py'],
        diff: {
          added: [],
          removed: [],
          changed: [MAIN],
          moved: [],
          edges: { added: 0, removed: 0 },
        },
        status: READY,
        tookMs: 5,
      });

      expect(store.getState().draft?.text).toBe(EDITED);
      expect(store.getState().conflict).toEqual({
        path: 'src/app.py',
        diskText: 'changed\n',
        diskHash: 'disk9',
      });
    });

    it('should not take a draft for a file while another file has an unsaved edit', async () => {
      store.getState().setDraft(EDITED);
      api.getSource.mockResolvedValue({ ...sourceFor(HELPER), path: 'src/other.py' });
      await run({ type: 'select-node', nodeId: HELPER });

      store.getState().setDraft('something else');

      expect(store.getState().draft).toMatchObject({ path: 'src/app.py', text: EDITED });
    });
  });

  // ── Filter ──

  it('should keep the filter while the level stays and drop it when another opens', async () => {
    await run({ type: 'open-level', nodeId: FILE });
    await run({ type: 'filter-level', text: 'help' });
    expect(store.getState().filter).toBe('help');

    await run({ type: 'set-view', view: 'list' });
    await run({ type: 'reindex' });
    expect(store.getState().filter).toBe('help');

    await run({ type: 'open-level', nodeId: 'project:.' });
    expect(store.getState().filter).toBe('');
  });

  // ── Boot ──

  it('should wait for the index, then open the project level', async () => {
    api.getIndex.mockResolvedValueOnce(INDEXING).mockResolvedValueOnce(INDEXING);

    await store.getState().boot();
    const state = store.getState();

    expect(api.getIndex).toHaveBeenCalledTimes(3);
    expect(state.index?.status).toBe('ready');
    expect(state.levelId).toBe('project:.');
    expect(state.levelLoad).toBe('ready');
    expect(state.level?.blocks.map((block) => block.node.id)).toEqual([FILE]);
  });

  it('should open the level named in the link', async () => {
    await store.getState().boot(FILE);
    expect(store.getState().level?.container.id).toBe(FILE);
  });

  it('should open the level and select the block named in the link', async () => {
    await store.getState().boot(FILE, HELPER);

    expect(store.getState().level?.container.id).toBe(FILE);
    expect(store.getState().selectedId).toBe(HELPER);
  });

  it('should fall back to the project when the linked node no longer exists', async () => {
    await store.getState().boot('py:gone.py');

    expect(store.getState().levelId).toBe('project:.');
    expect(store.getState().levelLoad).toBe('ready');
  });

  it('should open nothing when the first index failed', async () => {
    api.getIndex.mockResolvedValue({ ...INDEXING, status: 'failed', error: 'Not a folder: /x' });

    await store.getState().boot();

    expect(store.getState().index?.error).toBe('Not a folder: /x');
    expect(store.getState().level).toBeNull();
    expect(api.getLevel).not.toHaveBeenCalled();
  });

  it('should report a server that cannot be reached', async () => {
    api.getIndex.mockRejectedValue(
      new CodeApiError('Cannot reach the FlowCode server', 'UNREACHABLE', 0),
    );

    await store.getState().boot();

    expect(store.getState().indexError).toBe('Cannot reach the FlowCode server');
    expect(store.getState().index).toBeNull();
  });

  // ── open-level ──

  it('should load a level, lay it out and describe its container', async () => {
    await run({ type: 'open-level', nodeId: FILE });
    const state = store.getState();

    expect(state.levelLoad).toBe('ready');
    expect(Object.keys(state.positions)).toEqual([MAIN, HELPER]);
    expect(state.layoutMode).toBe('layered');
    expect(Object.keys(state.routes)).toEqual([`${MAIN}=>${HELPER}`]);
    expect(state.selectedId).toBeNull();
    // With nothing selected the panel shows the level's own node.
    expect(state.focus?.nodeId).toBe(FILE);
    expect(state.focus?.load).toBe('ready');
    expect(state.focus?.source?.path).toBe('src/app.py');
  });

  it('should select the block named by the command once the level is shown', async () => {
    await run({ type: 'open-level', nodeId: FILE, select: HELPER });

    expect(store.getState().selectedId).toBe(HELPER);
    expect(store.getState().focus?.nodeId).toBe(HELPER);
  });

  it('should ignore a selection that is not a block of the level', async () => {
    await run({ type: 'open-level', nodeId: FILE, select: 'py:other.py::x' });
    expect(store.getState().selectedId).toBeNull();
  });

  it('should keep the old level on screen and report the error when a level fails', async () => {
    await run({ type: 'open-level', nodeId: FILE });
    await run({ type: 'open-level', nodeId: 'py:nope.py' });
    const state = store.getState();

    expect(state.levelLoad).toBe('error');
    expect(state.levelError).toBe('No node matches "py:nope.py"');
    expect(state.level?.container.id).toBe(FILE);
  });

  it('should show only the last level when two are opened in a row', async () => {
    let releaseFirst: (view: LevelView) => void = () => undefined;
    api.getLevel.mockImplementationOnce(
      () =>
        new Promise<LevelView>((resolve) => {
          releaseFirst = resolve;
        }),
    );

    const first = run({ type: 'open-level', nodeId: 'project:.' });
    const second = run({ type: 'open-level', nodeId: FILE });
    await second;
    releaseFirst(levelFor('project:.'));
    await first;

    expect(store.getState().level?.container.id).toBe(FILE);
    expect(store.getState().levelId).toBe(FILE);
  });

  it('should not ask for the source of a node with no text', async () => {
    await run({ type: 'open-level', nodeId: 'project:.' });

    expect(api.getSource).not.toHaveBeenCalled();
    expect(store.getState().focus?.source).toBeNull();
    expect(store.getState().focus?.details).not.toBeNull();
  });

  // ── select-node ──

  it('should describe the selected block, and the container again when cleared', async () => {
    await run({ type: 'open-level', nodeId: FILE });

    await run({ type: 'select-node', nodeId: MAIN });
    expect(store.getState().selectedId).toBe(MAIN);
    expect(store.getState().focus?.nodeId).toBe(MAIN);

    await run({ type: 'select-node', nodeId: null });
    expect(store.getState().selectedId).toBeNull();
    expect(store.getState().focus?.nodeId).toBe(FILE);
  });

  it('should refuse to select a node that is not on the level', async () => {
    await run({ type: 'open-level', nodeId: FILE });
    await run({ type: 'select-node', nodeId: 'py:other.py::x' });

    expect(store.getState().selectedId).toBeNull();
    expect(store.getState().commandError).toBe('py:other.py::x is not a block of this level');
  });

  it('should report a source that cannot be read without losing the level', async () => {
    await run({ type: 'open-level', nodeId: FILE });
    api.getSource.mockRejectedValueOnce(
      new CodeApiError(
        'Cannot read src/app.py; index the project again',
        'SOURCE_UNAVAILABLE',
        404,
      ),
    );

    await run({ type: 'select-node', nodeId: MAIN });

    expect(store.getState().focus?.load).toBe('error');
    expect(store.getState().focus?.error).toContain('Cannot read src/app.py');
    expect(store.getState().levelLoad).toBe('ready');
  });

  // ── set-positions and reset-layout ──

  it('should move blocks at once and save them to the server', async () => {
    await run({ type: 'open-level', nodeId: FILE });
    const moved = { [MAIN]: { x: 300, y: 40 }, [HELPER]: { x: 10, y: 400 } };

    await run({ type: 'set-positions', levelId: FILE, positions: moved });
    const state = store.getState();

    expect(api.saveLayout).toHaveBeenCalledWith(FILE, moved);
    expect(state.positions).toEqual(moved);
    expect(state.level?.positions).toEqual(moved);
    expect(state.layoutMode).toBe('saved');
    // The wires were routed for the old positions.
    expect(state.routes).toEqual({});
  });

  it('should report a save that failed', async () => {
    await run({ type: 'open-level', nodeId: FILE });
    api.saveLayout.mockRejectedValueOnce(new CodeApiError('disk full', 'INTERNAL_ERROR', 500));

    await run({ type: 'set-positions', levelId: FILE, positions: { [MAIN]: { x: 1, y: 2 } } });

    expect(store.getState().commandError).toBe('disk full');
  });

  it('should save positions of a level that is not on screen without touching the canvas', async () => {
    await run({ type: 'open-level', nodeId: FILE });
    const before = store.getState().positions;

    await run({
      type: 'set-positions',
      levelId: 'project:.',
      positions: { [FILE]: { x: 5, y: 5 } },
    });

    expect(api.saveLayout).toHaveBeenCalledWith('project:.', { [FILE]: { x: 5, y: 5 } });
    expect(store.getState().positions).toBe(before);
  });

  it('should forget saved positions and lay the level out again on reset', async () => {
    await run({ type: 'open-level', nodeId: FILE });
    await run({
      type: 'set-positions',
      levelId: FILE,
      positions: { [MAIN]: { x: 300, y: 40 }, [HELPER]: { x: 10, y: 400 } },
    });

    await run({ type: 'reset-layout', levelId: FILE });
    const state = store.getState();

    expect(api.resetLayout).toHaveBeenCalledWith(FILE, false);
    expect(state.level?.positions).toEqual({});
    expect(state.positions).toEqual(gridLayout([MAIN, HELPER]));
    expect(state.layoutMode).toBe('layered');
    expect(Object.keys(state.routes)).toHaveLength(1);
  });

  // ── reindex ──

  it('should index again, wait, and reload the open level with its selection', async () => {
    await run({ type: 'open-level', nodeId: FILE, select: MAIN });
    api.getIndex.mockResolvedValueOnce(INDEXING).mockResolvedValueOnce(READY);
    api.getLevel.mockClear();

    await run({ type: 'reindex' });

    expect(api.reindex).toHaveBeenCalledTimes(1);
    expect(api.getLevel).toHaveBeenCalledWith(FILE, false);
    expect(store.getState().index?.status).toBe('ready');
    expect(store.getState().selectedId).toBe(MAIN);
  });

  it('should go back to the project when the open level is gone after indexing', async () => {
    await run({ type: 'open-level', nodeId: FILE });
    api.getLevel.mockImplementation((nodeId) =>
      nodeId === 'project:.'
        ? Promise.resolve(levelFor('project:.'))
        : Promise.reject(
            new CodeApiError(`No node matches "${nodeId}"`, 'CODE_NODE_NOT_FOUND', 404),
          ),
    );

    await run({ type: 'reindex' });

    expect(store.getState().levelId).toBe('project:.');
    expect(store.getState().levelLoad).toBe('ready');
  });

  // ── Validation ──

  it('should refuse a command that is not a canvas command', async () => {
    await store
      .getState()
      .dispatch({ type: 'delete-node', nodeId: MAIN } as unknown as CanvasCommand);

    expect(store.getState().commandError).toContain('Invalid command');
    expect(api.getLevel).not.toHaveBeenCalled();
  });
});
