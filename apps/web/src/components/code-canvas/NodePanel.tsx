import { Suspense, lazy, useState } from 'react';

import type { CallStats, CodeNode } from '@flowcode/types';

import { NODE_KIND_STYLE, formatCount } from '../../lib/code-node-style';
import { useCodeCanvas } from '../../stores/code-canvas-runtime';
import { LOAD_STATE } from '../../stores/code-canvas-store';

import { NodeLinks } from './NodeLinks';

// Monaco is large: load it only when a node with code is first shown.
const CodePanel = lazy(() =>
  import('./CodePanel').then((module) => ({ default: module.CodePanel })),
);

const TAB = { CODE: 'code', OUTGOING: 'outgoing', INCOMING: 'incoming' } as const;
type Tab = (typeof TAB)[keyof typeof TAB];

/**
 * The side panel. It describes the node in focus (the selected block, or the open level's
 * own node when nothing is selected): its ID, its call counts, its code, and the edges
 * that cross its boundary.
 */
export const NodePanel = () => {
  const focus = useCodeCanvas((state) => state.focus);
  const [tab, setTab] = useState<Tab>(TAB.CODE);

  if (!focus) {
    return <p className="p-4 text-xs text-tertiary">Open a project to see its code here.</p>;
  }
  if (focus.load === LOAD_STATE.ERROR) {
    return <p className="p-4 text-xs text-danger">{focus.error}</p>;
  }
  const { details, source } = focus;
  if (!details) {
    return <p className="p-4 text-xs text-tertiary">Loading…</p>;
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <NodeHeader node={details.node} calls={details.calls} />

      <div role="tablist" className="flex shrink-0 border-b border-default text-xs">
        <TabButton tab={TAB.CODE} current={tab} onSelect={setTab} label="Code" />
        <TabButton
          tab={TAB.OUTGOING}
          current={tab}
          onSelect={setTab}
          label={`Uses ${formatCount(details.outgoing.total)}`}
        />
        <TabButton
          tab={TAB.INCOMING}
          current={tab}
          onSelect={setTab}
          label={`Used by ${formatCount(details.incoming.total)}`}
        />
      </div>

      <div className="min-h-0 flex-1">
        {tab === TAB.CODE &&
          (source ? (
            <Suspense fallback={<p className="p-4 text-xs text-tertiary">Loading the editor…</p>}>
              <CodePanel source={source} />
            </Suspense>
          ) : (
            <p className="p-4 text-xs leading-relaxed text-tertiary">
              A {NODE_KIND_STYLE[details.node.kind].label} has no code of its own. Double-click a
              block to go inside it, or select a file, class or function to read it here.
            </p>
          ))}
        {tab === TAB.OUTGOING && (
          <NodeLinks
            links={details.outgoing}
            emptyText="Nothing inside it calls, imports or extends code outside it."
          />
        )}
        {tab === TAB.INCOMING && (
          <NodeLinks
            links={details.incoming}
            emptyText="No code outside it calls, imports or extends it."
          />
        )}
      </div>
    </div>
  );
};

// ============================================================
//  Parts
// ============================================================

const NodeHeader = ({
  node,
  calls,
}: {
  readonly node: CodeNode;
  readonly calls: CallStats | null;
}) => {
  const style = NODE_KIND_STYLE[node.kind];
  const [copied, setCopied] = useState(false);
  const copyId = (): void => {
    void navigator.clipboard.writeText(node.id).then(() => {
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
      }, 1200);
    });
  };

  return (
    <div className="shrink-0 border-b border-default px-3 py-2">
      <div className="flex items-baseline gap-2">
        <span
          className="text-[10px] font-semibold uppercase tracking-wide"
          style={{ color: style.color }}
        >
          {style.label}
        </span>
        <span className="truncate font-mono text-sm font-semibold text-primary">{node.label}</span>
        {node.range && (
          <span className="shrink-0 text-[11px] text-tertiary">
            L{node.range.startLine}–{node.range.endLine}
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={copyId}
        title="Copy the node ID"
        className="mt-1 block w-full truncate rounded bg-surface-tertiary/60 px-1.5 py-0.5 text-left font-mono text-[11px] text-secondary hover:bg-surface-tertiary"
      >
        {copied ? 'Copied' : node.id}
      </button>
      {calls && calls.total > 0 && (
        <p className="mt-1.5 text-[11px] text-tertiary">
          {formatCount(calls.total)} call sites: {formatCount(calls.resolved)} with an edge,{' '}
          <span className={calls.ambiguous > 0 ? 'font-semibold text-warning' : ''}>
            {formatCount(calls.ambiguous)} unresolved
          </span>
          , {formatCount(calls.unmatched)} outside the project
        </p>
      )}
    </div>
  );
};

const TabButton = ({
  tab,
  current,
  onSelect,
  label,
}: {
  readonly tab: Tab;
  readonly current: Tab;
  readonly onSelect: (tab: Tab) => void;
  readonly label: string;
}) => (
  <button
    type="button"
    role="tab"
    aria-selected={tab === current}
    onClick={() => {
      onSelect(tab);
    }}
    className={`px-3 py-1.5 ${
      tab === current
        ? 'border-b-2 border-accent-primary text-primary'
        : 'border-b-2 border-transparent text-secondary hover:text-primary'
    }`}
  >
    {label}
  </button>
);
