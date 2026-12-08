import type { CodeLanguage, EdgeConfidence } from '@flowcode/types';

import type { RawImport } from '../languages/language';

/**
 * What the cross-file pass needs to know about a language. Symbol tables and edge
 * resolution are written once against this interface; each language family supplies its
 * own scoping rules, built-in names and way of finding the file an import names.
 */

/** Languages whose files can import each other share a family and one set of rules. */
export const LANGUAGE_FAMILY = {
  PYTHON: 'python',
  ECMASCRIPT: 'ecmascript',
} as const;

export type LanguageFamily = (typeof LANGUAGE_FAMILY)[keyof typeof LANGUAGE_FAMILY];

export const FAMILY_OF: Partial<Record<CodeLanguage, LanguageFamily>> = {
  python: LANGUAGE_FAMILY.PYTHON,
  javascript: LANGUAGE_FAMILY.ECMASCRIPT,
  typescript: LANGUAGE_FAMILY.ECMASCRIPT,
};

/** Where a module name points inside the project. */
export interface ModuleLocation {
  /** The module's file, or null for a package that has no file of its own. */
  file: string | null;
  /** The package folder, when the module is a package whose submodules can be named. */
  packageDir: string | null;
}

export interface ResolvedModule extends ModuleLocation {
  confidence: EdgeConfidence;
}

/** What an import statement binds a local name to. */
export type Binding =
  | { type: 'module'; module: ResolvedModule }
  /** A name taken from a module: resolved when used, because it may be a re-export. */
  | { type: 'member'; module: ResolvedModule; name: string }
  | { type: 'external' };

/** What a language's import statement can do to the file that holds it. */
export interface ImportBinder {
  /** Binds a name in the file's module scope. */
  bind(name: string, binding: Binding): void;
  /** Makes a name importable from the file without binding it in the file. */
  reexport(name: string, binding: Binding): void;
  /** Makes every name of a module importable from the file (`export * from`). */
  reexportAll(module: ResolvedModule): void;
  /** Resolves another module name as written in the same file. */
  resolve(module: string, level: number): ResolvedModule | null;
  /** The names a module makes available to a wildcard import. */
  publicNames(module: ModuleLocation): string[];
}

export interface LanguageRules {
  family: LanguageFamily;
  /** Names that stand for the instance or the class inside a method: `self`, `cls`, `this`. */
  selfNames: ReadonlySet<string>;
  /**
   * Whether a name defined in a class body is visible, unqualified, to code written
   * directly in that body. True for Python; in JavaScript a member is never a bare name.
   */
  classBodyIsScope: boolean;
  /**
   * Which definition a name means when one scope defines it more than once. False: the
   * last one, as in Python, where a later `def` replaces an earlier one. True: the nearest
   * one written before the use, which is what block scoping gives when two blocks of one
   * function each declare a helper of the same name.
   */
  nearestDefinitionWins: boolean;
  /**
   * The method `super()` calls when it is called like a function, or null when the
   * language has no such form (Python writes `super().__init__()`).
   */
  superCallName: string | null;
  /** Whether importing a name from a package also depends on a submodule of that name. */
  importsSubmodules: boolean;
  /** A function that exists without being defined or imported: `len`, `parseInt`. */
  isBuiltinCallable(name: string): boolean;
  /** An object that exists without being defined or imported: `console`, `Math`. */
  isGlobalObject(name: string): boolean;
  /** A method name so common outside the project that a name match would be a coin toss. */
  isCommonMethodName(name: string): boolean;
  /** Finds the project file an import statement names, or null when it leaves the project. */
  resolveImport(fromPath: string, statement: RawImport): ResolvedModule | null;
  /** Looks up a submodule of a package, for languages that have them. */
  submodule(packageDir: string, name: string): ModuleLocation | null;
  /** Applies what one import statement binds or re-exports. */
  bindImport(statement: RawImport, module: ResolvedModule | null, binder: ImportBinder): void;
  /** How an import that left the project is written in `externalImports`. */
  externalName(statement: RawImport): string;
}
