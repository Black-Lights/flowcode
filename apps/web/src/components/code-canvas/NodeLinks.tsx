import type { NodeLink, NodeLinkList } from '@flowcode/types';

import { formatCount, formatLocation } from '../../lib/code-node-style';
import { dispatchCanvas } from '../../stores/code-canvas-runtime';

// ============================================================
//  Props
// ============================================================

interface NodeLinksProps {
  readonly links: NodeLinkList;
  /** Heading of the column that names the other end, e.g. "Uses" or "Used by". */
  readonly heading: string;
  /** Shown when there are no links. */
  readonly emptyText: string;
}

// ============================================================
//  Component
// ============================================================

/**
 * The edges that cross the boundary of the node in focus, in one direction, one ruled
 * row per edge. The name opens the level that holds the other end and selects it there.
 */
export const NodeLinks = ({ links, heading, emptyText }: NodeLinksProps) => {
  if (links.total === 0) {
    return <p className="px-3 py-4 text-cc-ink-2">{emptyText}</p>;
  }
  return (
    <div className="h-full overflow-y-auto">
      <table className="cc-links">
        {links.items.length < links.total && (
          <caption className="caption-bottom px-3 py-2 text-left text-cc-ink-2">
            The first {formatCount(links.items.length)} of {formatCount(links.total)} are listed.
          </caption>
        )}
        <colgroup>
          <col className="w-[38%]" />
          <col className="w-[7.5rem]" />
          <col />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">{heading}</th>
            <th scope="col">Edge</th>
            <th scope="col">Where</th>
          </tr>
        </thead>
        <tbody>
          {links.items.map((link, index) => (
            <LinkRow
              key={`${link.kind}:${link.node.id}:${link.member ?? ''}:${String(index)}`}
              link={link}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
};

const LinkRow = ({ link }: { readonly link: NodeLink }) => {
  const guessed = link.confidence === 'heuristic';
  const [firstLine] = link.lines;
  const more = link.lines.length - 1;
  const where =
    formatLocation(link.node.path, firstLine) + (more > 0 ? ` and ${String(more)} more` : '');
  return (
    <tr>
      <td>
        <button
          type="button"
          title={`Open ${link.node.id}`}
          onClick={() => {
            // A node is drawn on its parent's level; the project has no parent.
            dispatchCanvas({
              type: 'open-level',
              nodeId: link.node.parentId ?? link.node.id,
              ...(link.node.parentId === null ? {} : { select: link.node.id }),
            });
          }}
          className="block w-full truncate px-3 py-1.5 text-left font-cc-code font-semibold text-cc-accent underline-offset-2 hover:underline"
        >
          {link.node.label}
        </button>
      </td>
      <td className="!px-3 !py-1.5 text-cc-ink-2">
        {link.kind}
        {guessed && <span className="text-cc-pencil">, guessed</span>}
      </td>
      <td className="!px-3 !py-1.5">
        <span className="block truncate font-cc-code text-cc-pencil" title={where}>
          {where}
        </span>
      </td>
    </tr>
  );
};
