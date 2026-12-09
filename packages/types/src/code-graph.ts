import { z } from 'zod';

// ============================================================
//  Const Objects (Not Enums!)
// ============================================================

export const CODE_NODE_KIND = {
  PROJECT: 'project',
  FOLDER: 'folder',
  FILE: 'file',
  CLASS: 'class',
  FUNCTION: 'function',
  METHOD: 'method',
  /** A module-level variable or constant: a registry, a table, a setting. */
  VARIABLE: 'variable',
} as const;

export type CodeNodeKind = (typeof CODE_NODE_KIND)[keyof typeof CODE_NODE_KIND];

/**
 * Edge kinds.
 * `references`: the source uses the target as a value without calling it: a function or
 * class stored in a table, passed as an argument or assigned, or a module-level variable
 * that is read.
 * `loads-script`, `loads-style`, `links-to`: an HTML file to the script it loads
 * (`<script src>`), the stylesheet it loads (`<link rel="stylesheet">`) and the page it
 * links to (`<a href>`, `<iframe src>`), when that is a file of the project.
 */
export const CODE_EDGE_KIND = {
  IMPORTS: 'imports',
  CALLS: 'calls',
  INHERITS: 'inherits',
  REFERENCES: 'references',
  LOADS_SCRIPT: 'loads-script',
  LOADS_STYLE: 'loads-style',
  LINKS_TO: 'links-to',
} as const;

export type CodeEdgeKind = (typeof CODE_EDGE_KIND)[keyof typeof CODE_EDGE_KIND];

export const CODE_LANGUAGE = {
  PYTHON: 'python',
  JAVASCRIPT: 'javascript',
  TYPESCRIPT: 'typescript',
  HTML: 'html',
  /** A stylesheet: a file block with nothing inside, so that an HTML file can load it. */
  CSS: 'css',
} as const;

export type CodeLanguage = (typeof CODE_LANGUAGE)[keyof typeof CODE_LANGUAGE];

/**
 * `exact`: resolved through the code's own bindings (a definition in scope, a resolved
 * project import, a member of the class or its resolved bases).
 * `heuristic`: matched by name only.
 */
export const EDGE_CONFIDENCE = {
  EXACT: 'exact',
  HEURISTIC: 'heuristic',
} as const;

export type EdgeConfidence = (typeof EDGE_CONFIDENCE)[keyof typeof EDGE_CONFIDENCE];

/** ID scheme prefixes. A file's scheme is its language; folders and the project have their own. */
export const CODE_ID_SCHEME = {
  PROJECT: 'project',
  FOLDER: 'dir',
  PYTHON: 'py',
  JAVASCRIPT: 'js',
  TYPESCRIPT: 'ts',
  HTML: 'html',
  CSS: 'css',
} as const;

export type CodeIdScheme = (typeof CODE_ID_SCHEME)[keyof typeof CODE_ID_SCHEME];

const LANGUAGE_SCHEME: Record<CodeLanguage, CodeIdScheme> = {
  python: CODE_ID_SCHEME.PYTHON,
  javascript: CODE_ID_SCHEME.JAVASCRIPT,
  typescript: CODE_ID_SCHEME.TYPESCRIPT,
  html: CODE_ID_SCHEME.HTML,
  css: CODE_ID_SCHEME.CSS,
};

/** The single project node's ID. */
export const PROJECT_NODE_ID = 'project:.';

/** Separator between a file ID and a symbol's qualified name. */
const SYMBOL_SEPARATOR = '::';

// ============================================================
//  ID Generation
// ============================================================

/**
 * Creates a folder node ID.
 * @param path - POSIX path relative to the project root, e.g. `src/app`.
 * @returns The stable folder ID, e.g. `dir:src/app`.
 */
export function createFolderNodeId(path: string): string {
  return `${CODE_ID_SCHEME.FOLDER}:${path}`;
}

/**
 * Creates a file node ID.
 * @param language - The file's language.
 * @param path - POSIX path relative to the project root, e.g. `src/app/parser.py`.
 * @returns The stable file ID, e.g. `py:src/app/parser.py`.
 */
export function createFileNodeId(language: CodeLanguage, path: string): string {
  return `${LANGUAGE_SCHEME[language]}:${path}`;
}

/**
 * Creates a symbol (class, function, method) node ID.
 * @param fileId - The ID of the file that defines the symbol.
 * @param qualifiedName - Dotted name inside the file, e.g. `Parser.parse`. A repeated
 *   name in one scope carries a `~2`, `~3` suffix in source order.
 * @returns The stable symbol ID, e.g. `py:src/app/parser.py::Parser.parse`.
 */
export function createSymbolNodeId(fileId: string, qualifiedName: string): string {
  return `${fileId}${SYMBOL_SEPARATOR}${qualifiedName}`;
}

/**
 * Creates an edge ID. There is one edge per (kind, source, target) triple.
 * @param kind - The edge kind.
 * @param source - The source node ID.
 * @param target - The target node ID.
 * @returns A deterministic edge ID.
 */
export function createCodeEdgeId(kind: CodeEdgeKind, source: string, target: string): string {
  return `${kind}:${source}->${target}`;
}

export interface ParsedCodeNodeId {
  scheme: CodeIdScheme;
  /** POSIX path relative to the project root; `.` for the project node. */
  path: string;
  /** Dotted name inside the file, or null for project, folder and file IDs. */
  qualifiedName: string | null;
}

const SCHEMES: readonly string[] = Object.values(CODE_ID_SCHEME);

function isCodeIdScheme(value: string): value is CodeIdScheme {
  return SCHEMES.includes(value);
}

/**
 * Splits a node ID into its parts.
 * @param id - A node ID such as `py:src/app/parser.py::Parser.parse`.
 * @returns The parts, or null when the ID is not well formed.
 */
export function parseCodeNodeId(id: string): ParsedCodeNodeId | null {
  const colon = id.indexOf(':');
  if (colon <= 0) return null;
  const scheme = id.slice(0, colon);
  if (!isCodeIdScheme(scheme)) return null;
  const rest = id.slice(colon + 1);
  const separator = rest.indexOf(SYMBOL_SEPARATOR);
  if (separator === -1) {
    return rest.length === 0 ? null : { scheme, path: rest, qualifiedName: null };
  }
  const path = rest.slice(0, separator);
  const qualifiedName = rest.slice(separator + SYMBOL_SEPARATOR.length);
  if (path.length === 0 || qualifiedName.length === 0) return null;
  return { scheme, path, qualifiedName };
}

// ============================================================
//  Interfaces
// ============================================================

export interface SourceRange {
  /** 1-based, inclusive. */
  startLine: number;
  /** 1-based, inclusive. */
  endLine: number;
  /** UTF-8 byte offset in the file on disk. */
  startByte: number;
  /** UTF-8 byte offset in the file on disk, exclusive. */
  endByte: number;
}

/**
 * What happened to the call sites directly inside a node (not inside its children).
 * `total = resolved + ambiguous + unmatched`.
 */
export interface CallStats {
  total: number;
  /** Produced a `calls` edge. */
  resolved: number;
  /** A project definition has that name but the target could not be chosen. Dropped. */
  ambiguous: number;
  /** No project definition has that name: builtins, third-party code, parameters. */
  unmatched: number;
}

export interface CodeNode {
  /** Stable ID derived from the code, never random. */
  id: string;
  kind: CodeNodeKind;
  /** Null only for the project node. */
  parentId: string | null;
  label: string;
  /** Null for project and folder. */
  language: CodeLanguage | null;
  /** POSIX path relative to the project root; empty for the project node. */
  path: string;
  /** Null for project and folder; the whole file for a file node. */
  range: SourceRange | null;
  /** Number of direct children, so a UI can lazy-load a level. */
  childCount: number;
  /** Hash of the node's source text. Null for project and folder. */
  hash: string | null;
  /** Null for project and folder. */
  callStats: CallStats | null;
  /** Parameters and return annotation for a function; the base list for a class. */
  signature?: string;
  decorators?: string[];
}

export interface CodeEdge {
  id: string;
  source: string;
  target: string;
  kind: CodeEdgeKind;
  confidence: EdgeConfidence;
  /** 1-based lines in the source node's file where the relation occurs, ascending. */
  lines: number[];
}

/** An import that did not resolve to a file in the project (stdlib, third-party). */
export interface ExternalImport {
  /** ID of the importing file node. */
  source: string;
  /** The module as written, e.g. `numpy.linalg` or `..missing` for a relative import. */
  module: string;
  line: number;
}

export interface CodeDiagnostic {
  /** POSIX path relative to the project root. */
  path: string;
  line: number;
  message: string;
}

/**
 * A code graph derived from a project folder. It holds no timestamps and no absolute
 * paths, and nodes and edges are sorted by ID, so the same folder gives the same JSON.
 */
export interface CodeGraph {
  version: '1.0';
  rootId: string;
  /** Name of the indexed folder. */
  rootName: string;
  nodes: CodeNode[];
  edges: CodeEdge[];
  externalImports: ExternalImport[];
  diagnostics: CodeDiagnostic[];
}

// ============================================================
//  Zod Schemas (Mirror Every Interface)
// ============================================================

export const CodeNodeKindSchema = z.enum([
  'project',
  'folder',
  'file',
  'class',
  'function',
  'method',
  'variable',
]);

export const CodeEdgeKindSchema = z.enum([
  'imports',
  'calls',
  'inherits',
  'references',
  'loads-script',
  'loads-style',
  'links-to',
]);

export const CodeLanguageSchema = z.enum(['python', 'javascript', 'typescript', 'html', 'css']);

export const EdgeConfidenceSchema = z.enum(['exact', 'heuristic']);

export const SourceRangeSchema = z.object({
  startLine: z.number().int().min(1),
  endLine: z.number().int().min(1),
  startByte: z.number().int().min(0),
  endByte: z.number().int().min(0),
});

export const CallStatsSchema = z.object({
  total: z.number().int().min(0),
  resolved: z.number().int().min(0),
  ambiguous: z.number().int().min(0),
  unmatched: z.number().int().min(0),
});

export const CodeNodeSchema = z.object({
  id: z.string().min(1),
  kind: CodeNodeKindSchema,
  parentId: z.string().nullable(),
  label: z.string(),
  language: CodeLanguageSchema.nullable(),
  path: z.string(),
  range: SourceRangeSchema.nullable(),
  childCount: z.number().int().min(0),
  hash: z.string().nullable(),
  callStats: CallStatsSchema.nullable(),
  signature: z.string().optional(),
  decorators: z.array(z.string()).optional(),
});

export const CodeEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
  kind: CodeEdgeKindSchema,
  confidence: EdgeConfidenceSchema,
  lines: z.array(z.number().int().min(1)),
});

export const ExternalImportSchema = z.object({
  source: z.string().min(1),
  module: z.string().min(1),
  line: z.number().int().min(1),
});

export const CodeDiagnosticSchema = z.object({
  path: z.string(),
  line: z.number().int().min(1),
  message: z.string(),
});

export const CodeGraphSchema = z.object({
  version: z.literal('1.0'),
  rootId: z.string().min(1),
  rootName: z.string(),
  nodes: z.array(CodeNodeSchema),
  edges: z.array(CodeEdgeSchema),
  externalImports: z.array(ExternalImportSchema),
  diagnostics: z.array(CodeDiagnosticSchema),
});

// ============================================================
//  Type Guards
// ============================================================

/**
 * Checks if the given data matches the CodeGraph schema.
 * @param data - Unknown data to validate.
 * @returns True if the data is a valid CodeGraph.
 */
export function isCodeGraph(data: unknown): data is CodeGraph {
  return CodeGraphSchema.safeParse(data).success;
}

/**
 * Checks if the given data matches the CodeNode schema.
 * @param data - Unknown data to validate.
 * @returns True if the data is a valid CodeNode.
 */
export function isCodeNode(data: unknown): data is CodeNode {
  return CodeNodeSchema.safeParse(data).success;
}

/**
 * Checks if the given data matches the CodeEdge schema.
 * @param data - Unknown data to validate.
 * @returns True if the data is a valid CodeEdge.
 */
export function isCodeEdge(data: unknown): data is CodeEdge {
  return CodeEdgeSchema.safeParse(data).success;
}
