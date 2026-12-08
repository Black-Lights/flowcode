import { createHash } from 'node:crypto';

const BOM = 0xfeff;
const BOM_UTF8_BYTES = 3;
const HASH_LENGTH = 16;

/**
 * Hashes source text. Used to tell whether a node's code changed and, later, to match a
 * moved node to its old ID.
 * @param text - The source text.
 * @returns The first 16 hex characters of the SHA-256 digest.
 */
export function hashText(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex').slice(0, HASH_LENGTH);
}

export interface PreparedSource {
  /** The text to parse, with a leading byte-order mark removed. */
  text: string;
  /**
   * Maps an index into `text` (UTF-16 code units, which is what the parser reports) to a
   * UTF-8 byte offset in the file on disk.
   */
  byteOffset: (index: number) => number;
  /** Size of the file on disk in UTF-8 bytes. */
  byteLength: number;
  /** Number of lines, counting a last line with no newline. At least 1. */
  lineCount: number;
}

/**
 * Prepares file content for parsing and for converting parser indexes to byte offsets.
 * @param raw - The file's content as read from disk.
 * @returns The text to parse and the index-to-byte mapping.
 */
export function prepareSource(raw: string): PreparedSource {
  const hasBom = raw.charCodeAt(0) === BOM;
  const text = hasBom ? raw.slice(1) : raw;
  const base = hasBom ? BOM_UTF8_BYTES : 0;

  const offsets = buildByteOffsets(text);
  const byteOffset =
    offsets === null
      ? (index: number): number => base + index
      : (index: number): number => base + (offsets[index] ?? 0);

  return {
    text,
    byteOffset,
    byteLength: byteOffset(text.length),
    lineCount: countLines(text),
  };
}

/** Returns null when the text is ASCII, where an index already equals its byte offset. */
function buildByteOffsets(text: string): Uint32Array | null {
  let ascii = true;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) > 0x7f) {
      ascii = false;
      break;
    }
  }
  if (ascii) return null;

  const offsets = new Uint32Array(text.length + 1);
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    offsets[i] = bytes;
    const unit = text.charCodeAt(i);
    if (unit < 0x80) {
      bytes += 1;
    } else if (unit < 0x800) {
      bytes += 2;
    } else if (isHighSurrogate(unit) && isLowSurrogate(text.charCodeAt(i + 1))) {
      // One code point above U+FFFF: two code units, four bytes.
      bytes += 4;
      i += 1;
      offsets[i] = bytes;
    } else {
      bytes += 3;
    }
  }
  offsets[text.length] = bytes;
  return offsets;
}

function isHighSurrogate(unit: number): boolean {
  return unit >= 0xd800 && unit <= 0xdbff;
}

function isLowSurrogate(unit: number): boolean {
  return unit >= 0xdc00 && unit <= 0xdfff;
}

function countLines(text: string): number {
  let lines = 1;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 0x0a) lines += 1;
  }
  // A trailing newline ends the last line; it does not start a new one.
  if (text.length > 0 && text.charCodeAt(text.length - 1) === 0x0a) lines -= 1;
  return Math.max(lines, 1);
}
