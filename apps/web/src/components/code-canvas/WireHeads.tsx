import { EDGE_HEAD } from '../../lib/code-node-style';
import type { EdgeHead } from '../../lib/code-node-style';

/** The two ways a wire is drawn: inked when certain, pencilled when it is a guess. */
const MEDIA = ['ink', 'pencil'] as const;
type Medium = (typeof MEDIA)[number];

/** ID of the arrowhead marker for a head shape and a medium. */
export function wireHeadId(head: EdgeHead, guessed: boolean): string {
  return `cc-head-${head}-${guessed ? 'pencil' : 'ink'}`;
}

const HEAD_PATH: Record<EdgeHead, { d: string; className: string; strokeWidth: number }> = {
  // A call: a filled head.
  [EDGE_HEAD.FILLED]: { d: 'M 1 2 L 12 7 L 1 12 Z', className: '', strokeWidth: 1 },
  // A dependency, here an import: an open head.
  [EDGE_HEAD.OPEN]: { d: 'M 1 2 L 12 7 L 1 12', className: 'cc-head-open', strokeWidth: 1.6 },
  // Inheritance: a hollow triangle at the parent.
  [EDGE_HEAD.HOLLOW]: { d: 'M 1 1 L 12 7 L 1 13 Z', className: 'cc-head-hollow', strokeWidth: 1.4 },
};

/**
 * The arrowheads every wire of the canvas refers to, defined once. The head keeps one
 * size whatever the width of its wire.
 */
export const WireHeads = () => {
  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      <defs>
        {MEDIA.flatMap((medium: Medium) =>
          Object.values(EDGE_HEAD).map((head) => {
            const shape = HEAD_PATH[head];
            return (
              <marker
                key={`${head}-${medium}`}
                id={wireHeadId(head, medium === 'pencil')}
                viewBox="0 0 14 14"
                refX="12"
                refY="7"
                markerWidth="14"
                markerHeight="14"
                markerUnits="userSpaceOnUse"
                orient="auto-start-reverse"
              >
                <path
                  d={shape.d}
                  className={`cc-head-${medium} ${shape.className}`}
                  strokeWidth={shape.strokeWidth}
                  strokeLinejoin="round"
                />
              </marker>
            );
          }),
        )}
      </defs>
    </svg>
  );
};
