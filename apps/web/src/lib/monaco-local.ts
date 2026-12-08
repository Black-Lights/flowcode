import { loader } from '@monaco-editor/react';
// Editor features (find, folding, selection) without any language service.
import 'monaco-editor/esm/vs/editor/editor.all.js';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js';
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution.js';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker.js?worker';

let configured = false;

/**
 * Makes the Monaco wrapper use the copy of Monaco bundled with this app. By default it
 * downloads Monaco from a CDN, which would fail offline and would run third-party script
 * in a page that shows the user's source code.
 */
export function configureLocalMonaco(): void {
  if (configured) return;
  configured = true;
  self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
  loader.config({ monaco });
}
