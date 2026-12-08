import { useEffect } from 'react';

import { formatCodeHash, parseCodeHash } from '../lib/code-hash';
import { dispatchCanvas, getCodeCanvasStore } from '../stores/code-canvas-runtime';
import { isDefaultViewMode } from '../stores/code-canvas-store';

/**
 * Starts the code canvas and keeps the open level, the selected block, the way the level
 * is shown and the URL hash in step. Opening a level adds a history entry, so the back
 * button ascends; selecting a block or changing the view rewrites the current entry.
 * Back, forward or a pasted link open that place.
 */
export const useCodeHash = (): void => {
  useEffect(() => {
    const store = getCodeCanvasStore();
    const start = parseCodeHash(window.location.hash);
    void store
      .getState()
      .boot(start?.levelId, start?.selectId ?? undefined, start?.view ?? undefined);

    const unsubscribe = store.subscribe((state, previous) => {
      if (state.levelId === null) return;
      const levelChanged = state.levelId !== previous.levelId;
      if (
        !levelChanged &&
        state.selectedId === previous.selectedId &&
        state.viewMode === previous.viewMode &&
        state.level === previous.level
      ) {
        return;
      }

      // While a level loads, the selection and view asked for with it are not set yet:
      // keep what the URL says.
      const shown = parseCodeHash(window.location.hash);
      const loading = state.level?.container.id !== state.levelId;
      const keep = loading && shown?.levelId === state.levelId;
      const selectId = keep ? shown.selectId : state.selectedId;
      const view = keep
        ? shown.view
        : state.level && !isDefaultViewMode(state.level, state.viewMode)
          ? state.viewMode
          : null;
      if (shown?.levelId === state.levelId && shown.selectId === selectId && shown.view === view) {
        return;
      }

      const hash = formatCodeHash(state.levelId, selectId, view);
      // The first level replaces the entry the page was opened with.
      if (levelChanged && previous.levelId !== null && shown?.levelId !== state.levelId) {
        window.history.pushState(null, '', hash);
      } else {
        window.history.replaceState(null, '', hash);
      }
    });

    const onNavigate = (): void => {
      const place = parseCodeHash(window.location.hash);
      if (place === null) return;
      const state = store.getState();
      if (place.levelId !== state.levelId) {
        dispatchCanvas({
          type: 'open-level',
          nodeId: place.levelId,
          ...(place.selectId === null ? {} : { select: place.selectId }),
          ...(place.view === null ? {} : { view: place.view }),
        });
      } else if (state.level?.container.id !== state.levelId) {
        // A hash change fires two events. The first one opened the level, and the
        // selection travels with that command: there is nothing to select on yet.
        return;
      } else {
        if (place.view !== null && place.view !== state.viewMode) {
          dispatchCanvas({ type: 'set-view', view: place.view });
        }
        if (place.selectId !== state.selectedId) {
          dispatchCanvas({ type: 'select-node', nodeId: place.selectId });
        }
      }
    };
    window.addEventListener('popstate', onNavigate);
    window.addEventListener('hashchange', onNavigate);

    return () => {
      unsubscribe();
      window.removeEventListener('popstate', onNavigate);
      window.removeEventListener('hashchange', onNavigate);
    };
  }, []);
};
