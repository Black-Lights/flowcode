import type { LevelCrumb } from '@flowcode/types';

import { NODE_KIND_STYLE } from '../../lib/code-node-style';
import { dispatchCanvas } from '../../stores/code-canvas-runtime';

// ============================================================
//  Props
// ============================================================

interface BreadcrumbsProps {
  /** From the project down to the open level. */
  readonly crumbs: readonly LevelCrumb[];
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
    <nav aria-label="Level" className="flex min-w-0 items-center overflow-x-auto text-sm">
      {crumbs.map((crumb, index) => {
        const last = index === crumbs.length - 1;
        return (
          <span key={crumb.id} className="flex shrink-0 items-center">
            {index > 0 && <span className="px-1.5 text-tertiary">›</span>}
            <button
              type="button"
              disabled={last}
              title={`${NODE_KIND_STYLE[crumb.kind].label}: ${crumb.id}`}
              onClick={() => {
                dispatchCanvas({ type: 'open-level', nodeId: crumb.id });
              }}
              className={`flex items-center gap-1.5 rounded px-1.5 py-0.5 ${
                last
                  ? 'cursor-default font-semibold text-primary'
                  : 'text-secondary hover:bg-surface-tertiary hover:text-primary'
              }`}
            >
              <span
                aria-hidden
                className="h-2 w-2 shrink-0 rounded-sm"
                style={{ backgroundColor: NODE_KIND_STYLE[crumb.kind].color }}
              />
              <span className={crumb.kind === 'project' ? '' : 'font-mono text-[13px]'}>
                {crumb.label}
              </span>
            </button>
          </span>
        );
      })}
    </nav>
  );
};
