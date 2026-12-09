import { loader } from '@monaco-editor/react';
// Editor features (find, folding, selection) without any language service.
import 'monaco-editor/esm/vs/editor/editor.all.js';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js';
import 'monaco-editor/esm/vs/basic-languages/css/css.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/html/html.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/typescript/typescript.contribution.js';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker.js?worker';

import type { ResolvedTheme } from './code-theme';

/**
 * Makes the Monaco wrapper use the copy of Monaco bundled with this app. By default it
 * downloads Monaco from a CDN, which would fail offline and would run third-party script
 * in a page that shows the user's source code.
 */
self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });

/** The key that saves the file in the editor: Ctrl+S, or Cmd+S on a Mac. */
export const SAVE_KEYBINDING = monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS;

/** Names of the editor themes that follow the code canvas. */
export const CODE_THEME_NAME: Record<ResolvedTheme, string> = {
  light: 'flowcode-whiteprint',
  dark: 'flowcode-graphite',
};

/** Canvas tokens the editor themes are built from. */
const TOKEN_NAMES = ['sheet', 'wash', 'rule', 'ink', 'ink-2', 'pencil', 'literal'] as const;
type TokenName = (typeof TOKEN_NAMES)[number];

/**
 * Reads the canvas tokens as the page shows them now. The stylesheet decides which values
 * apply (the chosen theme, or the system's), so they are read from the canvas itself and
 * never repeated here.
 * @returns The tokens, or null when no canvas is on the page yet.
 */
function readTokens(): Record<TokenName, string> | null {
  const root = document.querySelector('.cc');
  if (!root) return null;
  const style = getComputedStyle(root);
  return Object.fromEntries(
    TOKEN_NAMES.map((name) => [name, style.getPropertyValue(`--cc-${name}`).trim()]),
  ) as Record<TokenName, string>;
}

/** The font stack of code on the canvas, so the editor uses the same one. */
export function readCodeFont(): string {
  const root = document.querySelector('.cc');
  const font = root ? getComputedStyle(root).getPropertyValue('--cc-font-code').trim() : '';
  return font === '' ? 'Consolas, monospace' : font;
}

/**
 * Defines the editor theme of the theme the canvas shows now, from the canvas tokens: ink
 * for code, bold ink for keywords, pencil for comments and the literal colour for strings
 * and numbers. Call it before an editor is created and again whenever the theme changes:
 * the tokens of a theme can only be read while the page shows that theme. Defining the
 * theme an editor already uses redraws that editor.
 * @param theme - The theme the canvas shows now.
 */
export function defineCodeTheme(theme: ResolvedTheme): void {
  const t = readTokens();
  if (t) {
    // Monaco takes token colours without the leading "#".
    const bare = (hex: string): string => hex.replace('#', '');
    monaco.editor.defineTheme(CODE_THEME_NAME[theme], {
      base: theme === 'dark' ? 'vs-dark' : 'vs',
      inherit: false,
      rules: [
        { token: '', foreground: bare(t.ink) },
        { token: 'comment', foreground: bare(t.pencil) },
        { token: 'string', foreground: bare(t.literal) },
        { token: 'number', foreground: bare(t.literal) },
        { token: 'keyword', foreground: bare(t.ink), fontStyle: 'bold' },
        { token: 'type', foreground: bare(t['ink-2']) },
        { token: 'delimiter', foreground: bare(t['ink-2']) },
      ],
      colors: {
        'editor.background': t.sheet,
        'editor.foreground': t.ink,
        'editorLineNumber.foreground': t.pencil,
        'editorLineNumber.activeForeground': t.ink,
        'editor.selectionBackground': t.wash,
        'editor.inactiveSelectionBackground': t.wash,
        'editorCursor.foreground': t.ink,
        'editorWidget.background': t.sheet,
        'editorWidget.border': t.rule,
        'scrollbarSlider.background': `${t.pencil}55`,
        'scrollbarSlider.hoverBackground': `${t.pencil}88`,
        'scrollbarSlider.activeBackground': `${t.pencil}aa`,
        'editorOverviewRuler.border': t.sheet,
      },
    });
  }
}
