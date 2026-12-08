import { fileURLToPath } from 'node:url';

/** Absolute path of the hand-written Python project used by integration tests. */
export const SAMPLE_PROJECT = fileURLToPath(
  new URL('../../fixtures/sample-project', import.meta.url),
);
