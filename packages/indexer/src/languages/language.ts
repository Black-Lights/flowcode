import type { CodeLanguage, SourceRange } from '@flowcode/types';

/**
 * The version of the facts an extractor produces. Facts are kept on disk between runs
 * (`.flowcode/cache/`), and a cache written by another version is thrown away. Change it
 * whenever `FileFacts` or what any extractor puts into it changes; `facts-version.test.ts`
 * fails until you do.
 */
export const FACTS_VERSION = '2026-12-09.2';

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
  /**
   * Names used as a value: read, stored, passed or assigned, but not called. Only names
   * that can mean something outside the function they are in are kept (a module-level
   * name, an imported name, `self.x`), one entry per scope and name.
   */
  refs: RawRef[];
  diagnostics: RawDiagnostic[];
  /**
   * Names the file exports under a name other than the definition's own: `export default
   * App`, `export { a as b }`. Absent for languages where every module-level name can be
   * imported as it is.
   */
  exports?: RawExport[];
  /** What an HTML file loads and links to, as written. Absent for other languages. */
  links?: RawLink[];
}

/** The edge kinds an HTML file gives. */
export const LINK_KIND = {
  SCRIPT: 'loads-script',
  STYLE: 'loads-style',
  PAGE: 'links-to',
} as const;

export type LinkKind = (typeof LINK_KIND)[keyof typeof LINK_KIND];

/** One `<script src>`, `<link rel="stylesheet" href>`, `<a href>` or `<iframe src>`. */
export interface RawLink {
  kind: LinkKind;
  /** The address as written in the attribute, entities decoded. */
  target: string;
  /** 1-based line of the tag. */
  line: number;
}

export interface RawExport {
  /** The name importers use; `default` for a default export. */
  exported: string;
  /** The module-level name it stands for. */
  local: string;
}

export interface RawDef {
  /** Dotted name inside the file, with `~n` on a repeated name: `Parser.parse`, `f~2`. */
  qualifiedName: string;
  /** Qualified name of the enclosing definition, or null at module level. */
  parent: string | null;
  /**
   * `variable`: a name assigned at module level. It is always a child of the file, holds
   * no definitions, and owns the calls and uses written in its value.
   */
  kind: 'class' | 'function' | 'method' | 'variable';
  name: string;
  range: SourceRange;
  hash: string;
  signature?: string;
  decorators?: string[];
  /** Base classes as dotted names. Empty for functions. */
  bases: RawReference[];
  /** Parameters and assigned names, which shadow outer names. Empty for classes. */
  locals: string[];
  /**
   * True for a function that is a property of an object literal (`{ run() {} }`). It can
   * be called on a value (`service.run()`) but its name is not in scope as a bare name.
   */
  property?: boolean;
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

/** A dotted name used as a value in one scope. */
export interface RawRef {
  /** The dotted name, with its root: `['EFFECTS']`, `['rules', 'keep']`, `['self', 'run']`. */
  parts: string[];
  /** 1-based lines of the uses, ascending. */
  lines: number[];
  /** Qualified name of the definition the uses belong to, or null at module level. */
  scope: string | null;
}

export interface RawImport {
  /**
   * The module as the language names it: dotted for Python (empty for `from . import x`),
   * the specifier string for JavaScript and TypeScript (`./cart`, `@scope/pkg`).
   */
  module: string;
  /** Leading dots of a relative import; 0 for an absolute import. */
  level: number;
  /** Names of a `from` import; null for a plain `import module`. */
  names: RawImportedName[] | null;
  /** True for `from module import *`. */
  wildcard: boolean;
  /** Alias of a plain import (`import a.b as c`) or of a namespace (`import * as ns`). */
  alias: string | null;
  line: number;
  /**
   * True when the statement exports what it names without binding it in the file
   * (`export { a } from './m'`, `export * from './m'`).
   */
  reexport?: boolean;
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
