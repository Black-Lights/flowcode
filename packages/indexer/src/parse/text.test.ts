import { describe, expect, it } from 'vitest';

import { hashText, prepareSource } from './text';

describe('hashText', () => {
  it('should give the same 16 hex characters for the same text', () => {
    expect(hashText('def f(): pass')).toBe(hashText('def f(): pass'));
    expect(hashText('def f(): pass')).toMatch(/^[0-9a-f]{16}$/);
  });

  it('should change when the text changes', () => {
    expect(hashText('def f(): pass')).not.toBe(hashText('def f(): pass '));
  });
});

describe('prepareSource', () => {
  it('should map indexes to themselves for ASCII text', () => {
    const source = prepareSource('abc\ndef\n');

    expect(source.byteOffset(0)).toBe(0);
    expect(source.byteOffset(5)).toBe(5);
    expect(source.byteLength).toBe(8);
  });

  it('should map indexes to UTF-8 byte offsets for every width of character', () => {
    // é is 2 bytes, € is 3 bytes, 😀 is 4 bytes and two UTF-16 code units.
    const text = 'aé€😀z';
    const source = prepareSource(text);

    expect([0, 1, 2, 3, 5, 6].map((index) => source.byteOffset(index))).toEqual([
      0, 1, 3, 6, 10, 11,
    ]);
    expect(source.byteLength).toBe(Buffer.byteLength(text, 'utf8'));
  });

  it('should remove a byte-order mark and keep its three bytes in the offsets', () => {
    const source = prepareSource('﻿abc');

    expect(source.text).toBe('abc');
    expect(source.byteOffset(0)).toBe(3);
    expect(source.byteLength).toBe(6);
  });

  it('should count lines with and without a trailing newline', () => {
    expect(prepareSource('').lineCount).toBe(1);
    expect(prepareSource('a').lineCount).toBe(1);
    expect(prepareSource('a\n').lineCount).toBe(1);
    expect(prepareSource('a\nb').lineCount).toBe(2);
    expect(prepareSource('a\r\nb\r\n').lineCount).toBe(2);
    expect(prepareSource('a\n\n').lineCount).toBe(2);
  });
});
