import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import { applyThemeChoice, contrastRatio, readThemeChoice, resolveTheme } from './code-theme';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    data,
  };
}

describe('theme choice', () => {
  it('should default to the system when nothing valid is stored', () => {
    expect(readThemeChoice(memoryStorage())).toBe('system');
    expect(readThemeChoice(memoryStorage({ 'flowcode.theme': 'sepia' }))).toBe('system');
    expect(readThemeChoice(null)).toBe('system');
    expect(readThemeChoice(memoryStorage({ 'flowcode.theme': 'dark' }))).toBe('dark');
  });

  it('should survive a storage that throws', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    const root = { setAttribute: vi.fn(), removeAttribute: vi.fn() };

    expect(readThemeChoice(blocked)).toBe('system');
    expect(() => {
      applyThemeChoice('dark', root, blocked);
    }).not.toThrow();
    expect(root.setAttribute).toHaveBeenCalledWith('data-theme', 'dark');
  });

  it('should write a choice on the root and store it, and clear both for system', () => {
    const storage = memoryStorage();
    const root = { setAttribute: vi.fn(), removeAttribute: vi.fn() };

    applyThemeChoice('light', root, storage);
    expect(root.setAttribute).toHaveBeenCalledWith('data-theme', 'light');
    expect(storage.data.get('flowcode.theme')).toBe('light');

    applyThemeChoice('system', root, storage);
    expect(root.removeAttribute).toHaveBeenCalledWith('data-theme');
    expect(storage.data.has('flowcode.theme')).toBe(false);
  });

  it('should resolve system from what the system prefers', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});

// ============================================================
//  The tokens themselves: every text and background pair is measured
// ============================================================

/** Reads the token blocks of the stylesheet: light is the first `.cc` rule, dark the last. */
function readTokens(): { light: Record<string, string>; dark: Record<string, string> } {
  const css = readFileSync(
    fileURLToPath(new URL('../styles/code-canvas.css', import.meta.url)),
    'utf8',
  );
  const tokensOf = (block: string): Record<string, string> =>
    Object.fromEntries(
      [...block.matchAll(/--cc-([a-z0-9-]+):\s*(#[0-9a-f]{6})/g)].map((match): [string, string] => [
        match[1] ?? '',
        match[2] ?? '',
      ]),
    );
  const light = /\n\.cc \{([^}]*)\}/.exec(css)?.[1] ?? '';
  const dark = /:root\[data-theme='dark'\] \.cc \{([^}]*)\}/.exec(css)?.[1] ?? '';
  return { light: tokensOf(light), dark: tokensOf(dark) };
}

describe('code canvas tokens', () => {
  const { light, dark } = readTokens();
  const TEXT = ['ink', 'ink-2', 'pencil', 'redline', 'literal', 'accent'];
  const GROUND = ['paper', 'sheet', 'block', 'terminal', 'wash'];

  it('should define the same tokens in both themes', () => {
    expect(Object.keys(light).sort()).toEqual(Object.keys(dark).sort());
    expect(Object.keys(light)).toEqual(expect.arrayContaining([...TEXT, ...GROUND, 'rule']));
  });

  it('should give the system-dark rule the same values as the chosen-dark rule', () => {
    const css = readFileSync(
      fileURLToPath(new URL('../styles/code-canvas.css', import.meta.url)),
      'utf8',
    );
    const system = /:root:not\(\[data-theme\]\) \.cc \{([^}]*)\}/.exec(css)?.[1] ?? '';
    for (const [name, value] of Object.entries(dark)) {
      expect(system).toContain(`--cc-${name}: ${value}`);
    }
  });

  it.each(['light', 'dark'] as const)(
    'should keep every text colour at 4.5 to 1 or more on every ground in %s',
    (theme) => {
      const tokens = theme === 'light' ? light : dark;
      for (const text of TEXT) {
        for (const ground of GROUND) {
          const ratio = contrastRatio(tokens[text] ?? '', tokens[ground] ?? '');
          expect(ratio, `${theme}: ${text} on ${ground}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    },
  );

  it.each(['light', 'dark'] as const)(
    'should keep outlines and rules visible against the paper in %s',
    (theme) => {
      const tokens = theme === 'light' ? light : dark;
      // WCAG asks 3 to 1 for the edges of controls and graphics.
      for (const ground of ['paper', 'block', 'wash']) {
        const ratio = contrastRatio(tokens['line'] ?? '', tokens[ground] ?? '');
        expect(ratio, `${theme}: line on ${ground}`).toBeGreaterThanOrEqual(3);
        const picked = contrastRatio(tokens['accent'] ?? '', tokens[ground] ?? '');
        expect(picked, `${theme}: accent on ${ground}`).toBeGreaterThanOrEqual(3);
      }
      expect(contrastRatio(tokens['pencil'] ?? '', tokens['paper'] ?? '')).toBeGreaterThanOrEqual(
        3,
      );
    },
  );
});

describe('contrastRatio', () => {
  it('should match the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBe(1);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
});

describe('the dark theme', () => {
  const { light, dark } = readTokens();
  const channels = (hex: string): number[] =>
    [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));

  it('should have no tint in any surface', () => {
    for (const name of ['paper', 'sheet', 'block', 'terminal', 'wash', 'rule']) {
      const [red, green, blue] = channels(dark[name] ?? '');
      expect([green, blue], `dark ${name}`).toEqual([red, red]);
    }
  });

  it('should step from the canvas to the panels to the blocks, each a little lighter', () => {
    const level = (name: string): number => channels(dark[name] ?? '')[0] ?? 0;
    expect(level('paper')).toBeLessThan(level('sheet'));
    expect(level('sheet')).toBeLessThan(level('block'));
    expect(level('block')).toBeLessThan(level('wash'));
    // Terminal and code panel are the same surface.
    expect(dark['terminal']).toBe(dark['sheet']);
  });

  it('should draw lines in light grey, not in the white of the text', () => {
    const [line] = channels(dark['line'] ?? '');
    const [ink] = channels(dark['ink'] ?? '');
    expect(line).toBeLessThan(ink ?? 0);
    expect(ink).toBeLessThan(255);
  });

  it('should leave the light theme as it was', () => {
    expect(light).toMatchObject({
      paper: '#f1f4f9',
      sheet: '#fbfcfe',
      ink: '#16245a',
      redline: '#b3261e',
    });
    // One dark blue for text, lines and the accent.
    expect(light['line']).toBe(light['ink']);
    expect(light['accent']).toBe(light['ink']);
    expect(light['block']).toBe(light['sheet']);
  });
});
