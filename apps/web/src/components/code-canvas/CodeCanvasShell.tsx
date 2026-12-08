import { ReactFlowProvider } from '@xyflow/react';

import { INDEX_STATE } from '@flowcode/types';

import { useCodeHash } from '../../hooks/use-code-hash';
import { useResizeHandle } from '../../hooks/use-resize-handle';
import { formatCount } from '../../lib/code-node-style';
import { GRID_LAYOUT_THRESHOLD, LAYOUT_MODE } from '../../lib/level-layout';
import { dispatchCanvas, useCodeCanvas } from '../../stores/code-canvas-runtime';

import { Breadcrumbs } from './Breadcrumbs';
import { IndexStatusBar } from './IndexStatusBar';
import { LevelCanvas } from './LevelCanvas';
import { NodePanel } from './NodePanel';

const PANEL_WIDTH = { INITIAL: 520, MIN: 320, MAX: 1100 } as const;

/**
 * The code canvas of local mode: the open project as a hierarchy of blocks.
 * Top bar with the breadcrumb, the canvas for one level, the side panel with the code,
 * and the index bar at the bottom.
 */
export const CodeCanvasShell = () => {
  useCodeHash();

  const index = useCodeCanvas((state) => state.index);
  const indexError = useCodeCanvas((state) => state.indexError);
  const level = useCodeCanvas((state) => state.level);
  const layoutMode = useCodeCanvas((state) => state.layoutMode);

  const { size: panelWidth, handleProps } = useResizeHandle({
    direction: 'horizontal',
    initialSize: PANEL_WIDTH.INITIAL,
    minSize: PANEL_WIDTH.MIN,
    maxSize: PANEL_WIDTH.MAX,
    inverted: true,
  });

  const waiting = level === null;

  return (
    <div className="flex h-screen flex-col bg-surface text-primary">
      <header className="flex h-10 shrink-0 items-center gap-3 border-b border-default bg-surface-secondary px-3">
        <span className="shrink-0 text-sm font-semibold text-accent-primary">FlowCode</span>
        {level ? (
          <Breadcrumbs crumbs={level.breadcrumbs} />
        ) : (
          <span className="text-sm text-secondary">{index?.rootName ?? ''}</span>
        )}
        {level && (
          <span className="ml-auto flex shrink-0 items-center gap-2 text-[11px] text-tertiary">
            <span>
              {formatCount(level.blocks.length)} blocks · {formatCount(level.edges.length)} edges
            </span>
            <LayoutBadge mode={layoutMode} />
            {layoutMode === LAYOUT_MODE.SAVED && (
              <button
                type="button"
                className="rounded border border-default px-2 py-0.5 text-secondary hover:bg-surface-tertiary"
                title="Forget where the blocks of this level were put and arrange them automatically"
                onClick={() => {
                  dispatchCanvas({ type: 'reset-layout', levelId: level.container.id });
                }}
              >
                Reset layout
              </button>
            )}
          </span>
        )}
      </header>

      <div className="flex min-h-0 flex-1">
        <main className="min-w-0 flex-1">
          {waiting ? (
            <Waiting
              text={
                indexError ??
                (index?.status === INDEX_STATE.FAILED
                  ? `The project could not be indexed: ${index.error ?? 'unknown error'}`
                  : `Indexing ${index?.rootName ?? 'the project'}…`)
              }
              failed={indexError !== null || index?.status === INDEX_STATE.FAILED}
            />
          ) : (
            <ReactFlowProvider>
              <LevelCanvas />
            </ReactFlowProvider>
          )}
        </main>
        <div
          {...handleProps}
          className="w-1 shrink-0 cursor-col-resize bg-default/60 hover:bg-accent-primary"
        />
        <aside
          style={{ width: panelWidth }}
          className="min-h-0 shrink-0 border-l border-default bg-surface"
        >
          <NodePanel />
        </aside>
      </div>

      <IndexStatusBar />
    </div>
  );
};

const LAYOUT_TEXT = {
  [LAYOUT_MODE.SAVED]: ['your layout', 'Every block of this level is where you put it.'],
  [LAYOUT_MODE.LAYERED]: [
    'auto layout',
    'Arranged in layers, callers to the left of what they call.',
  ],
  [LAYOUT_MODE.GRID]: [
    'grid layout',
    `Levels with more than ${String(GRID_LAYOUT_THRESHOLD)} blocks are arranged in rows, in source order.`,
  ],
} as const;

const LayoutBadge = ({ mode }: { readonly mode: keyof typeof LAYOUT_TEXT | null }) => {
  if (mode === null) return null;
  const [text, title] = LAYOUT_TEXT[mode];
  return (
    <span className="rounded bg-surface-tertiary px-1.5 py-0.5" title={title}>
      {text}
    </span>
  );
};

const Waiting = ({ text, failed }: { readonly text: string; readonly failed: boolean }) => (
  <div
    className={`flex h-full items-center justify-center bg-canvas px-8 text-center text-sm ${
      failed ? 'text-danger' : 'text-secondary'
    }`}
  >
    {text}
  </div>
);
