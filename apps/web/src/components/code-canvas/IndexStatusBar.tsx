import { INDEX_STATE } from '@flowcode/types';
import type { GraphDiff } from '@flowcode/types';

import { formatCount } from '../../lib/code-node-style';
import { WATCH_STATE } from '../../lib/watch-socket';
import { dispatchCanvas, useCodeCanvas } from '../../stores/code-canvas-runtime';

import { BUTTON } from './controls';

/** What the last change on disk did, as one sentence. */
export function describeChange(diff: GraphDiff, tookMs: number): string {
  const parts: string[] = [];
  const count = (value: number, noun: string): void => {
    if (value > 0) parts.push(`${formatCount(value)} ${noun}`);
  };
  count(diff.changed.length, 'changed');
  count(diff.added.length, 'added');
  count(diff.removed.length, 'removed');
  count(diff.moved.length, 'moved');
  const what = parts.length === 0 ? 'edges only' : parts.join(', ');
  return `Last change on disk: ${what}, redrawn in ${(tookMs / 1000).toFixed(1)} s`;
}

/**
 * The bottom bar: what the index holds, how many calls got no edge, what changed on disk
 * and was not looked at yet, whether the server is still being followed, and the button
 * that reads the whole project again.
 */
export const IndexStatusBar = () => {
  const index = useCodeCanvas((state) => state.index);
  const indexError = useCodeCanvas((state) => state.indexError);
  const commandError = useCodeCanvas((state) => state.commandError);
  const watch = useCodeCanvas((state) => state.watch);
  const lastChange = useCodeCanvas((state) => state.lastChange);
  const unseen = index?.unseenChanges ?? 0;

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

      {unseen > 0 && (
        <p className="flex items-center gap-2">
          <span className="font-semibold text-cc-redline">
            {formatCount(unseen)} {unseen === 1 ? 'change' : 'changes'} not looked at
          </span>
          <button
            type="button"
            className={BUTTON}
            title="Take the change marks off every block"
            onClick={() => {
              dispatchCanvas({ type: 'mark-seen', nodeId: null });
            }}
          >
            Mark all as seen
          </button>
        </p>
      )}

      <div className="ml-auto flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1">
        {watch === WATCH_STATE.OFFLINE ? (
          <span role="status" className="font-semibold text-cc-redline">
            Not following the files: the connection to the server is lost. Trying again.
          </span>
        ) : (
          <span
            className="text-cc-ink-2"
            title={
              lastChange
                ? lastChange.paths.join('\n')
                : 'The canvas is redrawn when a file of the project changes'
            }
          >
            {lastChange
              ? describeChange(lastChange.diff, lastChange.tookMs)
              : watch === WATCH_STATE.LIVE
                ? 'Following the files on disk'
                : ''}
          </span>
        )}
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
