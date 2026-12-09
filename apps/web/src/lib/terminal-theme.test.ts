import { describe, expect, it } from 'vitest';

import { contrastRatio } from './code-theme';
import { ANSI, TERMINAL_GROUND, readTerminalTheme } from './terminal-theme';

describe('terminal colours', () => {
  it('should keep every ANSI colour readable on the terminal ground of its theme', () => {
    for (const theme of ['light', 'dark'] as const) {
      for (const [name, colour] of Object.entries(ANSI[theme])) {
        expect(
          contrastRatio(colour, TERMINAL_GROUND[theme]),
          `${theme} ${name}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('should fall back to the token values when no canvas is on the page', () => {
    const theme = readTerminalTheme('dark', null);

    expect(theme.background).toBe('#1e1e1e');
    expect(theme.foreground).toBe('#ebebeb');
    expect(theme.cursor).toBe(theme.foreground);
    expect(theme.blue).toBe(ANSI.dark.blue);
    expect(readTerminalTheme('light', null).background).toBe('#f1f4f9');
  });
});
