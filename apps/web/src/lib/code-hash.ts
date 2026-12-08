/**
 * The open level and the selected block live in the URL hash,
 * `#/code/<level ID>?select=<block ID>`, so back and forward walk the levels, nothing is
 * lost on refresh, and a place in the code can be linked or handed to an agent.
 */

const PREFIX = '#/code/';
const SELECT = '?select=';

export interface CodeLocation {
  /** ID of the level's container node. */
  levelId: string;
  /** ID of the selected block of that level, or null. */
  selectId: string | null;
}

/**
 * Builds the URL hash for a level and, optionally, a selected block.
 * @returns The hash, starting with `#`.
 */
export function formatCodeHash(levelId: string, selectId: string | null = null): string {
  const level = `${PREFIX}${encodeURIComponent(levelId)}`;
  return selectId === null ? level : `${level}${SELECT}${encodeURIComponent(selectId)}`;
}

/**
 * Reads the place a URL hash names.
 * @param hash - `location.hash`, with or without the leading `#`.
 * @returns The level and selection, or null when the hash names no level.
 */
export function parseCodeHash(hash: string): CodeLocation | null {
  const value = hash.startsWith('#') ? hash : `#${hash}`;
  if (!value.startsWith(PREFIX)) return null;
  const [encodedLevel = '', encodedSelect] = value.slice(PREFIX.length).split(SELECT);
  if (encodedLevel === '') return null;
  try {
    return {
      levelId: decodeURIComponent(encodedLevel),
      selectId:
        encodedSelect === undefined || encodedSelect === ''
          ? null
          : decodeURIComponent(encodedSelect),
    };
  } catch {
    return null;
  }
}
