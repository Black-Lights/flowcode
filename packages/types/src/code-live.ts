import { z } from 'zod';

import { IndexStatusSchema } from './code-level';
import type { IndexStatus } from './code-level';

// ============================================================
//  The session of a local server
// ============================================================

/**
 * The subprotocol a WebSocket of the local server speaks. The client offers it together
 * with the token subprotocol, and the server answers with this one.
 */
export const LOCAL_WS_PROTOCOL = 'flowcode.v1';

/**
 * A browser cannot set headers on a WebSocket, so the session token travels as a
 * subprotocol the client offers: this prefix followed by the token.
 */
export const SESSION_TOKEN_PROTOCOL_PREFIX = 'flowcode.token.';

/**
 * The link the local server prints carries the session token in the URL fragment, under
 * this name: `http://localhost:5173/#token=<token>`. A fragment is not sent to any server.
 */
export const SESSION_TOKEN_HASH_KEY = 'token';

/**
 * The subprotocols a WebSocket to the local server offers.
 * @param token - The session token.
 */
export function sessionProtocols(token: string): string[] {
  return [LOCAL_WS_PROTOCOL, `${SESSION_TOKEN_PROTOCOL_PREFIX}${token}`];
}

// ============================================================
//  What changed between two graphs
// ============================================================

/** A node whose ID changed and whose code did not: its file was moved or renamed. */
export interface NodeMove {
  from: string;
  to: string;
}

/**
 * The difference between the graph before a change on disk and the graph after it, as
 * node IDs. A node is in one list at most.
 */
export interface GraphDiff {
  /** Nodes the new graph has and the old one did not. */
  added: string[];
  /** Nodes the old graph had and the new one does not. */
  removed: string[];
  /** Nodes in both whose source text or signature differs. */
  changed: string[];
  /**
   * Nodes that left one ID and arrived at another with the same code. Saved layout
   * positions follow them.
   */
  moved: NodeMove[];
  /** How many edges appeared and disappeared. */
  edges: { added: number; removed: number };
}

export const NodeMoveSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
});

export const GraphDiffSchema = z.object({
  added: z.array(z.string().min(1)),
  removed: z.array(z.string().min(1)),
  changed: z.array(z.string().min(1)),
  moved: z.array(NodeMoveSchema),
  edges: z.object({
    added: z.number().int().min(0),
    removed: z.number().int().min(0),
  }),
});

/**
 * Tells whether a diff reports no change at all.
 * @param diff - The diff.
 */
export function isEmptyGraphDiff(diff: GraphDiff): boolean {
  return (
    diff.added.length === 0 &&
    diff.removed.length === 0 &&
    diff.changed.length === 0 &&
    diff.moved.length === 0 &&
    diff.edges.added === 0 &&
    diff.edges.removed === 0
  );
}

// ============================================================
//  The change stream of a local server
// ============================================================

/** Messages the server sends on the `/watch` WebSocket. */
export const WATCH_MESSAGE = {
  /** Sent once when the socket opens: the state of the index now. */
  HELLO: 'hello',
  /** Sent after files changed on disk and the graph was rebuilt. */
  GRAPH_CHANGED: 'graph-changed',
} as const;

export type WatchMessageType = (typeof WATCH_MESSAGE)[keyof typeof WATCH_MESSAGE];

export interface WatchHelloMessage {
  type: typeof WATCH_MESSAGE.HELLO;
  status: IndexStatus;
}

export interface GraphChangedMessage {
  type: typeof WATCH_MESSAGE.GRAPH_CHANGED;
  /** Files that changed on disk, as POSIX paths relative to the project. The first 50. */
  paths: string[];
  diff: GraphDiff;
  /** The state of the index after the change. */
  status: IndexStatus;
  /** Milliseconds from the first file event to the new graph. */
  tookMs: number;
}

export type WatchMessage = WatchHelloMessage | GraphChangedMessage;

/** Answer of the routes that mark changes as seen. */
export interface SeenResult {
  /** Changed places nobody has looked at yet, in the whole project. */
  unseenChanges: number;
}

export const WatchMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal(WATCH_MESSAGE.HELLO), status: IndexStatusSchema }),
  z.object({
    type: z.literal(WATCH_MESSAGE.GRAPH_CHANGED),
    paths: z.array(z.string()),
    diff: GraphDiffSchema,
    status: IndexStatusSchema,
    tookMs: z.number().min(0),
  }),
]);

export const SeenResultSchema = z.object({
  unseenChanges: z.number().int().min(0),
});

// ============================================================
//  The built-in terminal
// ============================================================

/** Messages on the `/terminal` WebSocket, in both directions. */
export const TERMINAL_MESSAGE = {
  /** Client to server: keys typed, as the terminal emulator encodes them. */
  INPUT: 'input',
  /** Client to server: the size of the terminal in character cells. */
  RESIZE: 'resize',
  /** Server to client: once per connection, before any output. */
  READY: 'ready',
  /** Server to client: what the shell printed. */
  OUTPUT: 'output',
  /** Server to client: the shell ended. The next input starts a new one. */
  EXIT: 'exit',
} as const;

export interface TerminalInputMessage {
  type: typeof TERMINAL_MESSAGE.INPUT;
  data: string;
}

export interface TerminalResizeMessage {
  type: typeof TERMINAL_MESSAGE.RESIZE;
  cols: number;
  rows: number;
}

export type TerminalClientMessage = TerminalInputMessage | TerminalResizeMessage;

export type TerminalServerMessage =
  | { type: typeof TERMINAL_MESSAGE.READY; cwd: string; shell: string }
  | { type: typeof TERMINAL_MESSAGE.OUTPUT; data: string }
  | { type: typeof TERMINAL_MESSAGE.EXIT; code: number };

export const TerminalClientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal(TERMINAL_MESSAGE.INPUT), data: z.string().max(65536) }),
  z.object({
    type: z.literal(TERMINAL_MESSAGE.RESIZE),
    cols: z.number().int().min(2).max(500),
    rows: z.number().int().min(1).max(300),
  }),
]);

export const TerminalServerMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal(TERMINAL_MESSAGE.READY), cwd: z.string(), shell: z.string() }),
  z.object({ type: z.literal(TERMINAL_MESSAGE.OUTPUT), data: z.string() }),
  z.object({ type: z.literal(TERMINAL_MESSAGE.EXIT), code: z.number().int() }),
]);
