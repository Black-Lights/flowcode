import { memo, useCallback, useEffect, useMemo, useRef } from 'react';

import { usePersistentState } from '../../hooks/use-persistent-state';
import { filterLevel } from '../../lib/block-filter';
import { NODE_KIND_WORD, formatCount } from '../../lib/code-node-style';
import {
  SORT_DIRECTION,
  SORT_KEY,
  SOURCE_ORDER,
  isListSort,
  nextSort,
  sortRows,
  toListRows,
} from '../../lib/level-list';
import type { ListRow, ListSort, SortKey } from '../../lib/level-list';
import { dispatchCanvas, useCodeCanvas } from '../../stores/code-canvas-runtime';

import { BUTTON } from './controls';

interface Column {
  key: SortKey;
  heading: string;
  /** What the column counts, for the heading's tooltip. */
  title: string;
  numeric: boolean;
  /** How the sorted column is named in the sentence above the list. */
  sorted: Record<'ascending' | 'descending', string>;
}

const COLUMNS: readonly Column[] = [
  {
    key: SORT_KEY.NAME,
    heading: 'Name',
    title: 'The name of the block',
    numeric: false,
    sorted: { ascending: 'name, A to Z', descending: 'name, Z to A' },
  },
  {
    key: SORT_KEY.KIND,
    heading: 'Kind',
    title: 'Folder, file, class, function or method',
    numeric: false,
    sorted: { ascending: 'kind, A to Z', descending: 'kind, Z to A' },
  },
  {
    key: SORT_KEY.LINES,
    heading: 'Lines',
    title: 'Lines of source the block spans',
    numeric: true,
    sorted: { ascending: 'lines, shortest first', descending: 'lines, longest first' },
  },
  {
    key: SORT_KEY.USED_BY,
    heading: 'Used by',
    title: 'Edges that arrive at the block from outside it: calls, imports and subclasses',
    numeric: true,
    sorted: { ascending: 'uses, least used first', descending: 'uses, most used first' },
  },
  {
    key: SORT_KEY.UNRESOLVED,
    heading: 'Unresolved calls',
    title: 'Calls that name something in the project and got no edge',
    numeric: true,
    sorted: {
      ascending: 'unresolved calls, fewest first',
      descending: 'unresolved calls, most first',
    },
  },
];

const GROUP_COLUMN: Column = {
  key: SORT_KEY.GROUP,
  heading: 'Group',
  title: 'The group of this level the block is in. Groups exist in the view only',
  numeric: false,
  sorted: { ascending: 'group, A to Z', descending: 'group, Z to A' },
};

/** Column widths. The name takes what is left; numbers get what a six-digit count needs. */
const GRID = 'minmax(12rem, 2.4fr) 6.5rem 5.5rem 6.5rem 10rem';
const GRID_WITH_GROUP = `${GRID} minmax(9rem, 1.2fr)`;

/**
 * The open level as a list: one row per block with its kind, its length, how much it is
 * used and how many of its calls got no edge. A level too large to read as a drawing
 * opens this way. A click selects a row, Enter or a double click opens the block's own
 * level, and the arrow keys move between rows.
 */
export const LevelList = () => {
  const level = useCodeCanvas((state) => state.level);
  const selectedId = useCodeCanvas((state) => state.selectedId);
  const filter = useCodeCanvas((state) => state.filter);
  const [sort, setSort] = usePersistentState<ListSort>(
    'flowcode.listSort',
    SOURCE_ORDER,
    isListSort,
  );
  const body = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => (level ? toListRows(level) : []), [level]);
  const found = useMemo(() => (level ? filterLevel(level, filter) : null), [level, filter]);
  const shown = useMemo(
    () => sortRows(found ? rows.filter((row) => found.matched.has(row.id)) : rows, sort),
    [rows, found, sort],
  );

  // A block selected from elsewhere (the search box, a link in the side panel) may be far
  // down the list: bring its row into view.
  useEffect(() => {
    if (selectedId === null) return;
    const row = body.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(selectedId)}"]`);
    row?.scrollIntoView({ block: 'nearest' });
  }, [selectedId, shown]);

  const handleKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!(event.target instanceof HTMLElement)) return;
    const row = event.target.closest<HTMLElement>('[data-id]');
    if (!row) return;
    const id = row.dataset['id'];

    if (event.key === 'Enter' && id !== undefined) {
      event.preventDefault();
      dispatchCanvas({ type: 'open-level', nodeId: id });
      return;
    }
    let next: Element | null | undefined = null;
    if (event.key === 'ArrowDown') next = row.nextElementSibling;
    else if (event.key === 'ArrowUp') next = row.previousElementSibling;
    else if (event.key === 'Home') next = row.parentElement?.firstElementChild;
    else if (event.key === 'End') next = row.parentElement?.lastElementChild;
    else return;
    event.preventDefault();
    if (!(next instanceof HTMLElement)) return;
    next.focus();
    const nextId = next.dataset['id'];
    if (nextId !== undefined) dispatchCanvas({ type: 'select-node', nodeId: nextId });
  }, []);

  if (!level) return null;
  const columns = level.grouping ? [...COLUMNS, GROUP_COLUMN] : COLUMNS;
  const sortedColumn = columns.find((column) => column.key === sort.key);
  // The first row takes focus from Tab when nothing is selected.
  const tabStop = shown.some((row) => row.id === selectedId) ? selectedId : (shown[0]?.id ?? null);

  return (
    <div
      role="table"
      aria-label={`Blocks of ${level.container.label}`}
      aria-rowcount={shown.length + 1}
      className="cc-list h-full overflow-auto bg-cc-paper"
      style={{ ['--cc-list-cols' as string]: level.grouping ? GRID_WITH_GROUP : GRID }}
    >
      <div role="rowgroup" className="sticky top-0 z-10 bg-cc-sheet">
        {sortedColumn && (
          <p className="flex items-center gap-3 border-b border-cc-rule px-3 py-1 text-cc-ink-2">
            Sorted by {sortedColumn.sorted[sort.direction]}.
            <button
              type="button"
              className={BUTTON}
              onClick={() => {
                setSort(SOURCE_ORDER);
              }}
            >
              Use the order of the code
            </button>
          </p>
        )}
        <div role="row" className="cc-list-head">
          {columns.map((column) => (
            <ColumnHeading
              key={column.key}
              column={column}
              sort={sort}
              onSort={() => {
                setSort(nextSort(sort, column.key));
              }}
            />
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <Empty filtered={found !== null} container={level.container.label} />
      ) : (
        // Rows are plain elements the browser skips while they are off screen
        // (`content-visibility` in the stylesheet), so a level of several hundred blocks
        // needs no scroll listener.
        <div role="rowgroup" ref={body} onKeyDown={handleKeyDown}>
          {shown.map((row) => (
            <Row
              key={row.id}
              row={row}
              selected={row.id === selectedId}
              tabStop={row.id === tabStop}
              withGroup={level.grouping !== null}
            />
          ))}
        </div>
      )}
    </div>
  );
};

// ============================================================
//  Parts
// ============================================================

const ColumnHeading = ({
  column,
  sort,
  onSort,
}: {
  readonly column: Column;
  readonly sort: ListSort;
  readonly onSort: () => void;
}) => {
  const active = sort.key === column.key;
  return (
    <div
      role="columnheader"
      aria-sort={active ? sort.direction : 'none'}
      className={column.numeric ? 'text-right' : ''}
    >
      <button
        type="button"
        title={`${column.title}. Click to sort.`}
        onClick={onSort}
        className={`-mx-1 inline-flex max-w-full items-center gap-1 rounded-[2px] px-1 py-0.5 hover:bg-cc-wash hover:text-cc-ink ${
          active ? 'text-cc-ink' : ''
        }`}
      >
        <span className="truncate">{column.heading}</span>
        {active && (
          <svg aria-hidden width="9" height="8" viewBox="0 0 9 8" className="shrink-0">
            <path
              d={
                sort.direction === SORT_DIRECTION.ASCENDING
                  ? 'M4.5 1 L8 7 H1 Z'
                  : 'M4.5 7 L8 1 H1 Z'
              }
              fill="currentColor"
            />
          </svg>
        )}
      </button>
    </div>
  );
};

const Row = memo(
  ({
    row,
    selected,
    tabStop,
    withGroup,
  }: {
    readonly row: ListRow;
    readonly selected: boolean;
    readonly tabStop: boolean;
    readonly withGroup: boolean;
  }) => {
    const { node } = row.block;
    return (
      <div
        role="row"
        data-id={row.id}
        data-selected={selected}
        aria-selected={selected}
        tabIndex={tabStop ? 0 : -1}
        title={node.id}
        className="cc-list-row"
        onClick={() => {
          dispatchCanvas({ type: 'select-node', nodeId: row.id });
        }}
        onDoubleClick={() => {
          dispatchCanvas({ type: 'open-level', nodeId: row.id });
        }}
      >
        <div role="cell" className="flex min-w-0 items-baseline gap-2">
          <span className="truncate font-cc-code font-semibold text-cc-ink">{node.label}</span>
          {(row.block.changes ?? 0) > 0 && (
            <span
              className="shrink-0 font-semibold text-cc-redline"
              title="Changed on disk since you last looked at it"
            >
              changed
            </span>
          )}
        </div>
        <div role="cell" className="truncate text-cc-ink-2">
          {NODE_KIND_WORD[node.kind]}
        </div>
        <div role="cell" className="text-right tabular-nums text-cc-ink">
          {row.lines === null ? '' : formatCount(row.lines)}
        </div>
        <div role="cell" className="text-right tabular-nums text-cc-ink">
          {formatCount(row.usedBy)}
        </div>
        <div
          role="cell"
          className={`text-right tabular-nums ${
            row.unresolved > 0 ? 'font-semibold text-cc-redline' : 'text-cc-pencil'
          }`}
        >
          {formatCount(row.unresolved)}
        </div>
        {withGroup && (
          <div role="cell" className="truncate font-cc-code text-cc-ink-2">
            {row.group ?? ''}
          </div>
        )}
      </div>
    );
  },
);
Row.displayName = 'LevelListRow';

const Empty = ({
  filtered,
  container,
}: {
  readonly filtered: boolean;
  readonly container: string;
}) =>
  filtered ? (
    <div className="flex flex-col items-start gap-2 px-3 py-4">
      <p className="text-cc-ink">No block of this level has that in its name.</p>
      <button
        type="button"
        className={BUTTON}
        onClick={() => {
          dispatchCanvas({ type: 'filter-level', text: '' });
        }}
      >
        Clear the filter
      </button>
    </div>
  ) : (
    <div className="px-3 py-4">
      <p className="text-cc-ink">
        Nothing is defined inside <span className="font-cc-code">{container}</span>.
      </p>
      <p className="mt-1 text-cc-ink-2">Its code is in the side panel.</p>
    </div>
  );
