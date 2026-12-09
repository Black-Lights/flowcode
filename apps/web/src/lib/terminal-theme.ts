import type { ResolvedTheme } from './code-theme';

/**
 * The colours of the built-in terminal. Its ground, text and cursor are the canvas's own
 * tokens, read from the stylesheet. The sixteen ANSI colours are the one place where the
 * canvas shows colours that are not its own: programs choose them, and a terminal that
 * drew them all as ink would hide what a test runner or a diff is saying. Each set is
 * picked to be readable on its ground: the stock ANSI blue, for one, cannot be read on
 * a dark ground.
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

/**
 * The ground of the terminal when no canvas is on the page to read it from: the paper in
 * the light theme, the panel surface in the dark one, where terminal and code panel are
 * the same grey.
 */
export const TERMINAL_GROUND: Record<ResolvedTheme, string> = {
  light: '#f1f4f9',
  dark: '#1e1e1e',
};

/** ANSI colours by theme. Every one is at 4.5 to 1 or better on that theme's terminal ground. */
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
  // Muted on neutral grey: enough hue to tell a diff's red from its green, not enough to
  // make the terminal the loudest thing on the page.
  dark: {
    black: '#9e9e9e',
    red: '#f28b82',
    green: '#9ccc9c',
    yellow: '#d6c184',
    blue: '#8fb4e8',
    magenta: '#c7a6e0',
    cyan: '#88cdd2',
    white: '#b8b8b8',
    brightBlack: '#b0b0b0',
    brightRed: '#f6a8a1',
    brightGreen: '#b5dab5',
    brightYellow: '#e3d3a3',
    brightBlue: '#adc8ee',
    brightMagenta: '#d8bfea',
    brightCyan: '#a8dbdf',
    brightWhite: '#ebebeb',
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
  const ground = token('terminal', TERMINAL_GROUND[theme]);
  const ink = token('ink', dark ? '#ebebeb' : '#16245a');
  return {
    background: ground,
    foreground: ink,
    cursor: ink,
    cursorAccent: ground,
    selectionBackground: token('wash', dark ? '#323232' : '#e4e9f2'),
    ...ANSI[theme],
  };
}
