import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { WatchMessage } from '@flowcode/types';

import { connectWatch, parseWatchMessage } from './watch-socket';
import type { WatchState } from './watch-socket';

const STATUS = {
  status: 'ready',
  rootName: 'p',
  rootPath: '/p',
  rootId: 'project:.',
  indexedAt: '2026-12-08T10:00:00.000Z',
  durationMs: 5,
  summary: null,
  error: null,
  unseenChanges: 0,
};

describe('parseWatchMessage', () => {
  it('should read a hello and a change', () => {
    expect(parseWatchMessage(JSON.stringify({ type: 'hello', status: STATUS }))?.type).toBe(
      'hello',
    );
    const change = {
      type: 'graph-changed',
      paths: ['a.py'],
      diff: {
        added: [],
        removed: [],
        changed: ['py:a.py'],
        moved: [],
        edges: { added: 0, removed: 0 },
      },
      status: STATUS,
      tookMs: 12,
    };
    expect(parseWatchMessage(JSON.stringify(change))).toEqual(change);
  });

  it('should drop a frame it does not understand', () => {
    expect(parseWatchMessage('not json')).toBeNull();
    expect(parseWatchMessage(JSON.stringify({ type: 'other' }))).toBeNull();
    expect(parseWatchMessage(new ArrayBuffer(4))).toBeNull();
  });
});

/** The part of a WebSocket the client uses, driven by the test. */
class FakeSocket {
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  closed = false;
  close(): void {
    this.closed = true;
    this.onclose?.();
  }
}

describe('connectWatch', () => {
  let sockets: FakeSocket[];
  let states: WatchState[];
  let messages: WatchMessage[];
  const open = (): WebSocket => {
    const socket = new FakeSocket();
    sockets.push(socket);
    return socket as unknown as WebSocket;
  };
  const handlers = {
    onMessage: (message: WatchMessage) => messages.push(message),
    onState: (state: WatchState) => states.push(state),
  };

  beforeEach(() => {
    vi.useFakeTimers();
    sockets = [];
    states = [];
    messages = [];
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should report the connection and pass messages on', () => {
    connectWatch(handlers, open);
    sockets[0]?.onopen?.();
    sockets[0]?.onmessage?.({ data: JSON.stringify({ type: 'hello', status: STATUS }) });
    sockets[0]?.onmessage?.({ data: 'noise' });

    expect(states).toEqual(['connecting', 'live']);
    expect(messages.map((message) => message.type)).toEqual(['hello']);
  });

  it('should connect again after the socket drops, waiting longer each time', () => {
    connectWatch(handlers, open);
    sockets[0]?.onclose?.();
    expect(states).toEqual(['connecting', 'offline']);

    vi.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(2);
    sockets[1]?.onclose?.();
    vi.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(2);
    vi.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(3);
  });

  it('should stay closed once it is closed for good', () => {
    const close = connectWatch(handlers, open);
    close();
    vi.advanceTimersByTime(60000);

    expect(sockets).toHaveLength(1);
    expect(sockets[0]?.closed).toBe(true);
  });

  it('should say it is offline when the tab has no session token', () => {
    connectWatch(handlers, () => null);
    expect(states).toEqual(['connecting', 'offline']);
  });
});
