/**
 * The open level lives in the URL hash, `#/code/<node ID>`, so back and forward walk the
 * levels and a level can be linked or handed to an agent.
 */

const PREFIX = '#/code/';

/**
 * Builds the URL hash for a level.
 * @param nodeId - ID of the level's container node.
 * @returns The hash, starting with `#`.
 */
export function formatCodeHash(nodeId: string): string {
  return `${PREFIX}${encodeURIComponent(nodeId)}`;
}

/**
 * Reads the level a URL hash names.
 * @param hash - `location.hash`, with or without the leading `#`.
 * @returns The node ID, or null when the hash names no level.
 */
export function parseCodeHash(hash: string): string | null {
  const value = hash.startsWith('#') ? hash : `#${hash}`;
  if (!value.startsWith(PREFIX)) return null;
  const encoded = value.slice(PREFIX.length);
  if (encoded === '') return null;
  try {
    return decodeURIComponent(encoded);
  } catch {
    return null;
  }
}
