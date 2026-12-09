import { describe, expect, it } from 'vitest';

import {
  INPUT_CHUNK,
  KEY_ACTION,
  NEWLINE_SEQUENCE,
  asOneLine,
  needsPasteCheck,
  pastedLines,
  splitInput,
  terminalKeyAction,
} from './terminal-keys';
import type { KeyLike } from './terminal-keys';

const key = (name: string, modifiers: Partial<KeyLike> = {}): KeyLike => ({
  key: name,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ...modifiers,
});

const PC = { hasSelection: false, apple: false };
const PC_SELECTED = { hasSelection: true, apple: false };
const APPLE = { hasSelection: true, apple: true };

describe('terminalKeyAction', () => {
  it('sends the keys a shell and a coding agent use', () => {
    const sent: KeyLike[] = [
      key('Tab'),
      key('Tab', { shiftKey: true }),
      key('Escape'),
      key('ArrowUp'),
      key('ArrowLeft'),
      key('Enter'),
      key('c', { ctrlKey: true }),
      key('r', { ctrlKey: true }),
      key('l', { ctrlKey: true }),
      key('k', { ctrlKey: true }),
      key('d', { ctrlKey: true }),
      key('a'),
    ];
    for (const event of sent) expect(terminalKeyAction(event, PC)).toBe(KEY_ACTION.SEND);
  });

  it('copies with Ctrl+C only when text is selected', () => {
    expect(terminalKeyAction(key('c', { ctrlKey: true }), PC_SELECTED)).toBe(KEY_ACTION.COPY);
    expect(terminalKeyAction(key('c', { ctrlKey: true }), PC)).toBe(KEY_ACTION.SEND);
  });

  it('copies with Ctrl+Shift+C and Ctrl+Insert', () => {
    expect(terminalKeyAction(key('C', { ctrlKey: true, shiftKey: true }), PC)).toBe(
      KEY_ACTION.COPY,
    );
    expect(terminalKeyAction(key('Insert', { ctrlKey: true }), PC)).toBe(KEY_ACTION.COPY);
  });

  it('leaves Ctrl+V, Ctrl+Shift+V and Shift+Insert to the paste event', () => {
    expect(terminalKeyAction(key('v', { ctrlKey: true }), PC)).toBe(KEY_ACTION.PASTE);
    expect(terminalKeyAction(key('V', { ctrlKey: true, shiftKey: true }), PC)).toBe(
      KEY_ACTION.PASTE,
    );
    expect(terminalKeyAction(key('Insert', { shiftKey: true }), PC)).toBe(KEY_ACTION.PASTE);
  });

  it('does not treat Ctrl+Alt+V or AltGr combinations as paste', () => {
    expect(terminalKeyAction(key('v', { ctrlKey: true, altKey: true }), PC)).toBe(KEY_ACTION.SEND);
  });

  it('keeps the terminal toggle for the page', () => {
    expect(terminalKeyAction(key('`', { ctrlKey: true }), PC)).toBe(KEY_ACTION.APP);
    expect(terminalKeyAction(key('`', { ctrlKey: true }), APPLE)).toBe(KEY_ACTION.APP);
    expect(terminalKeyAction(key('`'), PC)).toBe(KEY_ACTION.SEND);
  });

  it('turns Shift+Enter into a new line', () => {
    expect(terminalKeyAction(key('Enter', { shiftKey: true }), PC)).toBe(KEY_ACTION.NEWLINE);
    expect(terminalKeyAction(key('Enter', { shiftKey: true, ctrlKey: true }), PC)).toBe(
      KEY_ACTION.SEND,
    );
    expect(NEWLINE_SEQUENCE).toBe('\u001b\r');
  });

  it('leaves copy and paste to the browser on an Apple keyboard', () => {
    expect(terminalKeyAction(key('c', { ctrlKey: true }), APPLE)).toBe(KEY_ACTION.SEND);
    expect(terminalKeyAction(key('v', { ctrlKey: true }), APPLE)).toBe(KEY_ACTION.SEND);
  });
});

describe('splitInput', () => {
  it('sends short input as one piece and nothing for nothing', () => {
    expect(splitInput('ls\r')).toEqual(['ls\r']);
    expect(splitInput('')).toEqual([]);
  });

  it('cuts a long paste into pieces that join back to it', () => {
    const text = 'line one\rline two\r'.repeat(5000);
    const pieces = splitInput(text);
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.every((piece) => piece.length <= INPUT_CHUNK)).toBe(true);
    expect(pieces.join('')).toBe(text);
  });

  it('does not cut a character outside the basic plane in two', () => {
    const pieces = splitInput('ab\u{1F600}cd', 3);
    expect(pieces.join('')).toBe('ab\u{1F600}cd');
    for (const piece of pieces) {
      const last = piece.charCodeAt(piece.length - 1);
      expect(last >= 0xd800 && last <= 0xdbff).toBe(false);
    }
  });
});

describe('paste check', () => {
  it('counts lines without the line ends after the last one', () => {
    expect(pastedLines('')).toBe(0);
    expect(pastedLines('ls')).toBe(1);
    expect(pastedLines('ls\r\n')).toBe(1);
    expect(pastedLines('one\ntwo\r\nthree\n\n')).toBe(3);
  });

  it('asks before several lines go to a shell that runs each as it arrives', () => {
    expect(needsPasteCheck('one\ntwo', false)).toBe(true);
    expect(needsPasteCheck('one\n', false)).toBe(false);
  });

  it('does not ask when the program takes the paste as one', () => {
    expect(needsPasteCheck('one\ntwo', true)).toBe(false);
  });

  it('joins lines into one that nothing runs', () => {
    expect(asOneLine('  git add .\r\n\r\ngit commit\n')).toBe('git add . git commit');
  });
});
