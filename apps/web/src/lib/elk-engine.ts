import ELK from 'elkjs/lib/elk-api';
// Vite bundles the elkjs worker script as a module worker of this app.
import ElkWorker from 'elkjs/lib/elk-worker.min.js?worker';

import type { LayoutEngine } from './level-layout';

/**
 * Creates the elkjs layout engine. The layout runs in a web worker, so a level with many
 * blocks does not freeze the canvas while it is arranged.
 * @returns The engine.
 */
export function createElkEngine(): LayoutEngine {
  return new ELK({ workerFactory: () => new ElkWorker() });
}
