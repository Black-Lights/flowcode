import { useEffect } from 'react';

import { formatCodeHash, parseCodeHash } from '../lib/code-hash';
import { dispatchCanvas, getCodeCanvasStore } from '../stores/code-canvas-runtime';

/**
 * Starts the code canvas and keeps the open level and the URL hash in step:
 * opening a level writes the hash, and back, forward or a pasted link opens that level.
 */
export const useCodeHash = (): void => {
  useEffect(() => {
    const store = getCodeCanvasStore();
    void store.getState().boot(parseCodeHash(window.location.hash) ?? undefined);

    const unsubscribe = store.subscribe((state, previous) => {
      if (state.levelId === null || state.levelId === previous.levelId) return;
      if (parseCodeHash(window.location.hash) === state.levelId) return;
      const hash = formatCodeHash(state.levelId);
      // The first level replaces the entry the page was opened with; later ones add to
      // the history so the back button ascends.
      if (previous.levelId === null) window.history.replaceState(null, '', hash);
      else window.history.pushState(null, '', hash);
    });

    const onNavigate = (): void => {
      const nodeId = parseCodeHash(window.location.hash);
      if (nodeId !== null && nodeId !== store.getState().levelId) {
        dispatchCanvas({ type: 'open-level', nodeId });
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
