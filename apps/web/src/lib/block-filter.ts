import type { LevelBlock, LevelView } from '@flowcode/types';

/**
 * The filter of one level: the text typed in the filter box, matched against the names of
 * the level's blocks. A block matches when its name holds every word of the text, in any
 * order and whatever the case. A block that stands for a group matches when its own label
 * does or when one of the blocks it stands for does.
 */

export interface LevelFilter {
  /** IDs of the blocks of the level that match. */
  matched: ReadonlySet<string>;
  /**
   * When the level shows groups: how many of the blocks behind each matching group match,
   * by group ID. Empty for a level of ordinary blocks.
   */
  members: ReadonlyMap<string, number>;
  /** Sum of `members`: the matching blocks behind all groups. */
  memberTotal: number;
}

/** Splits a filter text into its lowercase words. */
export function filterWords(text: string): string[] {
  return text.toLowerCase().split(/\s+/).filter(Boolean);
}

function holdsAll(name: string, words: readonly string[]): boolean {
  const lower = name.toLowerCase();
  return words.every((word) => lower.includes(word));
}

/**
 * How many blocks a block accounts for under a filter: 1 or 0 for an ordinary block, the
 * number of matching members for a group.
 */
export function matchCount(block: LevelBlock, words: readonly string[]): number {
  if (block.members === undefined) return holdsAll(block.node.label, words) ? 1 : 0;
  const inside = block.members.filter((member) => holdsAll(member, words)).length;
  // A group whose own label matches is shown even when no member name does.
  return inside > 0 || !holdsAll(block.node.label, words) ? inside : block.members.length;
}

/**
 * Applies a filter text to a level.
 * @param view - The level.
 * @param text - What was typed in the filter box.
 * @returns What matches, or null when the text has no words: nothing is filtered then.
 */
export function filterLevel(view: LevelView, text: string): LevelFilter | null {
  const words = filterWords(text);
  if (words.length === 0) return null;

  const matched = new Set<string>();
  const members = new Map<string, number>();
  let memberTotal = 0;
  for (const block of view.blocks) {
    const count = matchCount(block, words);
    if (count === 0) continue;
    matched.add(block.node.id);
    if (block.members !== undefined) {
      members.set(block.node.id, count);
      memberTotal += count;
    }
  }
  return { matched, members, memberTotal };
}
