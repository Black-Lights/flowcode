import { useEffect } from 'react';

import { connectWatch } from '../lib/watch-socket';
import { getCodeCanvasStore } from '../stores/code-canvas-runtime';

/**
 * Keeps the canvas connected to the server's change stream for as long as it is shown, so
 * an edit made in the editor, in the terminal or by an agent redraws the open level.
 */
export const useWatch = (): void => {
  useEffect(() => {
    const store = getCodeCanvasStore();
    return connectWatch({
      onMessage: (message) => {
        void store.getState().receive(message);
      },
      onState: (state) => {
        store.getState().setWatch(state);
      },
    });
  }, []);
};
