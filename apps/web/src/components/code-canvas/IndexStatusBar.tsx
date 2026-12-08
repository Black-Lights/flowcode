import { INDEX_STATE } from '@flowcode/types';

import { formatCount } from '../../lib/code-node-style';
import { dispatchCanvas, useCodeCanvas } from '../../stores/code-canvas-runtime';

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

  return (
    <footer className="flex h-7 shrink-0 items-center gap-4 overflow-hidden border-t border-default bg-surface-secondary px-3 text-[11px] text-secondary">
      {indexError !== null && <span className="text-danger">{indexError}</span>}
      {index?.error != null && (
        <span className="truncate text-danger">Index failed: {index.error}</span>
      )}
      {commandError !== null && <span className="truncate text-danger">{commandError}</span>}

      {summary && (
        <>
          <span className="shrink-0">
            {formatCount(summary.files)} files · {formatCount(summary.nodes)} nodes ·{' '}
            {formatCount(summary.edges)} edges
          </span>
          <span
            className="shrink-0"
            title="Edges matched by name only. They are drawn dashed and may be wrong."
          >
            {formatCount(summary.heuristicEdges)} guessed
          </span>
          <span
            className="shrink-0"
            title={
              `${formatCount(summary.callSites)} call sites: ${formatCount(summary.resolvedCalls)} with an edge, ` +
              `${formatCount(summary.ambiguousCalls)} ambiguous (no edge drawn), ` +
              `${formatCount(summary.unmatchedCalls)} to builtins, third-party code or parameters`
            }
          >
            {formatCount(summary.ambiguousCalls)} calls unresolved
          </span>
          {summary.diagnostics > 0 && (
            <span className="shrink-0 text-warning">
              {formatCount(summary.diagnostics)} files with problems
            </span>
          )}
        </>
      )}

      <span className="ml-auto flex shrink-0 items-center gap-3">
        {index?.indexedAt != null && !indexing && (
          <span title={index.rootPath}>
            Indexed {new Date(index.indexedAt).toLocaleTimeString()}
            {index.durationMs === null ? '' : ` in ${(index.durationMs / 1000).toFixed(1)} s`}
          </span>
        )}
        <button
          type="button"
          disabled={indexing || index === null}
          onClick={() => {
            dispatchCanvas({ type: 'reindex' });
          }}
          className="rounded border border-default px-2 py-0.5 hover:bg-surface-tertiary disabled:opacity-50"
        >
          {indexing ? 'Indexing…' : 'Index again'}
        </button>
      </span>
    </footer>
  );
};
