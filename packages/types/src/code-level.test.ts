import { describe, expect, it } from 'vitest';

import { CANVAS_COMMAND, CanvasCommandSchema, isCanvasCommand } from './code-commands';
import type { CanvasCommand } from './code-commands';
import { CodeNodeSchema } from './code-graph';
import {
  APP_MODE,
  AppModeSchema,
  CodeGraphSummarySchema,
  GROUPING_METHOD,
  GROUP_KIND,
  LARGE_LEVEL_BLOCKS,
  LEVEL_VIEW_MODE,
  LevelGroupingSchema,
  LevelNodeKindSchema,
  LevelNodeSchema,
  LevelViewModeSchema,
  REST_GROUP_KEY,
  SearchResultSchema,
  createGroupId,
  defaultLevelViewMode,
  parseGroupId,
  HealthStatusSchema,
  INDEX_STATE,
  IndexStateSchema,
  IndexStatusSchema,
  LAYOUT_SIDECAR_PATH,
  LAYOUT_SIDECAR_VERSION,
  LayoutSidecarSchema,
  LevelBlockSchema,
  LevelViewSchema,
  LiftedEdgeSchema,
  NodeDetailsSchema,
  NodeSourceSchema,
  SaveLayoutRequestSchema,
  createLiftedEdgeId,
  isHeuristicLiftedEdge,
  isLayoutSidecar,
  isLevelView,
} from './code-level';
import type { IndexStatus, NodeDetails, NodeSource } from './code-level';
import {
  createTestCodeNode,
  createTestLevelBlock,
  createTestLevelView,
  createTestLiftedEdge,
} from './test-utils/factories';

// ============================================================
//  Const objects
// ============================================================

describe('code level const objects', () => {
  it('should mirror every const value in its schema', () => {
    for (const mode of Object.values(APP_MODE)) {
      expect(AppModeSchema.safeParse(mode).success).toBe(true);
    }
    for (const state of Object.values(INDEX_STATE)) {
      expect(IndexStateSchema.safeParse(state).success).toBe(true);
    }
    expect(AppModeSchema.safeParse('desktop').success).toBe(false);
  });

  it('should keep the sidecar inside the .flowcode folder', () => {
    expect(LAYOUT_SIDECAR_PATH).toBe('.flowcode/layout.json');
  });
});

// ============================================================
//  Level view
// ============================================================

describe('LevelViewSchema', () => {
  it('should accept the factory level view', () => {
    const view = createTestLevelView();
    expect(LevelViewSchema.safeParse(view).success).toBe(true);
    expect(isLevelView(view)).toBe(true);
  });

  it('should accept saved positions keyed by node ID', () => {
    const view = createTestLevelView({ positions: { 'py:src/app.py::main': { x: 10, y: -4.5 } } });
    expect(LevelViewSchema.safeParse(view).success).toBe(true);
  });

  it('should reject a position that is not a finite number', () => {
    const view = createTestLevelView({
      positions: { 'py:src/app.py::main': { x: Number.NaN, y: 0 } },
    });
    expect(isLevelView(view)).toBe(false);
  });

  it('should reject a level with no breadcrumbs', () => {
    expect(isLevelView(createTestLevelView({ breadcrumbs: [] }))).toBe(false);
  });

  it('should accept a block of a folder, which has no call stats', () => {
    const folder = createTestCodeNode({
      id: 'dir:src',
      kind: 'folder',
      label: 'src',
      language: null,
      path: 'src',
      range: null,
      hash: null,
      callStats: null,
    });
    const block = createTestLevelBlock({ node: folder, calls: null });
    expect(LevelBlockSchema.safeParse(block).success).toBe(true);
  });

  it('should reject a negative count of outside edges', () => {
    const block = createTestLevelBlock({ external: { in: -1, out: 0 } });
    expect(LevelBlockSchema.safeParse(block).success).toBe(false);
  });
});

describe('LiftedEdgeSchema', () => {
  it('should accept an edge that mixes kinds and confidences', () => {
    const edge = createTestLiftedEdge({
      count: 5,
      kinds: { calls: 3, imports: 1, inherits: 1 },
      exact: 4,
      heuristic: 1,
    });
    expect(LiftedEdgeSchema.safeParse(edge).success).toBe(true);
  });

  it('should reject an edge that stands for nothing', () => {
    expect(LiftedEdgeSchema.safeParse(createTestLiftedEdge({ count: 0 })).success).toBe(false);
  });

  it('should reject an unknown edge kind', () => {
    const edge = { ...createTestLiftedEdge(), kinds: { teleports: 1 } };
    expect(LiftedEdgeSchema.safeParse(edge).success).toBe(false);
  });

  it('should build the ID from the two blocks', () => {
    expect(createLiftedEdgeId('py:a.py', 'py:b.py')).toBe('py:a.py=>py:b.py');
    expect(createTestLiftedEdge().id).toBe(
      createLiftedEdgeId('py:src/app.py::main', 'py:src/app.py::helper'),
    );
  });

  it('should call an edge heuristic only when no underlying edge is exact', () => {
    expect(isHeuristicLiftedEdge({ exact: 0 })).toBe(true);
    expect(isHeuristicLiftedEdge({ exact: 1 })).toBe(false);
  });
});

// ============================================================
//  Node details and source
// ============================================================

describe('NodeDetailsSchema', () => {
  it('should accept details with capped link lists', () => {
    const details: NodeDetails = {
      node: createTestCodeNode(),
      breadcrumbs: [{ id: 'project:.', label: 'p', kind: 'project' }],
      calls: { total: 2, resolved: 1, ambiguous: 1, unmatched: 0 },
      outgoing: {
        total: 40,
        items: [
          {
            node: {
              id: 'py:src/app.py::helper',
              label: 'helper',
              kind: 'function',
              parentId: 'py:src/app.py',
              path: 'src/app.py',
            },
            kind: 'calls',
            confidence: 'heuristic',
            lines: [3],
            member: null,
          },
        ],
      },
      incoming: { total: 0, items: [] },
    };
    expect(NodeDetailsSchema.safeParse(details).success).toBe(true);
  });
});

describe('NodeSourceSchema', () => {
  it('should accept the text of a file with the node range', () => {
    const source: NodeSource = {
      nodeId: 'py:src/app.py::main',
      path: 'src/app.py',
      language: 'python',
      range: { startLine: 1, endLine: 2, startByte: 0, endByte: 20 },
      text: 'def main():\n    pass\n',
      stale: false,
      hash: 'abc123',
    };
    expect(NodeSourceSchema.safeParse(source).success).toBe(true);
  });

  it('should reject a source with no language', () => {
    const source = {
      nodeId: 'dir:src',
      path: 'src',
      language: null,
      range: { startLine: 1, endLine: 1, startByte: 0, endByte: 0 },
      text: '',
      stale: false,
      hash: 'abc123',
    };
    expect(NodeSourceSchema.safeParse(source).success).toBe(false);
  });
});

// ============================================================
//  Index status, health, layout sidecar
// ============================================================

describe('IndexStatusSchema', () => {
  const indexing: IndexStatus = {
    status: 'indexing',
    rootName: 'shop',
    rootPath: '/work/shop',
    rootId: 'project:.',
    indexedAt: null,
    durationMs: null,
    summary: null,
    error: null,
    unseenChanges: 0,
  };

  it('should accept a status before the first index finishes', () => {
    expect(IndexStatusSchema.safeParse(indexing).success).toBe(true);
  });

  it('should accept a ready status with a summary', () => {
    const summary = {
      files: 2,
      nodes: 9,
      edges: 4,
      edgesByKind: { calls: 3, imports: 1 },
      heuristicEdges: 1,
      callSites: 10,
      resolvedCalls: 3,
      ambiguousCalls: 2,
      unmatchedCalls: 5,
      externalImports: 1,
      diagnostics: 0,
    };
    expect(CodeGraphSummarySchema.safeParse(summary).success).toBe(true);
    const ready: IndexStatus = {
      ...indexing,
      status: 'ready',
      indexedAt: '2026-12-08T10:00:00.000Z',
      durationMs: 120,
      summary,
    };
    expect(IndexStatusSchema.safeParse(ready).success).toBe(true);
  });

  it('should reject an unknown status', () => {
    expect(IndexStatusSchema.safeParse({ ...indexing, status: 'paused' }).success).toBe(false);
  });
});

describe('HealthStatusSchema', () => {
  it('should carry the server mode', () => {
    expect(HealthStatusSchema.safeParse({ status: 'ok', mode: 'local' }).success).toBe(true);
    expect(HealthStatusSchema.safeParse({ status: 'ok' }).success).toBe(false);
  });
});

describe('LayoutSidecarSchema', () => {
  it('should accept a versioned map of positions', () => {
    const sidecar = { version: LAYOUT_SIDECAR_VERSION, positions: { 'dir:src': { x: 0, y: 0 } } };
    expect(LayoutSidecarSchema.safeParse(sidecar).success).toBe(true);
    expect(isLayoutSidecar(sidecar)).toBe(true);
  });

  it('should reject another version', () => {
    expect(isLayoutSidecar({ version: '2.0', positions: {} })).toBe(false);
  });

  it('should reject a save request with a malformed position', () => {
    expect(SaveLayoutRequestSchema.safeParse({ positions: { a: { x: 1 } } }).success).toBe(false);
    expect(SaveLayoutRequestSchema.safeParse({ positions: { a: { x: 1, y: 2 } } }).success).toBe(
      true,
    );
  });
});

// ============================================================
//  Canvas commands
// ============================================================

describe('CanvasCommandSchema', () => {
  const commands: CanvasCommand[] = [
    { type: 'open-level', nodeId: 'project:.' },
    { type: 'open-level', nodeId: 'py:src/app.py', select: 'py:src/app.py::main' },
    { type: 'select-node', nodeId: 'py:src/app.py::main' },
    { type: 'select-node', nodeId: null },
    { type: 'set-positions', levelId: 'dir:src', positions: { 'py:src/app.py': { x: 1, y: 2 } } },
    { type: 'reset-layout', levelId: 'dir:src' },
    { type: 'reindex' },
    { type: 'open-level', nodeId: 'py:src/app.py::App', view: 'groups' },
    { type: 'set-view', view: 'list' },
    { type: 'filter-level', text: 'on key' },
    { type: 'filter-level', text: '' },
    { type: 'mark-seen', nodeId: 'py:src/app.py::main' },
    { type: 'mark-seen', nodeId: null },
    { type: 'save-source', nodeId: 'py:src/app.py', text: '', baseHash: 'abc123' },
    { type: 'discard-source' },
  ];

  it('should accept every command', () => {
    for (const command of commands) {
      expect(CanvasCommandSchema.safeParse(command).success).toBe(true);
      expect(isCanvasCommand(command)).toBe(true);
    }
  });

  it('should have one schema per command type', () => {
    const covered = new Set(commands.map((command) => command.type));
    expect([...covered].sort()).toEqual(Object.values(CANVAS_COMMAND).sort());
  });

  it('should reject an unknown command and a command with missing fields', () => {
    expect(isCanvasCommand({ type: 'delete-node', nodeId: 'x' })).toBe(false);
    expect(isCanvasCommand({ type: 'open-level' })).toBe(false);
    expect(isCanvasCommand({ type: 'open-level', nodeId: '' })).toBe(false);
    expect(isCanvasCommand({ type: 'open-level', nodeId: 'project:.', view: 'tree' })).toBe(false);
    expect(isCanvasCommand({ type: 'set-view', view: 'tree' })).toBe(false);
    expect(isCanvasCommand({ type: 'filter-level' })).toBe(false);
  });
});

// ============================================================
//  Virtual groups, views and search
// ============================================================

describe('group IDs', () => {
  it('should put the key after the container ID and split it again', () => {
    const id = createGroupId('py:src/app.py::App', 'prefix:on_key');

    expect(id).toBe('py:src/app.py::App#prefix:on_key');
    expect(parseGroupId(id)).toEqual({ containerId: 'py:src/app.py::App', key: 'prefix:on_key' });
    expect(parseGroupId('dir:libs/tests#calls:test_app.py')).toEqual({
      containerId: 'dir:libs/tests',
      key: 'calls:test_app.py',
    });
    expect(parseGroupId(`py:a.py::A#${REST_GROUP_KEY}`)?.key).toBe('rest');
  });

  it('should split at the last key when a path holds a #', () => {
    expect(parseGroupId('py:notes#rest/a.py::A#prefix:get')).toEqual({
      containerId: 'py:notes#rest/a.py::A',
      key: 'prefix:get',
    });
  });

  it('should return null for an ID that is not a group ID', () => {
    expect(parseGroupId('py:src/app.py::App')).toBeNull();
    expect(parseGroupId('py:src/app.py::App#other:x')).toBeNull();
    expect(parseGroupId('#rest')).toBeNull();
  });
});

describe('level views', () => {
  it('should open a level as a list only above the size of a large level', () => {
    expect(defaultLevelViewMode(LARGE_LEVEL_BLOCKS)).toBe(LEVEL_VIEW_MODE.DRAWING);
    expect(defaultLevelViewMode(LARGE_LEVEL_BLOCKS + 1)).toBe(LEVEL_VIEW_MODE.LIST);
    expect(LevelViewModeSchema.options).toEqual(Object.values(LEVEL_VIEW_MODE));
  });

  it('should accept a group as a block of a level and never as a node of a graph', () => {
    const group = {
      ...createTestCodeNode({ id: 'py:a.py::A#rest', label: 'others' }),
      kind: 'group',
    };

    expect(LevelNodeSchema.safeParse(group).success).toBe(true);
    expect(CodeNodeSchema.safeParse(group).success).toBe(false);
    expect(
      LevelBlockSchema.safeParse({
        node: group,
        calls: null,
        external: { in: 0, out: 0 },
        members: ['a', 'b'],
      }).success,
    ).toBe(true);
    expect(LevelNodeKindSchema.options).toContain(GROUP_KIND);
  });

  it('should carry the grouping of a large level, or null', () => {
    const grouping = {
      method: GROUPING_METHOD.PREFIX,
      groups: [{ id: 'py:a.py::A#prefix:on', label: 'on_*', size: 3 }],
    };

    expect(LevelViewSchema.safeParse(createTestLevelView({ grouping })).success).toBe(true);
    expect(LevelViewSchema.safeParse(createTestLevelView()).success).toBe(true);
    expect(LevelGroupingSchema.safeParse({ ...grouping, groups: [] }).success).toBe(false);
    expect(LevelGroupingSchema.safeParse({ ...grouping, method: 'size' }).success).toBe(false);
    const { grouping: _dropped, ...withoutGrouping } = createTestLevelView();
    expect(LevelViewSchema.safeParse(withoutGrouping).success).toBe(false);
  });
});

describe('SearchResultSchema', () => {
  it('should accept hits with and without a line', () => {
    const result = {
      query: 'app',
      total: 2,
      items: [
        {
          id: 'py:app.py',
          label: 'app.py',
          kind: 'file',
          parentId: 'project:.',
          path: 'app.py',
          line: 1,
        },
        {
          id: 'dir:app',
          label: 'app',
          kind: 'folder',
          parentId: 'project:.',
          path: 'app',
          line: null,
        },
      ],
    };

    expect(SearchResultSchema.safeParse(result).success).toBe(true);
    expect(SearchResultSchema.safeParse({ ...result, total: -1 }).success).toBe(false);
  });
});
