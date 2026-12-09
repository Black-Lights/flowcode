import { useEffect, useRef, useState } from 'react';

export interface ElementSize {
  readonly width: number;
  readonly height: number;
}

/**
 * The size of an element, kept current by a `ResizeObserver`.
 * @returns A ref for the element and its size, null until it is first measured.
 */
export const useElementSize = <T extends HTMLElement>(): [
  React.RefObject<T>,
  ElementSize | null,
] => {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<ElementSize | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const read = (): void => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      setSize((before) =>
        before?.width === width && before.height === height ? before : { width, height },
      );
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  return [ref, size];
};
