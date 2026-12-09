import type { LevelNodeKind } from '@flowcode/types';

import {
  EDGE_KIND_HEAD,
  EDGE_KIND_NOTE,
  LEGEND_EDGE_KINDS,
  LEGEND_NODE_KINDS,
  NODE_KIND_WORD,
} from '../../lib/code-node-style';

import { BlockShape, cloudPath } from './BlockShape';
import { wireHeadId } from './WireHeads';

const COLUMN = 'grid grid-cols-[auto_1fr] content-start items-center gap-x-2.5 gap-y-1.5';

/** Kinds whose legend entry says more than the kind's word. */
const LEGEND_LABEL: Partial<Record<LevelNodeKind, string>> = {
  function: 'function or method',
  variable: 'variable or constant of a module',
  group: 'group: made by this view, not in the code',
};

interface CanvasLegendProps {
  readonly open: boolean;
  readonly onToggle: (open: boolean) => void;
}

/**
 * The key to the drawing. Each entry shows the symbol itself: the outline of each kind of
 * block, a wire of each certainty, and the arrowhead of each kind of edge.
 */
export const CanvasLegend = ({ open, onToggle }: CanvasLegendProps) => {
  return (
    <details
      open={open}
      onToggle={(event) => {
        onToggle(event.currentTarget.open);
      }}
      className="rounded-[2px] border border-cc-rule bg-cc-sheet text-cc-ink-2"
    >
      <summary className="cursor-pointer select-none px-2.5 py-1 text-cc-ink">Legend</summary>
      <div className="flex gap-5 border-t border-cc-rule px-2.5 py-2">
        <div className={COLUMN}>
          {LEGEND_NODE_KINDS.map((kind) => (
            <LegendRow key={kind} label={LEGEND_LABEL[kind] ?? NODE_KIND_WORD[kind]}>
              <BlockShape kind={kind} className="h-[18px] w-[44px]" />
            </LegendRow>
          ))}
          <LegendRow label="pin: a block outside this level; double-click goes there">
            <svg aria-hidden width="44" height="18" viewBox="0 0 44 18">
              <path className="cc-pin-outline" d="M 1 3 H 34 L 43 9 L 34 15 H 1 Z" />
            </svg>
          </LegendRow>
        </div>
        <div className={COLUMN}>
          <LegendRow label="exact: followed through the code">
            <Wire guessed={false} head={null} />
          </LegendRow>
          <LegendRow label="guessed: matched by name, may be wrong">
            <Wire guessed head={null} />
          </LegendRow>
          {LEGEND_EDGE_KINDS.map((kind) => (
            <LegendRow key={kind} label={EDGE_KIND_NOTE[kind] ?? kind}>
              <Wire
                guessed={false}
                reference={kind === 'references'}
                head={wireHeadId(EDGE_KIND_HEAD[kind], false)}
              />
            </LegendRow>
          ))}
          <LegendRow label="changed on disk, not looked at yet">
            <svg aria-hidden width="44" height="18" viewBox="-4 -4 44 18">
              <path className="cc-revision" d={cloudPath(36, 10, 7)} />
            </svg>
          </LegendRow>
        </div>
      </div>
    </details>
  );
};

const LegendRow = ({
  label,
  children,
}: {
  readonly label: string;
  readonly children: React.ReactNode;
}) => (
  <>
    <span className="flex w-[44px] items-center justify-center">{children}</span>
    <span>{label}</span>
  </>
);

const Wire = ({
  guessed,
  head,
  reference = false,
}: {
  readonly guessed: boolean;
  readonly head: string | null;
  readonly reference?: boolean;
}) => (
  <svg aria-hidden width="44" height="14" viewBox="0 0 44 14">
    <path
      d="M 1 7 H 42"
      className="cc-wire"
      data-guessed={guessed}
      data-reference={reference}
      strokeWidth="1.6"
      {...(head === null ? {} : { markerEnd: `url(#${head})` })}
    />
  </svg>
);
