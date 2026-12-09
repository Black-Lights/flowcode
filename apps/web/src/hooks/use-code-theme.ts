import { useCallback, useEffect, useState } from 'react';

import { applyThemeChoice, readThemeChoice, resolveTheme } from '../lib/code-theme';
import type { ResolvedTheme, ThemeChoice } from '../lib/code-theme';

const DARK_QUERY = '(prefers-color-scheme: dark)';

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

interface CodeTheme {
  /** What the user chose: light, dark or system. */
  readonly choice: ThemeChoice;
  /** The theme on screen now. */
  readonly resolved: ResolvedTheme;
  readonly setChoice: (choice: ThemeChoice) => void;
}

/**
 * The theme of the code canvas. Follows the system until the user chooses, and follows
 * the system again when it changes while "system" is chosen.
 */
export const useCodeTheme = (): CodeTheme => {
  const [choice, setChoiceState] = useState<ThemeChoice>(() => readThemeChoice(storage()));
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(DARK_QUERY).matches);

  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY);
    const onChange = (event: MediaQueryListEvent): void => {
      setSystemDark(event.matches);
    };
    media.addEventListener('change', onChange);
    return () => {
      media.removeEventListener('change', onChange);
    };
  }, []);

  // The page is given its theme before the first paint (index.html). Say it again when
  // the canvas mounts, so that what the control shows and what the page wears agree even
  // if the stored choice changed while another view was open.
  useEffect(() => {
    applyThemeChoice(choice, document.documentElement, storage());
    // Only on mount: later changes go through `setChoice`.
  }, []);

  const setChoice = useCallback((next: ThemeChoice) => {
    applyThemeChoice(next, document.documentElement, storage());
    setChoiceState(next);
  }, []);

  return { choice, resolved: resolveTheme(choice, systemDark), setChoice };
};
