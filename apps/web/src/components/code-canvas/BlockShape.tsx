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
 * - variable: the flowchart "internal storage" symbol, a rectangle with one line inside
 *   its left edge and one under its top edge, which stands for data held in memory. It is
 *   drawn lower and in a thinner line than a function: a variable is a thing code reads,
 *   and a level usually has more of them than a reader wants to look at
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

/** Where the lower outline of a variable sits in the 248 by 96 box. */
export const VARIABLE_BOX = { TOP: 20, BOTTOM: 76, RULE: 28 } as const;

interface ShapePaths {
  outline: string;
  detail?: string;
  /** Draw the outline as a boundary frame: long dash, short dash. */
  frame?: boolean;
  /** Draw in a thinner line: a block that should not compete with the others. */
  light?: boolean;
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
  variable: {
    outline:
      `M 1 ${String(VARIABLE_BOX.TOP)} H ${String(R)} V ${String(VARIABLE_BOX.BOTTOM)} ` + `H 1 Z`,
    detail:
      `M 9 ${String(VARIABLE_BOX.TOP)} V ${String(VARIABLE_BOX.BOTTOM)} ` +
      `M 1 ${String(VARIABLE_BOX.RULE)} H ${String(R)}`,
    light: true,
  },
  group: { outline: `M 1 1 H ${String(R)} V ${String(B)} H 1 Z`, frame: true },
};

/**
 * A closed line of small arcs round a box: the revision cloud a draughtsman draws round
 * the part of a drawing that changed since the last issue.
 * @param width - Width of the box the cloud goes round.
 * @param height - Height of that box.
 * @param bump - About how long one arc is.
 * @returns An SVG path that starts at the box's top left corner.
 */
export function cloudPath(width: number, height: number, bump = 14): string {
  const side = (length: number, dx: number, dy: number): string => {
    const count = Math.max(2, Math.round(length / bump));
    const step = length / count;
    const radius = (step * 0.62).toFixed(2);
    const arc = `a ${radius} ${radius} 0 0 1 ${(dx * step).toFixed(2)} ${(dy * step).toFixed(2)}`;
    return Array.from({ length: count }, () => arc).join(' ');
  };
  return `M 0 0 ${side(width, 1, 0)} ${side(height, 0, 1)} ${side(width, -1, 0)} ${side(height, 0, -1)} Z`;
}

/** Room the cloud needs outside the block on every side. */
const CLOUD_MARGIN = 8;

/**
 * The mark of a block that holds code changed on disk and not looked at since. It is
 * drawn round the block, outside its outline, so the outline still says the kind.
 */
export const RevisionCloud = () => (
  <svg
    aria-hidden
    className="pointer-events-none absolute overflow-visible"
    style={{ left: -CLOUD_MARGIN, top: -CLOUD_MARGIN }}
    width={WIDTH + CLOUD_MARGIN * 2}
    height={HEIGHT + CLOUD_MARGIN * 2}
  >
    <path
      className="cc-revision"
      transform={`translate(${String(CLOUD_MARGIN - 3)} ${String(CLOUD_MARGIN - 3)})`}
      d={cloudPath(WIDTH + 6, HEIGHT + 6)}
    />
  </svg>
);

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
      <path
        className="cc-block-outline"
        data-frame={shape.frame === true}
        data-light={shape.light === true}
        d={shape.outline}
      />
      {shape.detail !== undefined && (
        <path className="cc-block-detail" data-light={shape.light === true} d={shape.detail} />
      )}
    </svg>
  );
};
