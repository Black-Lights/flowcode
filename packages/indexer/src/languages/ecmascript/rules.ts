import { LANGUAGE_FAMILY } from '../../resolve/rules';
import type { ImportBinder, LanguageRules, ResolvedModule } from '../../resolve/rules';
import type { ProjectScopes } from '../../resolve/scopes';
import type { RawImport } from '../language';

import { ECMA_GLOBAL_CALLABLES, ECMA_GLOBAL_OBJECTS, isCommonEcmaMethodName } from './builtins';
import type { EcmaProjectConfig } from './config';
import { EcmaModuleIndex } from './modules';

const SELF_NAMES: ReadonlySet<string> = new Set(['this']);

/**
 * The rules of JavaScript and TypeScript for the cross-file pass. The two languages are
 * one family: a `.ts` file imports a `.js` file and the other way round.
 * @param paths - POSIX paths of every JavaScript and TypeScript file, relative to the project root.
 * @param config - Manifests and path aliases of the project.
 * @param scopes - The sub-projects of the project.
 */
export function createEcmaRules(
  paths: readonly string[],
  config: EcmaProjectConfig,
  scopes?: ProjectScopes,
): LanguageRules {
  const modules = new EcmaModuleIndex(paths, config, scopes);
  return {
    family: LANGUAGE_FAMILY.ECMASCRIPT,
    selfNames: SELF_NAMES,
    classBodyIsScope: false,
    nearestDefinitionWins: true,
    superCallName: 'constructor',
    importsSubmodules: false,
    isBuiltinCallable: (name) => ECMA_GLOBAL_CALLABLES.has(name),
    isGlobalObject: (name) => ECMA_GLOBAL_OBJECTS.has(name),
    isCommonMethodName: isCommonEcmaMethodName,
    resolveImport: (fromPath, statement) => modules.resolve(fromPath, statement.module),
    submodule: () => null,
    bindImport,
    externalName: (statement) => statement.module,
  };
}

function bindImport(
  statement: RawImport,
  module: ResolvedModule | null,
  binder: ImportBinder,
): void {
  const reexport = statement.reexport === true;

  // `import * as ns from`, `export * as ns from`, `const ns = require()`.
  if (statement.alias !== null) {
    const binding = module
      ? ({ type: 'module', module } as const)
      : ({ type: 'external' } as const);
    if (reexport) binder.reexport(statement.alias, binding);
    else binder.bind(statement.alias, binding);
  }
  // `import d, { a as b } from`; a default import is the member named `default`.
  for (const { name, alias } of statement.names ?? []) {
    const binding = module
      ? ({ type: 'member', module, name } as const)
      : ({ type: 'external' } as const);
    if (reexport) binder.reexport(alias ?? name, binding);
    else binder.bind(alias ?? name, binding);
  }
  // `export * from`.
  if (statement.wildcard && reexport && module) binder.reexportAll(module);
}
