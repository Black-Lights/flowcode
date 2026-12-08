import type { ResolvedTheme } from './code-theme';

/**
 * The colours of the built-in terminal. Its ground, text and cursor are the canvas's own
 * tokens, read from the stylesheet. The sixteen ANSI colours are the one place where the
 * canvas shows colours that are not its own: programs choose them, and a terminal that
 * drew them all as ink would hide what a test runner or a diff is saying. Each set is
 * picked to be readable on its ground: the stock ANSI blue, for one, cannot be read on
 * blueprint blue.
 */

/** The part of an xterm.js theme this module fills in. */
export interface TerminalTheme {
  background: string;
  foreground: string;
  cursor: string;
  cursorAccent: string;
  selectionBackground: string;
  black: string;
  red: string;
  green: string;
  yellow: string;
  blue: string;
  magenta: string;
  cyan: string;
  white: string;
  brightBlack: string;
  brightRed: string;
  brightGreen: string;
  brightYellow: string;
  brightBlue: string;
  brightMagenta: string;
  brightCyan: string;
  brightWhite: string;
}

type AnsiColours = Omit<
  TerminalTheme,
  'background' | 'foreground' | 'cursor' | 'cursorAccent' | 'selectionBackground'
>;

/** ANSI colours by theme. Every one is at 4.5 to 1 or better on that theme's paper. */
export const ANSI: Record<ResolvedTheme, AnsiColours> = {
  light: {
    black: '#16245a',
    red: '#b3261e',
    green: '#1d6b2f',
    yellow: '#7a4e00',
    blue: '#1f4fa8',
    magenta: '#7b2a8f',
    cyan: '#0b6470',
    white: '#5b6781',
    brightBlack: '#36456f',
    brightRed: '#9c1f18',
    brightGreen: '#175a27',
    brightYellow: '#694300',
    brightBlue: '#17408c',
    brightMagenta: '#692279',
    brightCyan: '#08545e',
    brightWhite: '#16245a',
  },
  dark: {
    black: '#9bb0cc',
    red: '#ffa294',
    green: '#9be29b',
    yellow: '#f2c879',
    blue: '#9cc4ff',
    magenta: '#dcb0ff',
    cyan: '#8fe0e6',
    white: '#c0d0e6',
    brightBlack: '#b4c5dc',
    brightRed: '#ffbdb2',
    brightGreen: '#b9efb9',
    brightYellow: '#f7dba3',
    brightBlue: '#bcd7ff',
    brightMagenta: '#e8c9ff',
    brightCyan: '#b3ecf0',
    brightWhite: '#e7eef9',
  },
};

/**
 * Builds the terminal theme for the canvas as it is shown now.
 * @param theme - The resolved theme, for the ANSI colours.
 * @param root - The canvas root, whose tokens give ground, text and selection.
 */
export function readTerminalTheme(
  theme: ResolvedTheme,
  root: Element | null = document.querySelector('.cc'),
): TerminalTheme {
  const style = root ? getComputedStyle(root) : null;
  const token = (name: string, fallback: string): string =>
    style?.getPropertyValue(`--cc-${name}`).trim() || fallback;
  const dark = theme === 'dark';
  const paper = token('paper', dark ? '#0e2746' : '#f1f4f9');
  const ink = token('ink', dark ? '#e7eef9' : '#16245a');
  return {
    background: paper,
    foreground: ink,
    cursor: ink,
    cursorAccent: paper,
    selectionBackground: token('wash', dark ? '#1c406d' : '#e4e9f2'),
    ...ANSI[theme],
  };
}
