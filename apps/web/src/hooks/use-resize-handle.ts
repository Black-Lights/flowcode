import { useCallback, useEffect, useRef, useState } from 'react';

// ============================================================
//  Types
// ============================================================

type ResizeDirection = 'horizontal' | 'vertical';

interface UseResizeHandleOptions {
  /** 'horizontal' resizes width (left/right sidebars), 'vertical' resizes height (bottom panel). */
  readonly direction: ResizeDirection;
  /** Initial size in pixels. */
  readonly initialSize: number;
  /** Minimum allowed size in pixels. */
  readonly minSize: number;
  /** Maximum allowed size in pixels. */
  readonly maxSize: number;
  /**
   * If true, dragging right (or down) *decreases* size — used for
   * right-side panels where the handle is on the left edge.
   */
  readonly inverted?: boolean;
  /** Called when the size changes (for persistence etc.). */
  readonly onSizeChange?: (size: number) => void;
}

interface UseResizeHandleReturn {
  /** Current size in pixels. */
  readonly size: number;
  /** Props to spread onto the resize handle element. */
  readonly handleProps: {
    readonly onMouseDown: (e: React.MouseEvent) => void;
    readonly role: string;
    readonly 'aria-orientation': 'horizontal' | 'vertical';
    readonly tabIndex: number;
  };
  /** Whether a drag is in progress. */
  readonly isDragging: boolean;
}

// ============================================================
//  Hook
// ============================================================

/**
 * Provides smooth drag-to-resize for a panel.
 *
 * Uses `mousemove` on `document` so the cursor can leave the handle
 * without breaking the drag. Applies `user-select: none` and a
 * global cursor override while dragging for polish.
 */
export const useResizeHandle = ({
  direction,
  initialSize,
  minSize,
  maxSize,
  inverted = false,
  onSizeChange,
}: UseResizeHandleOptions): UseResizeHandleReturn => {
  const [size, setSize] = useState(initialSize);
  const [isDragging, setIsDragging] = useState(false);

  // Refs to avoid stale closures in the document-level listeners
  const startPosRef = useRef(0);
  const startSizeRef = useRef(0);
  const sizeRef = useRef(initialSize);
  const onSizeChangeRef = useRef(onSizeChange);
  onSizeChangeRef.current = onSizeChange;

  const clamp = useCallback(
    (value: number): number => Math.min(maxSize, Math.max(minSize, value)),
    [minSize, maxSize],
  );

  // ---- Mouse handlers attached to `document` during drag ----

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      const delta =
        direction === 'horizontal'
          ? e.clientX - startPosRef.current
          : e.clientY - startPosRef.current;

      const newSize = clamp(inverted ? startSizeRef.current - delta : startSizeRef.current + delta);

      sizeRef.current = newSize;
      setSize(newSize);
    },
    [direction, inverted, clamp],
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);

    // Remove global overrides
    document.body.style.cursor = '';
    document.body.style.userSelect = '';

    // Notify parent of final size
    onSizeChangeRef.current?.(sizeRef.current);

    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
  }, [handleMouseMove]);

  // Attach / detach document listeners when dragging starts/stops
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      startPosRef.current = direction === 'horizontal' ? e.clientX : e.clientY;
      startSizeRef.current = sizeRef.current;
      setIsDragging(true);

      // Global cursor & disable text selection for smooth experience
      document.body.style.cursor = direction === 'horizontal' ? 'col-resize' : 'row-resize';
      document.body.style.userSelect = 'none';

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    },
    [direction, handleMouseMove, handleMouseUp],
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [handleMouseMove, handleMouseUp]);

  return {
    size,
    handleProps: {
      onMouseDown: handleMouseDown,
      role: 'separator',
      'aria-orientation': direction === 'horizontal' ? 'vertical' : 'horizontal',
      tabIndex: 0,
    },
    isDragging,
  };
};
