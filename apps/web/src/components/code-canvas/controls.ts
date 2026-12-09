/**
 * Class lists shared by the controls of the code canvas, so that every button and tab is
 * the same control. A button is an outline; nothing here is a filled "primary" button.
 */

export const BUTTON =
  'rounded-[2px] border border-cc-line bg-cc-sheet px-2.5 py-0.5 text-cc-ink ' +
  'hover:bg-cc-wash disabled:cursor-not-allowed disabled:border-cc-rule disabled:text-cc-pencil';

/** A control that looks like text until hovered: breadcrumb parts, the copy action. */
export const TEXT_BUTTON = 'rounded-[2px] px-1 text-cc-ink-2 hover:bg-cc-wash hover:text-cc-ink';
