import { INDEX_STATE } from '@flowcode/types';

import { formatCount } from '../../lib/code-node-style';
import { dispatchCanvas, useCodeCanvas } from '../../stores/code-canvas-runtime';

import { BUTTON } from './controls';

/**
 * The bottom bar: what the index holds, how many calls got no edge, when it was built,
 * and the button that builds it again. There is no file watcher yet, so the graph is as
 * old as the time shown here.
 */
export const IndexStatusBar = () => {
  const index = useCodeCanvas((state) => state.index);
  const indexError = useCodeCanvas((state) => state.indexError);
  const commandError = useCodeCanvas((state) => state.commandError);

  const indexing = index?.status === INDEX_STATE.INDEXING;
  const summary = index?.summary ?? null;
  const failure =
    indexError ?? (index?.error != null ? `Indexing failed: ${index.error}` : null) ?? commandError;

  return (
    <footer className="flex min-h-9 shrink-0 flex-wrap items-center gap-x-5 gap-y-1 border-t border-cc-rule bg-cc-sheet px-3 py-1">
      {failure !== null && (
        <p role="alert" className="min-w-0 truncate font-semibold text-cc-redline">
          {failure}
        </p>
      )}

      {summary && (
        <dl className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <Fact term="Files" value={summary.files} />
          <Fact term="Nodes" value={summary.nodes} />
          <Fact term="Edges" value={summary.edges} />
          <Fact
            term="Guessed edges"
            value={summary.heuristicEdges}
            title="Edges matched by name only. They are drawn dashed and may be wrong."
          />
          <Fact
            term="Unresolved calls"
            value={summary.ambiguousCalls}
            title={
              `Of ${formatCount(summary.callSites)} call sites, ${formatCount(summary.resolvedCalls)} have an edge, ` +
              `${formatCount(summary.ambiguousCalls)} name something in the project but got no edge, and ` +
              `${formatCount(summary.unmatchedCalls)} go to builtins, third-party code or parameters.`
            }
          />
          {summary.diagnostics > 0 && (
            <Fact term="Files with problems" value={summary.diagnostics} />
          )}
        </dl>
      )}

      <div className="ml-auto flex shrink-0 items-center gap-3">
        {index?.indexedAt != null && !indexing && (
          <span className="text-cc-ink-2" title={index.rootPath}>
            Indexed at {new Date(index.indexedAt).toLocaleTimeString()}
            {index.durationMs === null ? '' : `, took ${(index.durationMs / 1000).toFixed(1)} s`}
          </span>
        )}
        <button
          type="button"
          disabled={indexing || index === null}
          onClick={() => {
            dispatchCanvas({ type: 'reindex' });
          }}
          className={BUTTON}
        >
          {indexing ? 'Indexing' : 'Index again'}
        </button>
      </div>
    </footer>
  );
};

const Fact = ({
  term,
  value,
  title,
}: {
  readonly term: string;
  readonly value: number;
  readonly title?: string;
}) => (
  <div className="flex items-baseline gap-1.5" title={title}>
    <dt className="text-cc-ink-2">{term}</dt>
    <dd className="font-semibold tabular-nums text-cc-ink">{formatCount(value)}</dd>
  </div>
);
