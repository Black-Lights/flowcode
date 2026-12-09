import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { FACTS_VERSION } from './language';

/**
 * The files that decide what facts a source file gives. Facts are kept on disk between
 * runs, so a change to any of these must change `FACTS_VERSION`, or an old cache would be
 * read as if the new code had written it.
 */
const SOURCES = [
  './language.ts',
  './shared.ts',
  './python/extract.ts',
  './ecmascript/extract.ts',
  './markup/extract.ts',
  '../parse/text.ts',
];

/** What `FACTS_VERSION` was last set for. Update both together. */
const RECORDED = { version: '2026-12-09.2', sources: '0b6b7cb65b8dc88c' };

describe('FACTS_VERSION', () => {
  it('should change whenever an extractor changes', () => {
    const hash = createHash('sha256');
    for (const source of SOURCES) {
      const text = readFileSync(fileURLToPath(new URL(source, import.meta.url)), 'utf8');
      // The version line itself and line endings are not part of what is hashed.
      hash.update(text.replace(/\r\n/g, '\n').replace(/^export const FACTS_VERSION = .*$/m, ''));
    }
    const sources = hash.digest('hex').slice(0, 16);

    expect(
      { version: FACTS_VERSION, sources },
      'An extractor changed. Give FACTS_VERSION in languages/language.ts a new value, then ' +
        'record that value and the new hash in RECORDED in this test.',
    ).toEqual(RECORDED);
  });
});
