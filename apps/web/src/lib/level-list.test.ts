import { describe, expect, it } from 'vitest';

import {
  createTestCodeNode,
  createTestLevelBlock,
  createTestLevelView,
  createTestLiftedEdge,
} from '@flowcode/types';
import type { LevelBlock } from '@flowcode/types';

import { SOURCE_ORDER, isListSort, nextSort, sortRows, toListRows } from './level-list';

const id = (name: string): string => `py:a.py::${name}`;

function block(name: string, overrides: Partial<LevelBlock> = {}, lines = 2): LevelBlock {
  return createTestLevelBlock({
    node: createTestCodeNode({
      id: id(name),
      label: name,
      range: { startLine: 1, endLine: lines, startByte: 0, endByte: 10 },
    }),
    ...overrides,
  });
}

const view = createTestLevelView({
  blocks: [
    block('zeta', { external: { in: 2, out: 0 } }, 10),
    block('Alpha', { calls: { total: 5, resolved: 1, ambiguous: 3, unmatched: 1 } }, 40),
    block('mid', { group: 'py:a.py#prefix:mid' }, 10),
    createTestLevelBlock({
      node: createTestCodeNode({ id: 'dir:pkg', label: 'pkg', kind: 'folder', range: null }),
    }),
  ],
  edges: [
    createTestLiftedEdge({ source: id('Alpha'), target: id('zeta'), count: 3 }),
    createTestLiftedEdge({ source: id('mid'), target: id('zeta'), count: 1 }),
  ],
  grouping: { method: 'prefix', groups: [{ id: 'py:a.py#prefix:mid', label: 'mid*', size: 1 }] },
});

const names = (rows: ReturnType<typeof toListRows>): string[] =>
  rows.map((row) => row.block.node.label);

describe('toListRows', () => {
  it('should give each block its lines, its uses and its unresolved calls', () => {
    const rows = toListRows(view);

    expect(
      rows.map((row) => [row.block.node.label, row.lines, row.usedBy, row.unresolved]),
    ).toEqual([
      // 2 edges from outside the level, 3 + 1 from the two other blocks.
      ['zeta', 10, 6, 0],
      ['Alpha', 40, 0, 3],
      ['mid', 10, 0, 0],
      ['pkg', null, 0, 0],
    ]);
    expect(rows.map((row) => row.group)).toEqual([null, null, 'mid*', null]);
  });
});

describe('sortRows', () => {
  const rows = toListRows(view);

  it('should keep the order of the code by default and not change its input', () => {
    expect(names(sortRows(rows, SOURCE_ORDER))).toEqual(['zeta', 'Alpha', 'mid', 'pkg']);
    sortRows(rows, { key: 'name', direction: 'ascending' });
    expect(names(rows)).toEqual(['zeta', 'Alpha', 'mid', 'pkg']);
  });

  it('should sort names without regard to case', () => {
    expect(names(sortRows(rows, { key: 'name', direction: 'ascending' }))).toEqual([
      'Alpha',
      'mid',
      'pkg',
      'zeta',
    ]);
  });

  it('should keep the order of the code among equal rows and put rows with no value last', () => {
    expect(names(sortRows(rows, { key: 'lines', direction: 'descending' }))).toEqual([
      'Alpha',
      'zeta',
      'mid',
      'pkg',
    ]);
    expect(names(sortRows(rows, { key: 'lines', direction: 'ascending' }))).toEqual([
      'zeta',
      'mid',
      'Alpha',
      'pkg',
    ]);
    expect(names(sortRows(rows, { key: 'group', direction: 'ascending' }))[0]).toBe('mid');
  });

  it('should sort by uses and by unresolved calls', () => {
    expect(names(sortRows(rows, { key: 'usedBy', direction: 'descending' }))[0]).toBe('zeta');
    expect(names(sortRows(rows, { key: 'unresolved', direction: 'descending' }))[0]).toBe('Alpha');
  });
});

describe('nextSort', () => {
  it('should start a number column with the largest and a text column with A', () => {
    expect(nextSort(SOURCE_ORDER, 'lines')).toEqual({ key: 'lines', direction: 'descending' });
    expect(nextSort(SOURCE_ORDER, 'name')).toEqual({ key: 'name', direction: 'ascending' });
  });

  it('should turn the direction round on a second click', () => {
    const once = nextSort(SOURCE_ORDER, 'usedBy');
    expect(nextSort(once, 'usedBy')).toEqual({ key: 'usedBy', direction: 'ascending' });
  });
});

describe('isListSort', () => {
  it('should accept a stored sort and refuse anything else', () => {
    expect(isListSort({ key: 'lines', direction: 'descending' })).toBe(true);
    expect(isListSort({ key: 'size', direction: 'descending' })).toBe(false);
    expect(isListSort({ key: 'lines', direction: 'up' })).toBe(false);
    expect(isListSort(null)).toBe(false);
    expect(isListSort('lines')).toBe(false);
  });
});
