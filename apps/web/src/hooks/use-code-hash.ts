import { useEffect } from 'react';

import { formatCodeHash, parseCodeHash } from '../lib/code-hash';
import { dispatchCanvas, getCodeCanvasStore } from '../stores/code-canvas-runtime';

/**
 * Starts the code canvas and keeps the open level, the selected block and the URL hash in
 * step. Opening a level adds a history entry, so the back button ascends; selecting a
 * block rewrites the current entry. Back, forward or a pasted link open that place.
 */
export const useCodeHash = (): void => {
  useEffect(() => {
    const store = getCodeCanvasStore();
    const start = parseCodeHash(window.location.hash);
    void store.getState().boot(start?.levelId, start?.selectId ?? undefined);

    const unsubscribe = store.subscribe((state, previous) => {
      if (state.levelId === null) return;
      const levelChanged = state.levelId !== previous.levelId;
      if (!levelChanged && state.selectedId === previous.selectedId) return;

      // While a level loads, the selection asked for with it is not set yet: keep it.
      const shown = parseCodeHash(window.location.hash);
      const loading = state.level?.container.id !== state.levelId;
      const selectId =
        loading && shown?.levelId === state.levelId ? shown.selectId : state.selectedId;
      if (shown?.levelId === state.levelId && shown.selectId === selectId) return;

      const hash = formatCodeHash(state.levelId, selectId);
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
        });
      } else if (state.level?.container.id !== state.levelId) {
        // A hash change fires two events. The first one opened the level, and the
        // selection travels with that command: there is nothing to select on yet.
        return;
      } else if (place.selectId !== state.selectedId) {
        dispatchCanvas({ type: 'select-node', nodeId: place.selectId });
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
