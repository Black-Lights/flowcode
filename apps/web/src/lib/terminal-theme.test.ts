import { describe, expect, it } from 'vitest';

import { contrastRatio } from './code-theme';
import { ANSI, readTerminalTheme } from './terminal-theme';

const PAPER = { light: '#f1f4f9', dark: '#0e2746' } as const;

describe('terminal colours', () => {
  it('should keep every ANSI colour readable on the paper of its theme', () => {
    for (const theme of ['light', 'dark'] as const) {
      for (const [name, colour] of Object.entries(ANSI[theme])) {
        expect(contrastRatio(colour, PAPER[theme]), `${theme} ${name}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('should fall back to the token values when no canvas is on the page', () => {
    const theme = readTerminalTheme('dark', null);

    expect(theme.background).toBe('#0e2746');
    expect(theme.foreground).toBe('#e7eef9');
    expect(theme.cursor).toBe(theme.foreground);
    expect(theme.blue).toBe(ANSI.dark.blue);
    expect(readTerminalTheme('light', null).background).toBe('#f1f4f9');
  });
});
