import { useRef, useState } from 'react';

import { SPLIT, fitSplit } from '../lib/terminal-dock';
import type { SplitLimits } from '../lib/terminal-dock';

interface UseSplitSizeOptions {
  /** The axis the bar moves along: `x` for a panel on the right, `y` for one below. */
  readonly axis: 'x' | 'y';
  /** The size the user last chose. */
  readonly stored: number;
  /** What the panel may be right now. They change with the window. */
  readonly limits: SplitLimits;
  /** Called with the new size when a drag ends or an arrow key is pressed. */
  readonly onCommit: (size: number) => void;
}

interface SplitHandleProps {
  readonly role: 'separator';
  readonly tabIndex: 0;
  readonly 'aria-orientation': 'horizontal' | 'vertical';
  readonly 'aria-valuenow': number;
  readonly 'aria-valuemin': number;
  readonly 'aria-valuemax': number;
  readonly onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
  readonly onPointerMove: (event: React.PointerEvent<HTMLElement>) => void;
  readonly onPointerUp: (event: React.PointerEvent<HTMLElement>) => void;
  readonly onPointerCancel: (event: React.PointerEvent<HTMLElement>) => void;
  readonly onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => void;
}

/**
 * The size of a panel that sits after its drag bar (below it, or on its right), with the
 * bar's handlers. The size shown is always inside the limits of the moment, so a panel
 * made tall on a large window does not cover the canvas on a small one, and a drag starts
 * from the size on screen.
 *
 * The bar captures the pointer, so the drag goes on over the terminal and the editor, and
 * it answers the arrow keys.
 */
export const useSplitSize = ({
  axis,
  stored,
  limits,
  onCommit,
}: UseSplitSizeOptions): { size: number; dragging: boolean; handleProps: SplitHandleProps } => {
  const [live, setLive] = useState<number | null>(null);
  const drag = useRef<{ start: number; size: number } | null>(null);
  const size = fitSplit(live ?? stored, limits);

  const at = (event: React.PointerEvent): number => (axis === 'x' ? event.clientX : event.clientY);

  const finish = (event: React.PointerEvent<HTMLElement>): void => {
    if (!drag.current) return;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    onCommit(size);
    setLive(null);
  };

  const growKeys = axis === 'x' ? ['ArrowLeft'] : ['ArrowUp'];
  const shrinkKeys = axis === 'x' ? ['ArrowRight'] : ['ArrowDown'];

  return {
    size,
    dragging: live !== null,
    handleProps: {
      role: 'separator',
      tabIndex: 0,
      // The bar between two areas side by side is a vertical line, and the reverse.
      'aria-orientation': axis === 'x' ? 'vertical' : 'horizontal',
      'aria-valuenow': Math.round(size),
      'aria-valuemin': Math.round(limits.min),
      'aria-valuemax': Number.isFinite(limits.max) ? Math.round(limits.max) : Math.round(size),
      onPointerDown: (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { start: at(event), size };
        setLive(size);
      },
      onPointerMove: (event) => {
        if (!drag.current) return;
        // The panel is after the bar: moving the bar towards the start makes it larger.
        setLive(fitSplit(drag.current.size - (at(event) - drag.current.start), limits));
      },
      onPointerUp: finish,
      onPointerCancel: finish,
      onKeyDown: (event) => {
        const step = growKeys.includes(event.key)
          ? SPLIT.KEY_STEP
          : shrinkKeys.includes(event.key)
            ? -SPLIT.KEY_STEP
            : 0;
        if (step === 0) return;
        event.preventDefault();
        onCommit(fitSplit(size + step, limits));
      },
    },
  };
};
