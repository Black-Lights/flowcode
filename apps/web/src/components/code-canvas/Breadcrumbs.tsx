import { GROUP_KIND, LEVEL_VIEW_MODE } from '@flowcode/types';
import type { LevelCrumb, LevelNodeKind } from '@flowcode/types';

import { NODE_KIND_WORD } from '../../lib/code-node-style';
import { dispatchCanvas } from '../../stores/code-canvas-runtime';

import { TEXT_BUTTON } from './controls';

// ============================================================
//  Props
// ============================================================

interface BreadcrumbsProps {
  /** From the project down to the open level. */
  readonly crumbs: readonly LevelCrumb[];
}

const SYMBOL_KINDS: ReadonlySet<LevelNodeKind> = new Set([
  'class',
  'function',
  'method',
  'variable',
]);

/**
 * The separator written before a crumb. It is the one a node ID uses at that place:
 * `/` between folders and files, `::` between a file and a name in it, `.` between names,
 * and `#` before a virtual group. So the breadcrumb reads like the ID of the open level.
 */
export function crumbSeparator(previous: LevelNodeKind, current: LevelNodeKind): string {
  if (current === GROUP_KIND) return '#';
  if (!SYMBOL_KINDS.has(current)) return '/';
  return SYMBOL_KINDS.has(previous) ? '.' : '::';
}

// ============================================================
//  Component
// ============================================================

/**
 * The path from the project to the open level. Every part but the last opens that level,
 * which is how the user ascends.
 */
export const Breadcrumbs = ({ crumbs }: BreadcrumbsProps) => {
  return (
    <nav aria-label="Open level" className="min-w-0 overflow-x-auto">
      <ol className="flex items-center font-cc-code text-[14px]">
        {crumbs.map((crumb, index) => {
          const previous = crumbs[index - 1];
          const last = index === crumbs.length - 1;
          // Going up from a group leads back to the groups it is one of.
          const toGroups = crumbs[index + 1]?.kind === GROUP_KIND;
          return (
            <li key={crumb.id} className="flex shrink-0 items-center">
              {previous && (
                <span aria-hidden className="px-1 text-cc-pencil">
                  {crumbSeparator(previous.kind, crumb.kind)}
                </span>
              )}
              {last ? (
                <span
                  aria-current="page"
                  title={`${NODE_KIND_WORD[crumb.kind]} ${crumb.id}`}
                  className="px-1 font-semibold text-cc-ink"
                >
                  {crumb.label}
                </span>
              ) : (
                <button
                  type="button"
                  title={`Open the ${NODE_KIND_WORD[crumb.kind]} ${crumb.id}`}
                  onClick={() => {
                    dispatchCanvas({
                      type: 'open-level',
                      nodeId: crumb.id,
                      ...(toGroups ? { view: LEVEL_VIEW_MODE.GROUPS } : {}),
                    });
                  }}
                  className={TEXT_BUTTON}
                >
                  {crumb.label}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
