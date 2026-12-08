import { describe, expect, it } from 'vitest';

import {
  createTestCodeNode,
  createTestLevelBlock,
  createTestLiftedEdge,
  parseGroupId,
} from '@flowcode/types';
import type { LevelBlock, LiftedEdge } from '@flowcode/types';

import { groupLevel, leadingText, louvain } from './groups';
import type { GroupableLevel } from './groups';

const CLASS_ID = 'py:app.py::App';

function block(name: string): LevelBlock {
  return createTestLevelBlock({
    node: createTestCodeNode({ id: `${CLASS_ID}.${name}`, label: name, kind: 'method' }),
  });
}

function edge(from: string, to: string, overrides: Partial<LiftedEdge> = {}): LiftedEdge {
  return createTestLiftedEdge({
    source: `${CLASS_ID}.${from}`,
    target: `${CLASS_ID}.${to}`,
    ...overrides,
  });
}

function level(names: readonly string[], edges: LiftedEdge[] = []): GroupableLevel {
  return {
    container: createTestCodeNode({ id: CLASS_ID, label: 'App', kind: 'class' }),
    blocks: names.map(block),
    edges,
  };
}

/** `count` names that share a prefix: `on_key_0`, `on_key_1`, ... */
function names(prefix: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => `${prefix}${String(index)}`);
}

const sizes = (grouping: ReturnType<typeof groupLevel>): Record<string, number> =>
  Object.fromEntries((grouping?.groups ?? []).map((group) => [group.key, group.memberIds.length]));

describe('groupLevel', () => {
  it('should leave a level alone when it is not large', () => {
    expect(groupLevel(level(names('handle_', 150)))).toBeNull();
    expect(groupLevel(level(names('handle_', 12)), { minBlocks: 20 })).toBeNull();
  });

  it('should group by the first word of the names, in the order of the level', () => {
    const grouping = groupLevel(
      level([...names('on_', 5), ...names('_handle_', 4), 'run', ...names('action_', 3)]),
      { minBlocks: 5 },
    );

    expect(grouping?.method).toBe('prefix');
    expect(
      grouping?.groups.map((group) => [group.key, group.label, group.memberIds.length]),
    ).toEqual([
      ['prefix:on', 'on_*', 5],
      ['prefix:handle', '_handle_*', 4],
      ['prefix:action', 'action_*', 3],
      // A name nobody shares goes to the rest group, which is last.
      ['rest', 'others', 1],
    ]);
    expect(grouping?.groups[0]?.id).toBe(`${CLASS_ID}#prefix:on`);
    expect(grouping?.groups[0]?.memberIds[0]).toBe(`${CLASS_ID}.on_0`);
  });

  it('should split a group that is still large by the next word', () => {
    const grouping = groupLevel(
      level([
        ...names('test_read_', 30),
        ...names('test_write_', 30),
        'test_alone',
        'test_single',
        'test_solo',
        ...names('helper_', 4),
      ]),
      { minBlocks: 5 },
    );

    // 60 `test_` names are over the 40 a group may hold; the two that share one more
    // word become groups and the three that do not stay under `test_`.
    expect(sizes(grouping)).toEqual({
      'prefix:test_read': 30,
      'prefix:test_write': 30,
      'prefix:test': 3,
      'prefix:helper': 4,
    });
    expect(grouping?.groups.find((group) => group.key === 'prefix:test')?.label).toBe(
      'test_* (others)',
    );
  });

  it('should read camel case names as words', () => {
    const grouping = groupLevel(
      level([
        'handleKeyDown',
        'handleKeyUp',
        'handleClick',
        'renderRow',
        'renderCell',
        'renderAll',
      ]),
      { minBlocks: 5 },
    );

    expect(grouping?.groups.map((group) => [group.key, group.label])).toEqual([
      ['prefix:handle', 'handle*'],
      ['prefix:render', 'render*'],
    ]);
  });

  it('should give every block to exactly one group', () => {
    const all = [...names('a_', 7), ...names('b_', 2), 'c', ...names('d_', 9)];
    const grouping = groupLevel(level(all), { minBlocks: 5 });

    const members = (grouping?.groups ?? []).flatMap((group) => group.memberIds);
    expect(members).toHaveLength(all.length);
    expect(new Set(members).size).toBe(all.length);
  });

  it('should group by calls when that divides the level more evenly', () => {
    // Twelve names with nothing in common, in three rings of calls.
    const all = ['ab', 'cd', 'ef', 'gh', 'ij', 'kl', 'mn', 'op', 'qr', 'st', 'uv', 'wx'];
    const ring = (members: string[]): LiftedEdge[] =>
      members.map((name, index) => edge(name, members[(index + 1) % members.length] ?? name));
    const grouping = groupLevel(
      level(all, [...ring(all.slice(0, 4)), ...ring(all.slice(4, 8)), ...ring(all.slice(8))]),
      { minBlocks: 5 },
    );

    expect(grouping?.method).toBe('calls');
    expect(grouping?.considered.prefix).toBeNull();
    expect(
      grouping?.groups.map((group) => [group.key, group.label, group.memberIds.length]),
    ).toEqual([
      ['calls:ab', 'around ab', 4],
      ['calls:ij', 'around ij', 4],
      ['calls:qr', 'around qr', 4],
    ]);
  });

  it('should prefer the method whose largest group is smaller', () => {
    // By name: one group of 9 and one of 3. By calls: three groups of 4.
    const all = [...names('get_', 9), ...names('set_', 3)];
    const ring = (members: string[]): LiftedEdge[] =>
      members.map((name, index) => edge(name, members[(index + 1) % members.length] ?? name));
    const grouping = groupLevel(
      level(all, [...ring(all.slice(0, 4)), ...ring(all.slice(4, 8)), ...ring(all.slice(8))]),
      { minBlocks: 5 },
    );

    expect(grouping?.considered).toEqual({
      prefix: { groups: 2, largest: 9 },
      calls: { groups: 3, largest: 4 },
    });
    expect(grouping?.method).toBe('calls');
  });

  it('should return null when neither method divides the level', () => {
    expect(groupLevel(level(['ab', 'cd', 'ef', 'gh', 'ij', 'kl']), { minBlocks: 5 })).toBeNull();
  });

  it('should give the same groups for the same level, with IDs that parse', () => {
    const all = [...names('on_', 5), ...names('do_', 5)];
    const first = groupLevel(level(all, [edge('on_0', 'do_0')]), { minBlocks: 5 });
    const second = groupLevel(level(all, [edge('on_0', 'do_0')]), { minBlocks: 5 });

    expect(second).toEqual(first);
    for (const group of first?.groups ?? []) {
      expect(parseGroupId(group.id)).toEqual({ containerId: CLASS_ID, key: group.key });
    }
  });

  it('should keep a group ID when blocks are added to other groups', () => {
    const before = groupLevel(level([...names('on_', 5), ...names('do_', 5)]), { minBlocks: 5 });
    const after = groupLevel(level([...names('on_', 5), ...names('do_', 8), 'extra']), {
      minBlocks: 5,
    });

    expect(after?.groups.find((group) => group.key === 'prefix:on')).toEqual(
      before?.groups.find((group) => group.key === 'prefix:on'),
    );
  });
});

describe('leadingText', () => {
  it('should cut a name after its first words, keeping the separator', () => {
    expect(leadingText('_on_key_down', 1)).toBe('_on_');
    expect(leadingText('_on_key_down', 2)).toBe('_on_key_');
    expect(leadingText('handleKeyDown', 2)).toBe('handleKey');
    expect(leadingText('HTTPServer', 1)).toBe('HTTP');
    expect(leadingText('run', 1)).toBe('run');
  });
});

describe('louvain', () => {
  it('should keep blocks with no links apart', () => {
    expect(louvain([0, 1, 2], [])).toEqual([[0], [1], [2]]);
  });

  it('should find two tight sets joined by one weak link', () => {
    const links = [
      { a: 0, b: 1, weight: 3 },
      { a: 1, b: 2, weight: 3 },
      { a: 0, b: 2, weight: 3 },
      { a: 3, b: 4, weight: 3 },
      { a: 4, b: 5, weight: 3 },
      { a: 3, b: 5, weight: 3 },
      { a: 2, b: 3, weight: 0.25 },
    ];

    expect(louvain([0, 1, 2, 3, 4, 5], links).map((part) => [...part].sort())).toEqual([
      [0, 1, 2],
      [3, 4, 5],
    ]);
  });

  it('should ignore links that leave the set', () => {
    expect(louvain([0, 1], [{ a: 0, b: 7, weight: 5 }])).toEqual([[0], [1]]);
  });
});
