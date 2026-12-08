// Indexing
export { indexProject } from './index-project';
export type { IndexProjectOptions } from './index-project';
export { buildCodeGraph } from './graph/build';

// Queries
export {
  createGraphIndex,
  findNodes,
  findPath,
  getCallees,
  getCallers,
  getChildren,
  getImporters,
  getImports,
  getOutline,
  resolveNodeRef,
  summarizeGraph,
} from './graph/query';
export type {
  DeepOption,
  EdgeHit,
  FindOptions,
  GraphIndex,
  GraphSummary,
  ImportsResult,
  OutlineEntry,
  PathStep,
} from './graph/query';

// Per-file facts, for callers that re-index single files
export { createPythonExtractor } from './languages/python/extract';
export type {
  FileFacts,
  LanguageExtractor,
  RawCall,
  RawDef,
  RawDiagnostic,
  RawImport,
  RawImportedName,
  RawReference,
} from './languages/language';

// CLI
export { runCli } from './cli/run';
export type { CliIo } from './cli/run';

// Errors
export { AmbiguousNodeError, IndexerError, NodeNotFoundError } from './errors';
