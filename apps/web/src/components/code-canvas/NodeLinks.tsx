import type { NodeLink, NodeLinkList } from '@flowcode/types';

import { EDGE_KIND_COLOR, NODE_KIND_STYLE, formatCount } from '../../lib/code-node-style';
import { dispatchCanvas } from '../../stores/code-canvas-runtime';

// ============================================================
//  Props
// ============================================================

interface NodeLinksProps {
  readonly links: NodeLinkList;
  /** Shown when there are no links. */
  readonly emptyText: string;
}

// ============================================================
//  Component
// ============================================================

/**
 * The edges that cross the boundary of the node in focus, in one direction. Clicking a
 * row opens the level that holds the other end and selects it there.
 */
export const NodeLinks = ({ links, emptyText }: NodeLinksProps) => {
  if (links.total === 0) {
    return <p className="px-3 py-4 text-xs text-tertiary">{emptyText}</p>;
  }
  return (
    <div className="h-full overflow-y-auto">
      {links.items.length < links.total && (
        <p className="border-b border-default px-3 py-1.5 text-[11px] text-tertiary">
          First {formatCount(links.items.length)} of {formatCount(links.total)}
        </p>
      )}
      <ul>
        {links.items.map((link, index) => (
          <LinkRow
            key={`${link.kind}:${link.node.id}:${link.member ?? ''}:${String(index)}`}
            link={link}
          />
        ))}
      </ul>
    </div>
  );
};

const LinkRow = ({ link }: { readonly link: NodeLink }) => {
  const heuristic = link.confidence === 'heuristic';
  const lines = link.lines
    .slice(0, 4)
    .map((line) => `L${String(line)}`)
    .join(', ');
  return (
    <li>
      <button
        type="button"
        title={`${link.node.id}${link.member === null ? '' : `\nvia ${link.member}`}`}
        onClick={() => {
          // A node is drawn on its parent's level; the project has no parent.
          dispatchCanvas({
            type: 'open-level',
            nodeId: link.node.parentId ?? link.node.id,
            ...(link.node.parentId === null ? {} : { select: link.node.id }),
          });
        }}
        className="flex w-full items-start gap-2 border-b border-default/50 px-3 py-1.5 text-left hover:bg-surface-tertiary"
      >
        <span
          className={`mt-0.5 shrink-0 rounded border px-1 text-[10px] leading-4 ${heuristic ? 'border-dashed' : ''}`}
          style={{ borderColor: EDGE_KIND_COLOR[link.kind], color: EDGE_KIND_COLOR[link.kind] }}
        >
          {link.kind}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="h-1.5 w-1.5 shrink-0 rounded-sm"
              style={{ backgroundColor: NODE_KIND_STYLE[link.node.kind].color }}
            />
            <span className="truncate font-mono text-xs text-primary">{link.node.label}</span>
            {heuristic && <span className="shrink-0 text-[10px] text-warning">guessed</span>}
          </span>
          <span className="block truncate text-[10px] text-tertiary">
            {link.node.path === '' ? '.' : link.node.path}
            {lines === '' ? '' : ` · ${lines}`}
            {link.lines.length > 4 ? ' …' : ''}
          </span>
        </span>
      </button>
    </li>
  );
};
