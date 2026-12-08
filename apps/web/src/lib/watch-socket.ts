import { WatchMessageSchema } from '@flowcode/types';
import type { WatchMessage } from '@flowcode/types';

import { openSessionSocket } from './session-token';

/**
 * The change stream of the local server: one message when the socket opens and one for
 * every change of the project's files. The connection is opened again when it drops, so
 * the canvas keeps following the code while the server restarts.
 */

export const WATCH_STATE = {
  CONNECTING: 'connecting',
  LIVE: 'live',
  /** The socket is closed and a new attempt is waiting. */
  OFFLINE: 'offline',
} as const;

export type WatchState = (typeof WATCH_STATE)[keyof typeof WATCH_STATE];

export interface WatchHandlers {
  onMessage: (message: WatchMessage) => void;
  onState: (state: WatchState) => void;
}

const PATH = '/api/v1/watch';
const RETRY_MS = { FIRST: 1000, MAX: 8000 } as const;

/**
 * Reads one frame of the change stream.
 * @returns The message, or null when the frame is not one this version understands.
 */
export function parseWatchMessage(data: unknown): WatchMessage | null {
  if (typeof data !== 'string') return null;
  try {
    const parsed = WatchMessageSchema.safeParse(JSON.parse(data));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * Connects to the change stream and keeps it connected.
 * @param handlers - Called with every message and with every change of the connection.
 * @param open - Opens the socket. Replaced in tests.
 * @returns A function that closes the connection for good.
 */
export function connectWatch(
  handlers: WatchHandlers,
  open: () => WebSocket | null = () => openSessionSocket(PATH),
): () => void {
  let socket: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let delay: number = RETRY_MS.FIRST;
  let closed = false;

  const connect = (): void => {
    if (closed) return;
    handlers.onState(WATCH_STATE.CONNECTING);
    socket = open();
    if (!socket) {
      handlers.onState(WATCH_STATE.OFFLINE);
      return;
    }
    socket.onopen = () => {
      delay = RETRY_MS.FIRST;
      handlers.onState(WATCH_STATE.LIVE);
    };
    socket.onmessage = (event: MessageEvent) => {
      const message = parseWatchMessage(event.data);
      if (message) handlers.onMessage(message);
    };
    socket.onclose = () => {
      socket = null;
      if (closed) return;
      handlers.onState(WATCH_STATE.OFFLINE);
      timer = setTimeout(connect, delay);
      delay = Math.min(delay * 2, RETRY_MS.MAX);
    };
  };
  connect();

  return () => {
    closed = true;
    if (timer) clearTimeout(timer);
    socket?.close();
  };
}
