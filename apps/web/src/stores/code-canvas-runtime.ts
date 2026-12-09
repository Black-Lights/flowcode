import { useStore } from 'zustand';

import type { CanvasCommand } from '@flowcode/types';

import { createCodeApi } from '../lib/code-api';
import type { CodeApi } from '../lib/code-api';
import { createElkEngine } from '../lib/elk-engine';
import { computeLevelLayout } from '../lib/level-layout';
import type { LayoutEngine } from '../lib/level-layout';

import { createCodeCanvasStore } from './code-canvas-store';
import type { CodeCanvasActions, CodeCanvasState, CodeCanvasStore } from './code-canvas-store';

/**
 * The page's one store and one API client live on the page, not in this module. A dev
 * server can load a module under two addresses after a hot update, and each copy would
 * then make a store of its own: the shell would wait on one while the panels drew from
 * the other.
 */
const PAGE_KEY = Symbol.for('flowcode.code-canvas');

interface PageSingletons {
  store: CodeCanvasStore | null;
  api: CodeApi | null;
}

function page(): PageSingletons {
  const holder = globalThis as { [PAGE_KEY]?: PageSingletons };
  holder[PAGE_KEY] ??= { store: null, api: null };
  return holder[PAGE_KEY];
}

/** The API client of the page. The store and the search box share it. */
export function getCodeApi(): CodeApi {
  const singletons = page();
  singletons.api ??= createCodeApi();
  return singletons.api;
}

/**
 * The one code canvas store of the page, wired to the real API and to elkjs. It is
 * created on first use, so the hosted app never starts the layout worker.
 */
export function getCodeCanvasStore(): CodeCanvasStore {
  const singletons = page();
  if (singletons.store) return singletons.store;
  let engine: LayoutEngine | null = null;
  singletons.store = createCodeCanvasStore({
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
  return singletons.store;
}

/** Reads a slice of the code canvas state in a component. */
export function useCodeCanvas<T>(selector: (state: CodeCanvasState & CodeCanvasActions) => T): T {
  return useStore(getCodeCanvasStore(), selector);
}

/** Performs a canvas command. Failures land in `commandError`, so this never rejects. */
export function dispatchCanvas(command: CanvasCommand): void {
  void getCodeCanvasStore().getState().dispatch(command);
}
