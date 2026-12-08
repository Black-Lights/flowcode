import { useStore } from 'zustand';

import type { CanvasCommand } from '@flowcode/types';

import { createCodeApi } from '../lib/code-api';
import type { CodeApi } from '../lib/code-api';
import { createElkEngine } from '../lib/elk-engine';
import { computeLevelLayout } from '../lib/level-layout';
import type { LayoutEngine } from '../lib/level-layout';

import { createCodeCanvasStore } from './code-canvas-store';
import type { CodeCanvasActions, CodeCanvasState, CodeCanvasStore } from './code-canvas-store';

let store: CodeCanvasStore | null = null;
let api: CodeApi | null = null;

/** The API client of the page. The store and the search box share it. */
export function getCodeApi(): CodeApi {
  api ??= createCodeApi();
  return api;
}

/**
 * The one code canvas store of the page, wired to the real API and to elkjs. It is
 * created on first use, so the hosted app never starts the layout worker.
 */
export function getCodeCanvasStore(): CodeCanvasStore {
  if (store) return store;
  let engine: LayoutEngine | null = null;
  store = createCodeCanvasStore({
    api: getCodeApi(),
    layout: (view) => {
      engine ??= createElkEngine();
      return computeLevelLayout(view, engine);
    },
    sleep: (ms) =>
      new Promise((resolve) => {
        setTimeout(resolve, ms);
      }),
  });
  return store;
}

/** Reads a slice of the code canvas state in a component. */
export function useCodeCanvas<T>(selector: (state: CodeCanvasState & CodeCanvasActions) => T): T {
  return useStore(getCodeCanvasStore(), selector);
}

/** Performs a canvas command. Failures land in `commandError`, so this never rejects. */
export function dispatchCanvas(command: CanvasCommand): void {
  void getCodeCanvasStore().getState().dispatch(command);
}
