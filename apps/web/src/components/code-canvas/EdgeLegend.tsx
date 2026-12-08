import { EDGE_KIND_COLOR, LEGEND_EDGE_KINDS } from '../../lib/code-node-style';

/** Explains what the edges mean: solid or dashed, and the colour of each kind. */
export const EdgeLegend = () => {
  return (
    <div className="rounded-md border border-default bg-surface-secondary/95 px-2.5 py-2 text-[11px] text-secondary">
      <div className="flex items-center gap-2">
        <Line />
        <span>exact: followed through the code</span>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <Line dashed />
        <span>guessed: matched by name, may be wrong</span>
      </div>
      <div className="mt-1.5 flex items-center gap-3 border-t border-default pt-1.5">
        {LEGEND_EDGE_KINDS.map((kind) => (
          <span key={kind} className="flex items-center gap-1">
            <span
              aria-hidden
              className="h-0.5 w-3 rounded"
              style={{ backgroundColor: EDGE_KIND_COLOR[kind] }}
            />
            {kind}
          </span>
        ))}
      </div>
    </div>
  );
};

const Line = ({ dashed = false }: { readonly dashed?: boolean }) => (
  <svg aria-hidden width="28" height="6" className="shrink-0">
    <line
      x1="0"
      y1="3"
      x2="28"
      y2="3"
      stroke="currentColor"
      strokeWidth="2"
      {...(dashed ? { strokeDasharray: '7 5' } : {})}
    />
  </svg>
);
