import { useCallback, useState } from 'react';

/**
 * State that survives a refresh, kept in local storage as JSON. A stored value that does
 * not pass `isValid`, or a blocked storage, gives the initial value.
 * @param key - The storage key.
 * @param initial - The value when nothing valid is stored.
 * @param isValid - Checks a parsed stored value.
 */
export const usePersistentState = <T>(
  key: string,
  initial: T,
  isValid: (value: unknown) => value is T,
): [T, (value: T) => void] => {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return initial;
      const parsed: unknown = JSON.parse(raw);
      return isValid(parsed) ? parsed : initial;
    } catch {
      return initial;
    }
  });

  const set = useCallback(
    (next: T) => {
      setValue(next);
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Storage can be blocked; the value then lasts for this page only.
      }
    },
    [key],
  );

  return [value, set];
};
