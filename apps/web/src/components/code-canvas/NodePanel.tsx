import { Suspense, lazy, useState } from 'react';

import type { CallStats, LevelNode } from '@flowcode/types';

import { usePersistentState } from '../../hooks/use-persistent-state';
import { NODE_KIND_WORD, formatCount, formatLocation } from '../../lib/code-node-style';
import type { ResolvedTheme } from '../../lib/code-theme';
import { useCodeCanvas } from '../../stores/code-canvas-runtime';
import { LOAD_STATE } from '../../stores/code-canvas-store';

import { NodeLinks } from './NodeLinks';
import { BUTTON } from './controls';

// Monaco is large: load it only when a node with code is first shown.
const CodePanel = lazy(() =>
  import('./CodePanel').then((module) => ({ default: module.CodePanel })),
);

const TAB = { CODE: 'code', OUTGOING: 'outgoing', INCOMING: 'incoming' } as const;
type Tab = (typeof TAB)[keyof typeof TAB];
const TABS: readonly Tab[] = Object.values(TAB);
const isTab = (value: unknown): value is Tab => TABS.includes(value as Tab);

interface NodePanelProps {
  readonly theme: ResolvedTheme;
}

/**
 * The side panel. It describes the node in focus (the selected block, or the open level's
 * own node when nothing is selected): its name and place, its call counts, its code, and
 * the edges that cross its boundary.
 */
export const NodePanel = ({ theme }: NodePanelProps) => {
  const focus = useCodeCanvas((state) => state.focus);
  const [tab, setTab] = usePersistentState<Tab>('flowcode.panelTab', TAB.CODE, isTab);

  if (!focus) {
    return <p className="p-4 text-cc-ink-2">The code of the open level appears here.</p>;
  }
  if (focus.load === LOAD_STATE.ERROR) {
    return (
      <p role="alert" className="p-4 text-cc-ink">
        <span className="font-semibold text-cc-redline">This node could not be read. </span>
        {focus.error}
      </p>
    );
  }
  const { details, source } = focus;
  if (!details) {
    return (
      <p role="status" className="p-4 text-cc-ink-2">
        Reading the node
      </p>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <NodeHeader node={details.node} calls={details.calls} />

      <div
        role="tablist"
        aria-label="About this node"
        className="flex shrink-0 border-b border-cc-rule"
      >
        <TabButton tab={TAB.CODE} current={tab} onSelect={setTab} label="Code" />
        <TabButton
          tab={TAB.OUTGOING}
          current={tab}
          onSelect={setTab}
          label={`Uses (${formatCount(details.outgoing.total)})`}
        />
        <TabButton
          tab={TAB.INCOMING}
          current={tab}
          onSelect={setTab}
          label={`Used by (${formatCount(details.incoming.total)})`}
        />
      </div>

      <div role="tabpanel" className="min-h-0 flex-1">
        {tab === TAB.CODE &&
          (source ? (
            <Suspense fallback={<p className="p-4 text-cc-ink-2">Loading the code view</p>}>
              <CodePanel source={source} theme={theme} />
            </Suspense>
          ) : (
            <p className="max-w-prose p-4 text-cc-ink-2">
              A {NODE_KIND_WORD[details.node.kind]} has no code of its own. Double-click a block to
              go inside it, or select a file, class or function to read it here.
            </p>
          ))}
        {tab === TAB.OUTGOING && (
          <NodeLinks
            links={details.outgoing}
            heading="Uses"
            emptyText="Nothing inside it calls, imports or extends code outside it."
          />
        )}
        {tab === TAB.INCOMING && (
          <NodeLinks
            links={details.incoming}
            heading="Used by"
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
  readonly node: LevelNode;
  readonly calls: CallStats | null;
}) => {
  const [copied, setCopied] = useState(false);
  const copyId = (): void => {
    void navigator.clipboard.writeText(node.id).then(() => {
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
      }, 1500);
    });
  };
  const place =
    node.kind === 'project'
      ? null
      : formatLocation(node.path, node.range?.startLine, node.range?.endLine);

  return (
    <div className="shrink-0 border-b border-cc-rule px-3 py-2.5">
      <h2 className="truncate font-cc-code text-[16px] font-semibold text-cc-ink">{node.label}</h2>
      <p className="mt-0.5 truncate text-cc-ink-2">
        {NODE_KIND_WORD[node.kind]}
        {place !== null && (
          <>
            {node.kind === 'folder' || node.kind === 'file' ? ' at ' : ' in '}
            <span className="font-cc-code">{place}</span>
          </>
        )}
      </p>

      <div className="mt-2 flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate font-cc-code text-cc-ink-2" title={node.id}>
          {node.id}
        </code>
        <button type="button" onClick={copyId} className={`${BUTTON} shrink-0`}>
          {copied ? 'Copied' : 'Copy ID'}
        </button>
      </div>

      {calls && calls.total > 0 && (
        <p className="mt-2 text-cc-ink-2">
          {formatCount(calls.total)} call sites: {formatCount(calls.resolved)} have an edge,{' '}
          <span className={calls.ambiguous > 0 ? 'font-semibold text-cc-redline' : ''}>
            {formatCount(calls.ambiguous)} are unresolved
          </span>{' '}
          and {formatCount(calls.unmatched)} go outside the project.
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
}) => {
  const active = tab === current;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={() => {
        onSelect(tab);
      }}
      // The open tab is the one whose ground continues into the panel below it.
      className={`-mb-px border border-b-0 px-3 py-1.5 ${
        active
          ? 'border-cc-rule bg-cc-sheet font-semibold text-cc-ink'
          : 'border-transparent text-cc-ink-2 hover:bg-cc-wash hover:text-cc-ink'
      }`}
    >
      {label}
    </button>
  );
};
