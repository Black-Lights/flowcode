// The indexer lives in `project-indexer.ts`, which can also index a folder again and
// parse only what changed. This module keeps the import path older code uses.
export { indexProject } from './project-indexer';
export type { IndexProjectOptions } from './project-indexer';
