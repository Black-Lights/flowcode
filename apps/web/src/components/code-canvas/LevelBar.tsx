import { useMemo } from 'react';

import { GROUPING_METHOD, GROUP_KIND, LEVEL_VIEW_MODE } from '@flowcode/types';
import type { LevelView, LevelViewMode } from '@flowcode/types';

import { filterLevel } from '../../lib/block-filter';
import type { LevelFilter } from '../../lib/block-filter';
import { formatCount } from '../../lib/code-node-style';
import { LAYOUT_MODE, wiresToDraw } from '../../lib/level-layout';
import type { LayoutMode } from '../../lib/level-layout';
import { dispatchCanvas, useCodeCanvas } from '../../stores/code-canvas-runtime';

import { BUTTON } from './controls';

/** How the blocks of the open level were placed, as the end of a sentence. */
const LAYOUT_TEXT: Record<LayoutMode, string> = {
  [LAYOUT_MODE.SAVED]: 'placed by you',
  [LAYOUT_MODE.LAYERED]: 'laid out in layers',
  [LAYOUT_MODE.GRID]: 'on a grid in the order of the code',
};

const VIEW_LABEL: Record<LevelViewMode, string> = {
  [LEVEL_VIEW_MODE.DRAWING]: 'Drawing',
  [LEVEL_VIEW_MODE.LIST]: 'List',
  [LEVEL_VIEW_MODE.GROUPS]: 'Groups',
};

const VIEW_TITLE: Record<LevelViewMode, string> = {
  [LEVEL_VIEW_MODE.DRAWING]: 'Every block of this level on the canvas, with the edges between them',
  [LEVEL_VIEW_MODE.LIST]: 'One row per block, sortable by lines, uses and unresolved calls',
  [LEVEL_VIEW_MODE.GROUPS]:
    'The blocks of this level gathered into groups. A group exists in this view only, not in the code',
};

const plural = (count: number, one: string, many: string): string =>
  `${formatCount(count)} ${count === 1 ? one : many}`;

/** The edges of a drawing, and which of them are drawn when the level is too dense for all. */
function describeEdges(level: LevelView): string {
  const edges = plural(level.edges.length, 'edge', 'edges');
  const drawn = wiresToDraw(level);
  if (drawn.minCount === 1) return edges;
  return `${edges}, the ${formatCount(drawn.edges.length)} that stand for ${formatCount(drawn.minCount)} or more are drawn`;
}

/**
 * The blocks outside the level that its edges lead to, as a sentence part. Empty when
 * nothing leaves the level.
 */
export function describePins(level: LevelView): string {
  const { pins, hidden } = level.boundary;
  const outside = new Set(pins.map((pin) => pin.node.id)).size;
  if (outside === 0) return '';
  const more = hidden.in.pins + hidden.out.pins;
  return more === 0
    ? `${plural(outside, 'outside block', 'outside blocks')} on pins`
    : `the ${formatCount(outside)} most connected outside blocks on pins, ${formatCount(more)} more in the side panel`;
}

/** What the open level holds, in the words of the view it is shown in. */
export function describeLevel(
  level: LevelView,
  viewMode: LevelViewMode,
  layoutMode: LayoutMode | null,
): string {
  const blocks = plural(level.blocks.length, 'block', 'blocks');
  if (viewMode === LEVEL_VIEW_MODE.GROUPS && level.grouping) {
    const total = level.grouping.groups.reduce((sum, group) => sum + group.size, 0);
    const by =
      level.grouping.method === GROUPING_METHOD.PREFIX
        ? 'by the first words of their names'
        : 'by what calls what';
    return (
      `${plural(total, 'block', 'blocks')} in ${plural(level.blocks.length, 'group', 'groups')} ` +
      `${by}; ${describeEdges(level)}`
    );
  }
  if (viewMode === LEVEL_VIEW_MODE.LIST) return blocks;
  const pins = describePins(level);
  return (
    `${blocks} and ${describeEdges(level)}` +
    (layoutMode === null ? '' : `, ${LAYOUT_TEXT[layoutMode]}`) +
    (pins === '' ? '' : `; ${pins}`)
  );
}

/** What a filter found, as one sentence. Empty when nothing is filtered. */
export function describeFilter(
  level: LevelView,
  viewMode: LevelViewMode,
  filter: LevelFilter | null,
): string {
  if (!filter) return '';
  if (filter.matched.size === 0) {
    return viewMode === LEVEL_VIEW_MODE.GROUPS
      ? 'No block in any group has this in its name'
      : 'No block of this level has this in its name';
  }
  if (viewMode === LEVEL_VIEW_MODE.GROUPS) {
    return (
      `${plural(filter.memberTotal, 'block matches', 'blocks match')}, in ` +
      `${formatCount(filter.matched.size)} of ${plural(level.blocks.length, 'group', 'groups')}`
    );
  }
  return `${formatCount(filter.matched.size)} of ${plural(level.blocks.length, 'block matches', 'blocks match')}`;
}

/**
 * The bar of the open level: the filter box with its match count, what the level holds,
 * and the switch between its views.
 */
export const LevelBar = () => {
  const level = useCodeCanvas((state) => state.level);
  const viewMode = useCodeCanvas((state) => state.viewMode);
  const layoutMode = useCodeCanvas((state) => state.layoutMode);
  const filter = useCodeCanvas((state) => state.filter);

  const found = useMemo(() => (level ? filterLevel(level, filter) : null), [level, filter]);
  if (!level) return null;

  const views: LevelViewMode[] = [LEVEL_VIEW_MODE.DRAWING, LEVEL_VIEW_MODE.LIST];
  // A group's own level is not divided again.
  if (level.grouping && level.container.kind !== GROUP_KIND) views.push(LEVEL_VIEW_MODE.GROUPS);
  const arranged = layoutMode === LAYOUT_MODE.SAVED && viewMode !== LEVEL_VIEW_MODE.LIST;

  return (
    <div className="flex min-h-10 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-cc-rule bg-cc-sheet px-3 py-1">
      <label className="flex items-center gap-1.5 text-cc-ink-2">
        Filter
        <input
          type="search"
          value={filter}
          placeholder="Part of a name"
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => {
            dispatchCanvas({ type: 'filter-level', text: event.target.value });
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && filter !== '') {
              event.preventDefault();
              dispatchCanvas({ type: 'filter-level', text: '' });
            }
          }}
          className="w-52 rounded-[2px] border border-cc-line bg-cc-paper px-2 py-0.5 text-cc-ink placeholder:text-cc-pencil"
        />
      </label>
      <p role="status" className="text-cc-ink">
        {describeFilter(level, viewMode, found)}
      </p>

      <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-cc-ink-2">{describeLevel(level, viewMode, layoutMode)}</p>
        {arranged && (
          <button
            type="button"
            className={BUTTON}
            title="Forget where the blocks of this view were put and arrange them automatically"
            onClick={() => {
              dispatchCanvas({ type: 'reset-layout', levelId: level.container.id });
            }}
          >
            Reset layout
          </button>
        )}
        <div role="group" aria-label="View of this level" className="flex">
          {views.map((view, index) => {
            const current = view === viewMode;
            return (
              <button
                key={view}
                type="button"
                aria-pressed={current}
                title={VIEW_TITLE[view]}
                onClick={() => {
                  dispatchCanvas({ type: 'set-view', view });
                }}
                className={`border border-cc-line px-2.5 py-0.5 text-cc-ink hover:bg-cc-wash ${
                  index === 0 ? 'rounded-l-[2px]' : '-ml-px'
                } ${index === views.length - 1 ? 'rounded-r-[2px]' : ''} ${
                  current ? 'bg-cc-wash font-semibold' : 'bg-cc-sheet'
                }`}
              >
                {VIEW_LABEL[view]}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
