import { ReactFlowProvider } from '@xyflow/react';

import { INDEX_STATE } from '@flowcode/types';

import { useCodeHash } from '../../hooks/use-code-hash';
import { useCodeTheme } from '../../hooks/use-code-theme';
import { useMediaQuery } from '../../hooks/use-media-query';
import { usePersistentState } from '../../hooks/use-persistent-state';
import { useResizeHandle } from '../../hooks/use-resize-handle';
import { formatCount } from '../../lib/code-node-style';
import { THEME_CHOICE } from '../../lib/code-theme';
import type { ThemeChoice } from '../../lib/code-theme';
import { GRID_LAYOUT_THRESHOLD, LAYOUT_MODE } from '../../lib/level-layout';
import type { LayoutMode } from '../../lib/level-layout';
import { dispatchCanvas, useCodeCanvas } from '../../stores/code-canvas-runtime';

import { Breadcrumbs } from './Breadcrumbs';
import { IndexStatusBar } from './IndexStatusBar';
import { LevelCanvas } from './LevelCanvas';
import { NodePanel } from './NodePanel';
import { BUTTON } from './controls';

const PANEL_WIDTH = { INITIAL: 560, MIN: 340, MAX: 1200 } as const;

/** From this width up the side panel sits beside the canvas; below it, under the canvas. */
const WIDE_QUERY = '(min-width: 1024px)';

const isPanelWidth = (value: unknown): value is number =>
  typeof value === 'number' && value >= PANEL_WIDTH.MIN && value <= PANEL_WIDTH.MAX;

/** How the blocks of the open level were placed, as the end of a sentence. */
const LAYOUT_TEXT: Record<LayoutMode, string> = {
  [LAYOUT_MODE.SAVED]: 'placed by you',
  [LAYOUT_MODE.LAYERED]: 'laid out in layers',
  [LAYOUT_MODE.GRID]: `on a grid, as levels over ${String(GRID_LAYOUT_THRESHOLD)} blocks are`,
};

/**
 * The code canvas of local mode: the open project as a hierarchy of blocks.
 * A bar with the open level's path, the canvas for that level, the side panel with the
 * code, and the index bar at the bottom.
 */
export const CodeCanvasShell = () => {
  useCodeHash();
  const { choice, resolved, setChoice } = useCodeTheme();

  const index = useCodeCanvas((state) => state.index);
  const indexError = useCodeCanvas((state) => state.indexError);
  const level = useCodeCanvas((state) => state.level);
  const layoutMode = useCodeCanvas((state) => state.layoutMode);

  const wide = useMediaQuery(WIDE_QUERY);
  const [storedWidth, storeWidth] = usePersistentState(
    'flowcode.panelWidth',
    PANEL_WIDTH.INITIAL,
    isPanelWidth,
  );
  const { size: panelWidth, handleProps } = useResizeHandle({
    direction: 'horizontal',
    initialSize: storedWidth,
    minSize: PANEL_WIDTH.MIN,
    maxSize: PANEL_WIDTH.MAX,
    inverted: true,
    onSizeChange: storeWidth,
  });

  const failed = indexError !== null || index?.status === INDEX_STATE.FAILED;

  return (
    <div className="cc flex h-dvh flex-col">
      <header className="flex min-h-11 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-cc-rule bg-cc-sheet px-3 py-1.5">
        <h1 className="shrink-0 text-[14px] font-semibold text-cc-ink">FlowCode</h1>
        {level ? (
          <Breadcrumbs crumbs={level.breadcrumbs} />
        ) : (
          <span className="font-cc-code text-cc-ink-2">{index?.rootName ?? ''}</span>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-3">
          {level && layoutMode !== null && (
            <p className="text-cc-ink-2">
              {formatCount(level.blocks.length)} {level.blocks.length === 1 ? 'block' : 'blocks'}{' '}
              and {formatCount(level.edges.length)} {level.edges.length === 1 ? 'edge' : 'edges'},{' '}
              {LAYOUT_TEXT[layoutMode]}
            </p>
          )}
          {level && layoutMode === LAYOUT_MODE.SAVED && (
            <button
              type="button"
              className={BUTTON}
              title="Forget where the blocks of this level were put and arrange them automatically"
              onClick={() => {
                dispatchCanvas({ type: 'reset-layout', levelId: level.container.id });
              }}
            >
              Reset layout
            </button>
          )}
          <label className="flex items-center gap-1.5 text-cc-ink-2">
            Theme
            <select
              value={choice}
              onChange={(event) => {
                setChoice(event.target.value as ThemeChoice);
              }}
              className="rounded-[2px] border border-cc-ink bg-cc-sheet px-1 py-0.5 text-cc-ink"
            >
              <option value={THEME_CHOICE.SYSTEM}>System</option>
              <option value={THEME_CHOICE.LIGHT}>Light</option>
              <option value={THEME_CHOICE.DARK}>Dark</option>
            </select>
          </label>
        </div>
      </header>

      <div className={`flex min-h-0 flex-1 ${wide ? 'flex-row' : 'flex-col'}`}>
        <main className="min-h-0 min-w-0 flex-1">
          {level ? (
            <ReactFlowProvider>
              <LevelCanvas />
            </ReactFlowProvider>
          ) : (
            <Waiting
              failed={failed}
              text={
                indexError ??
                (index?.status === INDEX_STATE.FAILED
                  ? `The project could not be indexed. ${index.error ?? ''}`
                  : `Indexing ${index?.rootName ?? 'the project'}. The canvas opens when it is done.`)
              }
            />
          )}
        </main>
        {wide && (
          <div
            {...handleProps}
            aria-label="Resize the side panel"
            className="w-1.5 shrink-0 cursor-col-resize border-l border-cc-rule bg-cc-sheet hover:bg-cc-wash"
          />
        )}
        <aside
          aria-label="Node in focus"
          style={wide ? { width: panelWidth } : undefined}
          className={`min-h-0 shrink-0 bg-cc-sheet ${wide ? '' : 'h-[46%] border-t border-cc-rule'}`}
        >
          <NodePanel theme={resolved} />
        </aside>
      </div>

      <IndexStatusBar />
    </div>
  );
};

const Waiting = ({ text, failed }: { readonly text: string; readonly failed: boolean }) => (
  <p
    role={failed ? 'alert' : 'status'}
    className={`flex h-full items-center justify-center px-8 text-center ${
      failed ? 'font-semibold text-cc-redline' : 'text-cc-ink-2'
    }`}
  >
    {text}
  </p>
);
