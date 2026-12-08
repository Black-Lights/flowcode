import { ReactFlowProvider } from '@xyflow/react';
import { useEffect, useState } from 'react';

import { INDEX_STATE, LEVEL_VIEW_MODE } from '@flowcode/types';

import { useCodeHash } from '../../hooks/use-code-hash';
import { useCodeTheme } from '../../hooks/use-code-theme';
import { useMediaQuery } from '../../hooks/use-media-query';
import { usePersistentState } from '../../hooks/use-persistent-state';
import { useResizeHandle } from '../../hooks/use-resize-handle';
import { useWatch } from '../../hooks/use-watch';
import { THEME_CHOICE } from '../../lib/code-theme';
import type { ThemeChoice } from '../../lib/code-theme';
import { useCodeCanvas } from '../../stores/code-canvas-runtime';

import { Breadcrumbs } from './Breadcrumbs';
import { IndexStatusBar } from './IndexStatusBar';
import { LevelBar } from './LevelBar';
import { LevelCanvas } from './LevelCanvas';
import { LevelList } from './LevelList';
import { NodePanel } from './NodePanel';
import { SearchDialog } from './SearchDialog';
import { BUTTON } from './controls';

const PANEL_WIDTH = { INITIAL: 560, MIN: 340, MAX: 1200 } as const;

/** From this width up the side panel sits beside the canvas; below it, under the canvas. */
const WIDE_QUERY = '(min-width: 1024px)';

const isPanelWidth = (value: unknown): value is number =>
  typeof value === 'number' && value >= PANEL_WIDTH.MIN && value <= PANEL_WIDTH.MAX;

/** Apple keyboards have no Ctrl+K habit: the search opens with the command key there. */
const IS_APPLE = /Mac|iPhone|iPad/.test(navigator.userAgent);
const SEARCH_KEYS = IS_APPLE ? 'Cmd K' : 'Ctrl K';

/**
 * The code canvas of local mode: the open project as a hierarchy of blocks.
 * A bar with the open level's path and the search, a bar for the open level (filter and
 * view), the canvas or the list for that level, the side panel with the code, and the
 * index bar at the bottom.
 */
export const CodeCanvasShell = () => {
  useCodeHash();
  useWatch();
  const { choice, resolved, setChoice } = useCodeTheme();

  const index = useCodeCanvas((state) => state.index);
  const indexError = useCodeCanvas((state) => state.indexError);
  const level = useCodeCanvas((state) => state.level);
  const viewMode = useCodeCanvas((state) => state.viewMode);

  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        // The browser uses this key for its own address bar search.
        event.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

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
          <button
            type="button"
            className={`${BUTTON} flex items-center gap-2`}
            title="Find a file, class or function anywhere in the project"
            disabled={!level}
            onClick={() => {
              setSearching(true);
            }}
          >
            Search
            <kbd className="font-cc-ui text-cc-ink-2">{SEARCH_KEYS}</kbd>
          </button>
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
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <LevelBar />
          {level ? (
            <div className="min-h-0 flex-1">
              {viewMode === LEVEL_VIEW_MODE.LIST ? (
                <LevelList />
              ) : (
                <ReactFlowProvider>
                  <LevelCanvas />
                </ReactFlowProvider>
              )}
            </div>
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
      <SearchDialog
        open={searching}
        onClose={() => {
          setSearching(false);
        }}
      />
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
