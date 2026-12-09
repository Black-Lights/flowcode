import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import { useEffect, useRef, useState } from 'react';

import '@xterm/xterm/css/xterm.css';

import { TERMINAL_MESSAGE, TerminalServerMessageSchema } from '@flowcode/types';
import type { TerminalClientMessage, TerminalServerMessage } from '@flowcode/types';

import type { ResolvedTheme } from '../../lib/code-theme';
import { readCodeFont } from '../../lib/monaco-local';
import { openSessionSocket } from '../../lib/session-token';
import { TERMINAL_DOCK } from '../../lib/terminal-dock';
import type { TerminalDock } from '../../lib/terminal-dock';
import {
  KEY_ACTION,
  NEWLINE_SEQUENCE,
  asOneLine,
  needsPasteCheck,
  pastedLines,
  splitInput,
  terminalKeyAction,
} from '../../lib/terminal-keys';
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

const IS_APPLE = /Mac|iPhone|iPad/.test(navigator.userAgent);
/** On Windows a right click copies the selection or pastes, as in Windows Terminal. */
const IS_WINDOWS = navigator.userAgent.includes('Windows');

const CLIPBOARD_NOTE = {
  COPY: 'The browser did not allow copying. Select the text and press Ctrl+Shift+C again.',
  PASTE:
    'The browser did not allow reading the clipboard. Paste with Ctrl+V, or hold Shift and ' +
    'right-click for the menu.',
} as const;

interface TerminalPanelProps {
  readonly theme: ResolvedTheme;
  /** False while the panel is hidden. The terminal and its connection are kept. */
  readonly visible: boolean;
  /** Where the panel is drawn now. */
  readonly dock: TerminalDock;
  /** Null when the work area has no room for the other dock. */
  readonly onDock: ((dock: TerminalDock) => void) | null;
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
 *
 * While the terminal has the focus every key goes to the shell, with the exceptions in
 * `terminal-keys.ts`: copy, paste and the panel's own toggle.
 */
export const TerminalPanel = ({ theme, visible, dock, onDock, onHide }: TerminalPanelProps) => {
  const host = useRef<HTMLDivElement>(null);
  const terminal = useRef<Terminal | null>(null);
  const [link, setLink] = useState<Link>(LINK.CONNECTING);
  const [place, setPlace] = useState<{ cwd: string; shell: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  /** A paste of several lines that waits for a yes: see `needsPasteCheck`. */
  const [pending, setPending] = useState<string | null>(null);
  const firstChoice = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const term = new Terminal({
      fontFamily: readCodeFont(),
      fontSize: 14,
      // A steady cursor: nothing on this page moves while nothing happens.
      cursorBlink: false,
      scrollback: 5000,
      // Programs pick colours for the terminal they expect, often a dark one. Text that
      // would be unreadable on this ground is moved until it can be read.
      minimumContrastRatio: 4.5,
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
    const sendInput = (data: string): void => {
      // A paste can be longer than one message may be: it goes as pieces, in order.
      for (const piece of splitInput(data)) send({ type: TERMINAL_MESSAGE.INPUT, data: piece });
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

    const copySelection = (): void => {
      const text = term.getSelection();
      if (text === '') return;
      navigator.clipboard.writeText(text).then(
        () => {
          // With the selection gone the next Ctrl+C is an interrupt again.
          term.clearSelection();
          setNote(null);
        },
        () => {
          setNote(CLIPBOARD_NOTE.COPY);
        },
      );
    };

    term.attachCustomKeyEventHandler((event) => {
      const action = terminalKeyAction(event, {
        hasSelection: term.hasSelection(),
        apple: IS_APPLE,
      });
      if (action === KEY_ACTION.SEND) return true;
      // Everything below is handled here or by the browser; the terminal sends nothing
      // for the key itself.
      if (action === KEY_ACTION.COPY) {
        // Ctrl+Shift+C would otherwise open the browser's inspector.
        event.preventDefault();
        if (event.type === 'keydown') copySelection();
      } else if (action === KEY_ACTION.NEWLINE) {
        event.preventDefault();
        if (event.type === 'keydown') sendInput(NEWLINE_SEQUENCE);
      }
      // PASTE: the browser's paste event follows the key and the terminal sends its text,
      // once. APP: the key goes up to the page.
      return false;
    });

    // Every paste comes through here, whatever started it, and is sent once.
    const paste = (text: string): void => {
      if (text === '') return;
      if (needsPasteCheck(text, term.modes.bracketedPasteMode)) setPending(text);
      else term.paste(text);
    };
    const onPaste = (event: ClipboardEvent): void => {
      // Taken before the terminal's own handler, which would send the text unasked.
      event.preventDefault();
      event.stopPropagation();
      paste(event.clipboardData?.getData('text/plain') ?? '');
    };
    element.addEventListener('paste', onPaste, true);

    const onContextMenu = (event: MouseEvent): void => {
      // Shift keeps the browser's own menu. A program that reads the mouse gets the click.
      if (!IS_WINDOWS || event.shiftKey || term.modes.mouseTrackingMode !== 'none') return;
      event.preventDefault();
      event.stopPropagation();
      if (term.hasSelection()) {
        copySelection();
        return;
      }
      navigator.clipboard.readText().then(
        (text) => {
          setNote(null);
          term.focus();
          paste(text);
        },
        () => {
          setNote(CLIPBOARD_NOTE.PASTE);
        },
      );
    };
    element.addEventListener('contextmenu', onContextMenu, true);

    const typed = term.onData(sendInput);
    const resized = term.onResize(sendSize);
    // A hidden panel has no size; fitting it would tell the shell it is two columns wide.
    const fitWhenShown = (): void => {
      if (element.clientWidth > 0 && element.clientHeight > 0) fit.fit();
    };
    // The panel is resized by dragging and by the window: fit once per frame at most.
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fitWhenShown);
    });
    observer.observe(element);

    fitWhenShown();
    connect();

    return () => {
      closed = true;
      if (retry) clearTimeout(retry);
      cancelAnimationFrame(frame);
      observer.disconnect();
      element.removeEventListener('contextmenu', onContextMenu, true);
      element.removeEventListener('paste', onPaste, true);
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

  // Shown again, or moved to the other dock: the keys go to the shell at once.
  useEffect(() => {
    if (visible) terminal.current?.focus();
  }, [visible, dock]);

  // The question takes the focus, so Enter answers it and Escape drops the paste.
  useEffect(() => {
    if (pending !== null) firstChoice.current?.focus();
  }, [pending]);
  const answerPaste = (text: string | null): void => {
    setPending(null);
    if (text !== null && text !== '') terminal.current?.paste(text);
    terminal.current?.focus();
  };

  const other = dock === TERMINAL_DOCK.BOTTOM ? TERMINAL_DOCK.RIGHT : TERMINAL_DOCK.BOTTOM;

  return (
    <section aria-label="Terminal" className="flex h-full min-h-0 min-w-0 flex-col bg-cc-terminal">
      <div className="flex shrink-0 items-center gap-3 border-b border-cc-rule bg-cc-sheet px-3 py-1">
        <h2 className="shrink-0 font-semibold text-cc-ink">Terminal</h2>
        {place && (
          <p className="min-w-0 truncate text-cc-ink-2" title={`${place.shell} in ${place.cwd}`}>
            <span className="font-cc-code">{place.shell}</span> in{' '}
            <span className="font-cc-code">{place.cwd}</span>
          </p>
        )}
        {link === LINK.LOST && (
          <p role="status" className="shrink-0 font-semibold text-cc-redline">
            The connection to the shell is lost. Trying again.
          </p>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {onDock && (
            <button
              type="button"
              className={BUTTON}
              title={
                other === TERMINAL_DOCK.RIGHT
                  ? 'Move the terminal beside the canvas. The shell keeps running.'
                  : 'Move the terminal under the canvas. The shell keeps running.'
              }
              onClick={() => {
                onDock(other);
              }}
            >
              {other === TERMINAL_DOCK.RIGHT ? 'Dock right' : 'Dock below'}
            </button>
          )}
          <button
            type="button"
            className={BUTTON}
            title="Hide the terminal. The shell keeps running."
            onClick={onHide}
          >
            Hide
          </button>
        </div>
      </div>
      {note !== null && (
        <p
          role="status"
          className="shrink-0 border-b border-cc-rule bg-cc-sheet px-3 py-1 text-cc-ink"
        >
          {note}
        </p>
      )}
      {pending !== null && (
        <div
          role="group"
          aria-label="Paste several lines"
          className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-cc-rule bg-cc-sheet px-3 py-1.5"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation();
              answerPaste(null);
            }
          }}
        >
          <p className="text-cc-ink">
            The clipboard holds {pastedLines(pending)} lines, and this shell runs each line as it
            arrives.
          </p>
          <button
            ref={firstChoice}
            type="button"
            className={BUTTON}
            onClick={() => {
              answerPaste(pending);
            }}
          >
            Paste {pastedLines(pending)} lines
          </button>
          <button
            type="button"
            className={BUTTON}
            title="The lines joined by spaces. Nothing runs until you press Enter."
            onClick={() => {
              answerPaste(asOneLine(pending));
            }}
          >
            Paste as one line
          </button>
          <button
            type="button"
            className={BUTTON}
            onClick={() => {
              answerPaste(null);
            }}
          >
            Do not paste
          </button>
        </div>
      )}
      <div ref={host} className="cc-terminal min-h-0 min-w-0 flex-1 px-2 pt-1" />
    </section>
  );
};
