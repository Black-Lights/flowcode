import type { LevelNodeKind } from '@flowcode/types';

/**
 * The outline of a block. Its shape is its kind, taken from the notations programmers
 * already read:
 *
 * - folder: the UML package, a rectangle with a tab
 * - file: the UML artifact's sheet with a folded corner
 * - class: the UML class box, with a rule under the name compartment
 * - function and method: the flowchart "predefined process" (ISO 5807), a rectangle with
 *   a second vertical line inside each end, which stands for a routine defined elsewhere
 * - group: a frame in a long-dash, short-dash line, the way a circuit diagram marks parts
 *   that belong together without being one component. A group is made by the view and is
 *   not in the code, so its outline is the one that is not a solid line.
 *
 * The drawing uses a 248 by 96 box and stretches to its container; strokes keep their
 * width. Colours come from the stylesheet (`cc-block-outline`, `cc-block-detail`).
 */

const WIDTH = 248;
const HEIGHT = 96;
const R = WIDTH - 1;
const B = HEIGHT - 1;

/** Height of the folder tab and of the file's folded corner, in the 248 by 96 box. */
export const SHAPE_INSET = { FOLDER_TAB: 12, CLASS_RULE: 42 } as const;

interface ShapePaths {
  outline: string;
  detail?: string;
  /** Draw the outline as a boundary frame: long dash, short dash. */
  frame?: boolean;
}

const SHAPES: Record<LevelNodeKind, ShapePaths> = {
  project: { outline: `M 1 1 H ${String(R)} V ${String(B)} H 1 Z` },
  folder: {
    outline:
      `M 1 ${String(SHAPE_INSET.FOLDER_TAB)} V 1 H 84 L 94 ${String(SHAPE_INSET.FOLDER_TAB)} ` +
      `H ${String(R)} V ${String(B)} H 1 Z`,
  },
  file: {
    outline: `M 1 1 H ${String(R - 16)} L ${String(R)} 17 V ${String(B)} H 1 Z`,
    detail: `M ${String(R - 16)} 1 V 17 H ${String(R)}`,
  },
  class: {
    outline: `M 1 1 H ${String(R)} V ${String(B)} H 1 Z`,
    detail: `M 1 ${String(SHAPE_INSET.CLASS_RULE)} H ${String(R)}`,
  },
  function: {
    outline: `M 1 1 H ${String(R)} V ${String(B)} H 1 Z`,
    detail: `M 9 1 V ${String(B)} M ${String(R - 8)} 1 V ${String(B)}`,
  },
  method: {
    outline: `M 1 1 H ${String(R)} V ${String(B)} H 1 Z`,
    detail: `M 9 1 V ${String(B)} M ${String(R - 8)} 1 V ${String(B)}`,
  },
  group: { outline: `M 1 1 H ${String(R)} V ${String(B)} H 1 Z`, frame: true },
};

interface BlockShapeProps {
  readonly kind: LevelNodeKind;
  readonly className?: string;
}

export const BlockShape = ({ kind, className }: BlockShapeProps) => {
  const shape = SHAPES[kind];
  return (
    <svg
      aria-hidden
      className={className}
      viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
      preserveAspectRatio="none"
    >
      <path className="cc-block-outline" data-frame={shape.frame === true} d={shape.outline} />
      {shape.detail !== undefined && <path className="cc-block-detail" d={shape.detail} />}
    </svg>
  );
};
