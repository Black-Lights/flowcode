import { LevelViewModeSchema } from '@flowcode/types';
import type { LevelViewMode } from '@flowcode/types';

/**
 * The open level, the selected block and the way the level is shown live in the URL hash,
 * `#/code/<level ID>?select=<block ID>&view=<drawing|list|groups>`, so back and forward
 * walk the levels, nothing is lost on refresh, and a place in the code can be linked or
 * handed to an agent.
 */

const PREFIX = '#/code/';
const SELECT = 'select';
const VIEW = 'view';

export interface CodeLocation {
  /** ID of the level's container node, or of a virtual group. */
  levelId: string;
  /** ID of the selected block of that level, or null. */
  selectId: string | null;
  /** How the level is shown, or null for the way a level of its size opens. */
  view: LevelViewMode | null;
}

/**
 * Builds the URL hash for a level and, optionally, a selected block and a view.
 * @param view - Leave null when the level is shown the way it opens by itself.
 * @returns The hash, starting with `#`.
 */
export function formatCodeHash(
  levelId: string,
  selectId: string | null = null,
  view: LevelViewMode | null = null,
): string {
  const parts: string[] = [];
  if (selectId !== null) parts.push(`${SELECT}=${encodeURIComponent(selectId)}`);
  if (view !== null) parts.push(`${VIEW}=${view}`);
  const level = `${PREFIX}${encodeURIComponent(levelId)}`;
  return parts.length === 0 ? level : `${level}?${parts.join('&')}`;
}

/**
 * Reads the place a URL hash names.
 * @param hash - `location.hash`, with or without the leading `#`.
 * @returns The level, selection and view, or null when the hash names no level.
 */
export function parseCodeHash(hash: string): CodeLocation | null {
  const value = hash.startsWith('#') ? hash : `#${hash}`;
  if (!value.startsWith(PREFIX)) return null;
  const rest = value.slice(PREFIX.length);
  const mark = rest.indexOf('?');
  const encodedLevel = mark < 0 ? rest : rest.slice(0, mark);
  if (encodedLevel === '') return null;

  let selectId: string | null = null;
  let view: LevelViewMode | null = null;
  try {
    for (const part of mark < 0 ? [] : rest.slice(mark + 1).split('&')) {
      const equals = part.indexOf('=');
      const name = equals < 0 ? part : part.slice(0, equals);
      const raw = equals < 0 ? '' : part.slice(equals + 1);
      if (name === SELECT && raw !== '') selectId = decodeURIComponent(raw);
      if (name === VIEW) {
        const parsed = LevelViewModeSchema.safeParse(raw);
        if (parsed.success) view = parsed.data;
      }
    }
    return { levelId: decodeURIComponent(encodedLevel), selectId, view };
  } catch {
    return null;
  }
}
