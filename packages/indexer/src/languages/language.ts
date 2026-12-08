import type { CodeLanguage, SourceRange } from '@flowcode/types';

/**
 * Facts read from one file with no knowledge of any other file. Extraction is pure, so a
 * file's facts can be recomputed alone when that file changes; names are resolved across
 * files in a second pass.
 */
export interface FileFacts {
  /** POSIX path relative to the project root. */
  path: string;
  language: CodeLanguage;
  range: SourceRange;
  hash: string;
  /** Definitions in source order; a parent always comes before its children. */
  defs: RawDef[];
  imports: RawImport[];
  calls: RawCall[];
  diagnostics: RawDiagnostic[];
}

export interface RawDef {
  /** Dotted name inside the file, with `~n` on a repeated name: `Parser.parse`, `f~2`. */
  qualifiedName: string;
  /** Qualified name of the enclosing definition, or null at module level. */
  parent: string | null;
  kind: 'class' | 'function' | 'method';
  name: string;
  range: SourceRange;
  hash: string;
  signature?: string;
  decorators?: string[];
  /** Base classes as dotted names. Empty for functions. */
  bases: RawReference[];
  /** Parameters and assigned names, which shadow outer names. Empty for classes. */
  locals: string[];
}

export interface RawReference {
  /** A dotted name split into parts: `pkg.mod.Base` is `['pkg', 'mod', 'Base']`. */
  parts: string[];
  line: number;
}

/**
 * How the callee expression starts.
 * `name`: a plain dotted name such as `self.parse` or `Parser`.
 * `super`: `super().method`.
 * `dynamic`: anything else (`make().run`, `items[0].run`), where the receiver is unknown.
 */
export const CALL_RECEIVER = {
  NAME: 'name',
  SUPER: 'super',
  DYNAMIC: 'dynamic',
} as const;

export type CallReceiver = (typeof CALL_RECEIVER)[keyof typeof CALL_RECEIVER];

export interface RawCall {
  /**
   * The dotted callee. For `name` it includes the root (`['self', 'parse']`); for `super`
   * and `dynamic` it holds only the attribute chain after the receiver. Empty when the
   * callee has no name at all (`handlers[0]()`).
   */
  parts: string[];
  receiver: CallReceiver;
  line: number;
  /** Qualified name of the innermost enclosing definition, or null at module level. */
  scope: string | null;
}

export interface RawImport {
  /** Dotted module, empty for `from . import x`. */
  module: string;
  /** Leading dots of a relative import; 0 for an absolute import. */
  level: number;
  /** Names of a `from` import; null for a plain `import module`. */
  names: RawImportedName[] | null;
  /** True for `from module import *`. */
  wildcard: boolean;
  /** Alias of a plain import (`import a.b as c`). */
  alias: string | null;
  line: number;
}

export interface RawImportedName {
  name: string;
  alias: string | null;
}

export interface RawDiagnostic {
  line: number;
  message: string;
}

/** Reads the facts of one file of one language. */
export interface LanguageExtractor {
  language: CodeLanguage;
  /** File extensions with the leading dot, lower case. */
  extensions: readonly string[];
  /**
   * @param path - POSIX path relative to the project root.
   * @param text - The file's content as read from disk.
   */
  extract(path: string, text: string): FileFacts;
}
