/**
 * Which keys the built-in terminal keeps for itself, which it sends to the shell, and
 * which belong to the page.
 *
 * A terminal emulator sends almost every key to the program running in it: Ctrl+C is an
 * interrupt, Ctrl+V a literal-next, Ctrl+R a history search. A few keys have to mean
 * something else here, because a browser has one clipboard and no terminal menu:
 * the conventions below are those of Windows Terminal and of the terminal in VS Code.
 */

/** What the terminal does with one key. */
export const KEY_ACTION = {
  /** The terminal encodes the key and sends it to the shell. */
  SEND: 'send',
  /** Copy the selection. Nothing is sent. */
  COPY: 'copy',
  /**
   * Leave the key to the browser, whose paste event then reaches the terminal. The text
   * is sent once, by that event, and never as the key's own control character.
   */
  PASTE: 'paste',
  /** The key is the page's own (the terminal toggle). */
  APP: 'app',
  /** Shift+Enter: a new line in the prompt of a coding agent, instead of sending it. */
  NEWLINE: 'newline',
} as const;

export type KeyAction = (typeof KEY_ACTION)[keyof typeof KEY_ACTION];

/** The part of a keyboard event the decision reads. */
export interface KeyLike {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
  readonly metaKey: boolean;
}

export interface KeyContext {
  /** Text is selected in the terminal. */
  readonly hasSelection: boolean;
  /** An Apple keyboard: copy and paste are on the command key, which a shell never sees. */
  readonly apple: boolean;
}

/**
 * What Shift+Enter sends: Escape and Return, which is how a terminal writes Alt+Enter.
 * Claude Code and other agent prompts read it as "new line"; it is the sequence their own
 * terminal setup binds to Shift+Enter.
 */
export const NEWLINE_SEQUENCE = '\u001b\r';

/**
 * Decides what one key does while the terminal has the focus.
 * @param event - The key.
 * @param context - Whether text is selected, and the kind of keyboard.
 */
export function terminalKeyAction(event: KeyLike, context: KeyContext): KeyAction {
  const key = event.key.toLowerCase();
  const onlyCtrl = event.ctrlKey && !event.altKey && !event.metaKey;
  const onlyShift = event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey;

  if (onlyCtrl && !event.shiftKey && key === '`') return KEY_ACTION.APP;
  if (onlyShift && key === 'enter') return KEY_ACTION.NEWLINE;
  // On an Apple keyboard the browser copies and pastes on the command key by itself.
  if (context.apple) return KEY_ACTION.SEND;

  if (onlyCtrl && key === 'c') {
    // Ctrl+C stays the interrupt unless there is something to copy.
    if (event.shiftKey || context.hasSelection) return KEY_ACTION.COPY;
    return KEY_ACTION.SEND;
  }
  if (onlyCtrl && key === 'v') return KEY_ACTION.PASTE;
  if (onlyCtrl && !event.shiftKey && key === 'insert') return KEY_ACTION.COPY;
  if (onlyShift && key === 'insert') return KEY_ACTION.PASTE;
  return KEY_ACTION.SEND;
}

/** The longest piece of input sent in one message. The server refuses a longer one. */
export const INPUT_CHUNK = 16_384;

/**
 * Cuts input into pieces the server accepts, in order. A long paste would otherwise be
 * one message over the limit, which the server drops whole.
 * @param data - What the terminal wants to send.
 * @param size - The longest piece, in UTF-16 units.
 * @returns The pieces. A character outside the basic plane is never cut in two.
 */
export function splitInput(data: string, size: number = INPUT_CHUNK): string[] {
  if (data.length <= size) return data.length === 0 ? [] : [data];
  const pieces: string[] = [];
  let start = 0;
  while (start < data.length) {
    let end = Math.min(data.length, start + size);
    const last = data.charCodeAt(end - 1);
    // A high surrogate at the cut belongs with the unit after it.
    if (end < data.length && last >= 0xd800 && last <= 0xdbff) end -= 1;
    pieces.push(data.slice(start, end));
    start = end;
  }
  return pieces;
}

/**
 * The lines of a paste, not counting line ends after the last line. `ls` followed by a
 * line end is one line.
 */
export function pastedLines(text: string): number {
  const body = text.replace(/[\r\n]+$/, '');
  if (body === '') return text === '' ? 0 : 1;
  return body.split(/\r\n|\r|\n/).length;
}

/**
 * Whether a paste has to be confirmed first. A program that asked for bracketed paste (a
 * coding agent's prompt, a modern shell) receives the text as one paste and decides what
 * to do with it. A shell that did not runs every line the moment it arrives, so text
 * copied from a document would be executed line by line: that is asked about first, as
 * Windows Terminal and the terminal in VS Code do.
 * @param text - The clipboard text.
 * @param bracketed - Whether the program in the terminal turned bracketed paste on.
 */
export function needsPasteCheck(text: string, bracketed: boolean): boolean {
  return !bracketed && pastedLines(text) > 1;
}

/** The paste as one line: its lines joined by a space, with no line end to run it. */
export function asOneLine(text: string): string {
  return text
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join(' ');
}
