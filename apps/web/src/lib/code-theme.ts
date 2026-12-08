/**
 * The theme of the code canvas: light, dark, or whatever the system asks for. The choice
 * is kept in local storage and written on `<html>` as `data-theme`; `index.html` applies
 * the stored value before the first paint.
 */

export const THEME_CHOICE = {
  SYSTEM: 'system',
  LIGHT: 'light',
  DARK: 'dark',
} as const;

export type ThemeChoice = (typeof THEME_CHOICE)[keyof typeof THEME_CHOICE];

/** The theme actually shown. */
export type ResolvedTheme = typeof THEME_CHOICE.LIGHT | typeof THEME_CHOICE.DARK;

export const THEME_STORAGE_KEY = 'flowcode.theme';

/** Where the last known server mode is kept, for the first paint of the next visit. */
export const MODE_STORAGE_KEY = 'flowcode.mode';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Reads the stored choice.
 * @returns The choice, or `system` when nothing valid is stored or storage is blocked.
 */
export function readThemeChoice(storage: Store | null): ThemeChoice {
  try {
    const stored = storage?.getItem(THEME_STORAGE_KEY);
    return stored === THEME_CHOICE.LIGHT || stored === THEME_CHOICE.DARK
      ? stored
      : THEME_CHOICE.SYSTEM;
  } catch {
    return THEME_CHOICE.SYSTEM;
  }
}

/**
 * Stores a choice and writes it on the root element. `system` removes both, so the
 * media query decides.
 */
export function applyThemeChoice(
  choice: ThemeChoice,
  root: Pick<HTMLElement, 'setAttribute' | 'removeAttribute'>,
  storage: Store | null,
): void {
  if (choice === THEME_CHOICE.SYSTEM) root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', choice);
  try {
    if (choice === THEME_CHOICE.SYSTEM) storage?.removeItem(THEME_STORAGE_KEY);
    else storage?.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // Storage can be blocked; the choice then lasts for this page only.
  }
}

/** The theme a choice shows, given what the system prefers. */
export function resolveTheme(choice: ThemeChoice, systemPrefersDark: boolean): ResolvedTheme {
  if (choice === THEME_CHOICE.SYSTEM) {
    return systemPrefersDark ? THEME_CHOICE.DARK : THEME_CHOICE.LIGHT;
  }
  return choice;
}

/**
 * WCAG 2 contrast ratio of two sRGB colours.
 * @param a - A colour as `#rrggbb`.
 * @param b - A colour as `#rrggbb`.
 * @returns The ratio, from 1 to 21.
 */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

function luminance(hex: string): number {
  const value = hex.replace('#', '');
  const channel = (offset: number): number => {
    const c = parseInt(value.slice(offset, offset + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}
