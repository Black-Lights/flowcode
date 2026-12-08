import type { LevelBlock, LevelView } from '@flowcode/types';

/**
 * The rows of the list view of a level: one per block, with the numbers a reader sorts a
 * large class or folder by.
 */

export interface ListRow {
  id: string;
  block: LevelBlock;
  /** Position in the level: the order of the code. */
  order: number;
  /** Lines of source the block spans, or null for a folder. */
  lines: number | null;
  /**
   * Graph edges that arrive at the block or at anything inside it from outside the
   * block: from other blocks of the level and from outside the level.
   */
  usedBy: number;
  /** Calls that name something in the project and got no edge. */
  unresolved: number;
  /** Label of the virtual group the block is in, or null when the level has no groups. */
  group: string | null;
}

export const SORT_KEY = {
  ORDER: 'order',
  NAME: 'name',
  KIND: 'kind',
  LINES: 'lines',
  USED_BY: 'usedBy',
  UNRESOLVED: 'unresolved',
  GROUP: 'group',
} as const;

export type SortKey = (typeof SORT_KEY)[keyof typeof SORT_KEY];

export const SORT_DIRECTION = { ASCENDING: 'ascending', DESCENDING: 'descending' } as const;

export type SortDirection = (typeof SORT_DIRECTION)[keyof typeof SORT_DIRECTION];

export interface ListSort {
  key: SortKey;
  direction: SortDirection;
}

/** The order of the code. */
export const SOURCE_ORDER: ListSort = {
  key: SORT_KEY.ORDER,
  direction: SORT_DIRECTION.ASCENDING,
};

const SORT_KEYS: readonly string[] = Object.values(SORT_KEY);
const SORT_DIRECTIONS: readonly string[] = Object.values(SORT_DIRECTION);

/** Checks a stored sort, so a value from an older version cannot break the list. */
export function isListSort(value: unknown): value is ListSort {
  if (typeof value !== 'object' || value === null) return false;
  const { key, direction } = value as Record<string, unknown>;
  return (
    typeof key === 'string' &&
    SORT_KEYS.includes(key) &&
    typeof direction === 'string' &&
    SORT_DIRECTIONS.includes(direction)
  );
}

/**
 * Builds the rows of a level.
 * @param view - The level, with all its blocks.
 * @returns One row per block, in the order of the code.
 */
export function toListRows(view: LevelView): ListRow[] {
  const arriving = new Map<string, number>();
  for (const edge of view.edges) {
    arriving.set(edge.target, (arriving.get(edge.target) ?? 0) + edge.count);
  }
  const groupLabel = new Map(view.grouping?.groups.map((group) => [group.id, group.label]));

  return view.blocks.map((block, order) => {
    const { range } = block.node;
    return {
      id: block.node.id,
      block,
      order,
      lines: range ? range.endLine - range.startLine + 1 : null,
      usedBy: block.external.in + (arriving.get(block.node.id) ?? 0),
      unresolved: block.calls?.ambiguous ?? 0,
      group: block.group === undefined ? null : (groupLabel.get(block.group) ?? null),
    };
  });
}

/**
 * The sort a click on a column heading gives: a new column starts with the direction that
 * puts what a reader looks for first (the largest number, the start of the alphabet), and
 * a second click on the same column turns it round.
 */
export function nextSort(current: ListSort, key: SortKey): ListSort {
  if (current.key === key) {
    return {
      key,
      direction:
        current.direction === SORT_DIRECTION.ASCENDING
          ? SORT_DIRECTION.DESCENDING
          : SORT_DIRECTION.ASCENDING,
    };
  }
  const numeric = key === SORT_KEY.LINES || key === SORT_KEY.USED_BY || key === SORT_KEY.UNRESOLVED;
  return {
    key,
    direction: numeric ? SORT_DIRECTION.DESCENDING : SORT_DIRECTION.ASCENDING,
  };
}

/**
 * Sorts rows. Rows that compare equal keep the order of the code, and a row with no value
 * in the sorted column (a folder has no lines) goes last in both directions.
 * @returns A new array; the input is not changed.
 */
export function sortRows(rows: readonly ListRow[], sort: ListSort): ListRow[] {
  const sign = sort.direction === SORT_DIRECTION.ASCENDING ? 1 : -1;
  const value = (row: ListRow): number | string | null => {
    switch (sort.key) {
      case SORT_KEY.ORDER:
        return row.order;
      case SORT_KEY.NAME:
        return row.block.node.label.toLowerCase();
      case SORT_KEY.KIND:
        return row.block.node.kind;
      case SORT_KEY.LINES:
        return row.lines;
      case SORT_KEY.USED_BY:
        return row.usedBy;
      case SORT_KEY.UNRESOLVED:
        return row.unresolved;
      case SORT_KEY.GROUP:
        return row.group;
    }
  };
  return [...rows].sort((a, b) => {
    const left = value(a);
    const right = value(b);
    if (left === null || right === null) {
      if (left === right) return a.order - b.order;
      return left === null ? 1 : -1;
    }
    if (left < right) return -sign;
    if (left > right) return sign;
    return a.order - b.order;
  });
}
