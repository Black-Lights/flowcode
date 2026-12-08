import { SESSION_TOKEN_HASH_KEY, sessionProtocols } from '@flowcode/types';

/**
 * The local server answers only requests that carry the token of its current run. The
 * token reaches the page once, in the fragment of the link the server prints
 * (`#token=<token>`). It is kept for this tab only, and taken out of the address bar so it
 * is not copied or bookmarked with the address.
 */

const STORAGE_KEY = 'flowcode.sessionToken';
const HASH_PREFIX = `#${SESSION_TOKEN_HASH_KEY}=`;

/** The part of `Storage` the token needs. Tests pass a plain object. */
export type TokenStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Reads the token from a URL fragment.
 * @param hash - `location.hash`.
 * @returns The token, or null when the fragment is not a token link.
 */
export function parseTokenHash(hash: string): string | null {
  if (!hash.startsWith(HASH_PREFIX)) return null;
  const token = hash.slice(HASH_PREFIX.length);
  return /^[A-Za-z0-9_-]+$/.test(token) ? token : null;
}

function tabStorage(): TokenStorage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * Moves a token from the address bar into this tab's storage. Call it before the first
 * request.
 * @returns True when the address carried a token.
 */
export function takeTokenFromAddress(
  location: Pick<Location, 'hash' | 'pathname' | 'search'> = window.location,
  storage: TokenStorage | null = tabStorage(),
  replace: (url: string) => void = (url) => {
    window.history.replaceState(null, '', url);
  },
): boolean {
  const token = parseTokenHash(location.hash);
  if (token === null) return false;
  try {
    storage?.setItem(STORAGE_KEY, token);
  } catch {
    // Storage can be blocked: the token then cannot be kept, and the page will ask for
    // the link again.
  }
  replace(`${location.pathname}${location.search}`);
  return true;
}

/** The token this tab holds, or null. */
export function readSessionToken(storage: TokenStorage | null = tabStorage()): string | null {
  try {
    return storage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

/** Forgets the token, after the server has refused it: it belongs to an earlier run. */
export function forgetSessionToken(storage: TokenStorage | null = tabStorage()): void {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to forget.
  }
}

/**
 * Opens a WebSocket to the local server with the session token.
 * @param path - For example `/api/v1/watch`.
 * @returns The socket, or null when this tab has no token.
 */
export function openSessionSocket(path: string): WebSocket | null {
  const token = readSessionToken();
  if (token === null) return null;
  const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return new WebSocket(`${scheme}://${window.location.host}${path}`, sessionProtocols(token));
}
