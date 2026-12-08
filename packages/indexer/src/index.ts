// Indexing
export { indexProject } from './index-project';
export type { IndexProjectOptions } from './index-project';
export { buildCodeGraph } from './graph/build';
export type { ProjectConfig } from './graph/build';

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
  searchNodes,
  splitName,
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
  SearchOutcome,
} from './graph/query';

// One level of the canvas
export {
  getBreadcrumbs,
  getLevelBlockIds,
  getLevelGroups,
  getLevelView,
  getNodeDetails,
  getSubtreeCallStats,
} from './graph/level';
export type { LevelViewOptions, NodeDetailsOptions } from './graph/level';

// Virtual groups of a large level
export { groupLevel } from './graph/groups';
export type {
  GroupableLevel,
  GroupingMeasure,
  GroupingOptions,
  VirtualGroup,
  VirtualGrouping,
} from './graph/groups';

// Hashing, for callers that compare a file on disk with its indexed node
export { hashText, prepareSource } from './parse/text';

// Per-file facts, for callers that re-index single files
export { createPythonExtractor } from './languages/python/extract';
export {
  createJavaScriptExtractor,
  createTypeScriptExtractor,
} from './languages/ecmascript/extract';
export { readEcmaProjectConfig } from './languages/ecmascript/config';
export type {
  EcmaProjectConfig,
  PackageManifest,
  TsConfigPaths,
} from './languages/ecmascript/config';
export type {
  FileFacts,
  LanguageExtractor,
  RawCall,
  RawDef,
  RawDiagnostic,
  RawExport,
  RawImport,
  RawImportedName,
  RawReference,
} from './languages/language';

// CLI
export { runCli } from './cli/run';
export type { CliIo } from './cli/run';

// Errors
export { AmbiguousNodeError, IndexerError, NodeNotFoundError } from './errors';
