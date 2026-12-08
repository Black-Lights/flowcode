import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import { useEffect, useRef, useState } from 'react';

import '@xterm/xterm/css/xterm.css';

import { TERMINAL_MESSAGE, TerminalServerMessageSchema } from '@flowcode/types';
import type { TerminalClientMessage, TerminalServerMessage } from '@flowcode/types';

import type { ResolvedTheme } from '../../lib/code-theme';
import { readCodeFont } from '../../lib/monaco-local';
import { openSessionSocket } from '../../lib/session-token';
import { readTerminalTheme } from '../../lib/terminal-theme';

import { BUTTON } from './controls';

const PATH = '/api/v1/terminal';
const RETRY_MS = 1500;

const LINK = {
  CONNECTING: 'connecting',
  OPEN: 'open',
  LOST: 'lost',
} as const;

type Link = (typeof LINK)[keyof typeof LINK];

interface TerminalPanelProps {
  readonly theme: ResolvedTheme;
  readonly onHide: () => void;
}

/**
 * Reads one frame the terminal socket sent.
 * @returns The message, or null when the frame is not one this version understands.
 */
export function parseTerminalMessage(data: unknown): TerminalServerMessage | null {
  if (typeof data !== 'string') return null;
  try {
    const parsed = TerminalServerMessageSchema.safeParse(JSON.parse(data));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * The built-in terminal: a shell in the project folder, on the server. Whatever runs in
 * it (a test, a formatter, a coding agent) changes files the same way an editor does, and
 * the canvas above follows.
 *
 * The shell belongs to the server. Hiding this panel or reloading the page leaves it
 * running, and the panel shows what it printed meanwhile when it comes back.
 */
export const TerminalPanel = ({ theme, onHide }: TerminalPanelProps) => {
  const host = useRef<HTMLDivElement>(null);
  const terminal = useRef<Terminal | null>(null);
  const [link, setLink] = useState<Link>(LINK.CONNECTING);
  const [place, setPlace] = useState<{ cwd: string; shell: string } | null>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const term = new Terminal({
      fontFamily: readCodeFont(),
      fontSize: 14,
      // A steady cursor: nothing on this page moves while nothing happens.
      cursorBlink: false,
      scrollback: 5000,
      theme: readTerminalTheme(theme),
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(element);
    terminal.current = term;

    let socket: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let closed = false;
    const send = (message: TerminalClientMessage): void => {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    };
    const sendSize = (): void => {
      send({ type: TERMINAL_MESSAGE.RESIZE, cols: term.cols, rows: term.rows });
    };

    const connect = (): void => {
      if (closed) return;
      setLink(LINK.CONNECTING);
      socket = openSessionSocket(PATH);
      if (!socket) {
        setLink(LINK.LOST);
        return;
      }
      socket.onopen = () => {
        // The server sends again what the shell printed so far: start from a clean screen.
        term.reset();
        setLink(LINK.OPEN);
        sendSize();
      };
      socket.onmessage = (event: MessageEvent) => {
        const message = parseTerminalMessage(event.data);
        if (!message) return;
        if (message.type === TERMINAL_MESSAGE.OUTPUT) term.write(message.data);
        else if (message.type === TERMINAL_MESSAGE.READY) {
          setPlace({ cwd: message.cwd, shell: message.shell });
        } else {
          term.write(
            `\r\nThe shell ended with code ${String(message.code)}. ` +
              'Press a key to start a new one.\r\n',
          );
        }
      };
      socket.onclose = () => {
        socket = null;
        if (closed) return;
        setLink(LINK.LOST);
        retry = setTimeout(connect, RETRY_MS);
      };
    };

    const typed = term.onData((data) => {
      send({ type: TERMINAL_MESSAGE.INPUT, data });
    });
    const resized = term.onResize(sendSize);
    // The panel is resized by dragging and by the window: fit once per frame at most.
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        fit.fit();
      });
    });
    observer.observe(element);

    fit.fit();
    connect();
    term.focus();

    return () => {
      closed = true;
      if (retry) clearTimeout(retry);
      cancelAnimationFrame(frame);
      observer.disconnect();
      typed.dispose();
      resized.dispose();
      socket?.close();
      term.dispose();
      terminal.current = null;
    };
    // The terminal is created once; the theme is applied by the effect below.
  }, []);

  useEffect(() => {
    if (terminal.current) terminal.current.options.theme = readTerminalTheme(theme);
  }, [theme]);

  return (
    <section aria-label="Terminal" className="flex h-full min-h-0 flex-col bg-cc-paper">
      <div className="flex shrink-0 items-center gap-3 border-b border-cc-rule bg-cc-sheet px-3 py-1">
        <h2 className="font-semibold text-cc-ink">Terminal</h2>
        {place && (
          <p className="min-w-0 truncate text-cc-ink-2" title={place.cwd}>
            <span className="font-cc-code">{place.shell}</span> in{' '}
            <span className="font-cc-code">{place.cwd}</span>
          </p>
        )}
        {link === LINK.LOST && (
          <p role="status" className="shrink-0 font-semibold text-cc-redline">
            The connection to the shell is lost. Trying again.
          </p>
        )}
        <button
          type="button"
          className={`${BUTTON} ml-auto shrink-0`}
          title="Hide the terminal. The shell keeps running."
          onClick={onHide}
        >
          Hide
        </button>
      </div>
      <div ref={host} className="cc-terminal min-h-0 flex-1 px-2 pt-1" />
    </section>
  );
};
