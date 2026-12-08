import { describe, expect, it } from 'vitest';

import { createTestCodeNode, createTestLevelBlock, createTestLevelView } from '@flowcode/types';
import type { LevelBlock } from '@flowcode/types';

import { filterLevel, filterWords, matchCount } from './block-filter';

function block(label: string, members?: string[]): LevelBlock {
  return createTestLevelBlock({
    node: createTestCodeNode({ id: `py:a.py::A.${label}`, label }),
    ...(members ? { members } : {}),
  });
}

describe('filterWords', () => {
  it('should split on spaces and ignore case', () => {
    expect(filterWords('  On  KEY ')).toEqual(['on', 'key']);
    expect(filterWords('   ')).toEqual([]);
  });
});

describe('filterLevel', () => {
  const view = createTestLevelView({
    blocks: [block('on_key_down'), block('on_mount'), block('_handle_key'), block('render')],
  });

  it('should filter nothing when the text has no words', () => {
    expect(filterLevel(view, '')).toBeNull();
    expect(filterLevel(view, '  ')).toBeNull();
  });

  it('should match blocks whose name holds every word, in any order', () => {
    expect([...(filterLevel(view, 'key')?.matched ?? [])]).toEqual([
      'py:a.py::A.on_key_down',
      'py:a.py::A._handle_key',
    ]);
    expect([...(filterLevel(view, 'key ON')?.matched ?? [])]).toEqual(['py:a.py::A.on_key_down']);
    expect(filterLevel(view, 'nothing')?.matched.size).toBe(0);
  });

  it('should match a group through the blocks it stands for and count them', () => {
    const groups = createTestLevelView({
      blocks: [
        block('on_*', ['on_key_down', 'on_key_up', 'on_mount']),
        block('render*', ['render_row', 'render_all']),
      ],
    });
    const found = filterLevel(groups, 'key');

    expect([...(found?.matched ?? [])]).toEqual(['py:a.py::A.on_*']);
    expect(found?.members.get('py:a.py::A.on_*')).toBe(2);
    expect(found?.memberTotal).toBe(2);
  });

  it('should count every block of a group whose own label matches', () => {
    const group = block('render*', ['draw_row', 'draw_all']);

    expect(matchCount(group, ['render'])).toBe(2);
    expect(matchCount(group, ['draw_row'])).toBe(1);
    expect(matchCount(group, ['zzz'])).toBe(0);
  });
});
