import { LANGUAGE_FAMILY } from '../../resolve/rules';
import type { ImportBinder, LanguageRules, ResolvedModule } from '../../resolve/rules';
import type { ProjectScopes } from '../../resolve/scopes';
import type { RawImport } from '../language';

import { PYTHON_BUILTINS, isCommonMethodName } from './builtins';
import { PythonModuleIndex } from './modules';

const SELF_NAMES: ReadonlySet<string> = new Set(['self', 'cls']);

/**
 * The rules of Python for the cross-file pass.
 * @param paths - POSIX paths of every Python file, relative to the project root.
 * @param scopes - The sub-projects of the project.
 */
export function createPythonRules(paths: readonly string[], scopes?: ProjectScopes): LanguageRules {
  const modules = new PythonModuleIndex(paths, scopes);
  return {
    family: LANGUAGE_FAMILY.PYTHON,
    selfNames: SELF_NAMES,
    classBodyIsScope: true,
    nearestDefinitionWins: false,
    superCallName: null,
    importsSubmodules: true,
    isBuiltinCallable: (name) => PYTHON_BUILTINS.has(name),
    // Python reaches its standard objects through imports, which bind the name.
    isGlobalObject: () => false,
    isCommonMethodName,
    resolveImport: (fromPath, statement) =>
      modules.resolve(fromPath, statement.module, statement.level),
    submodule: (packageDir, name) => modules.submodule(packageDir, name),
    bindImport,
    externalName: (statement) => '.'.repeat(statement.level) + statement.module,
  };
}

function bindImport(
  statement: RawImport,
  module: ResolvedModule | null,
  binder: ImportBinder,
): void {
  if (statement.names === null) {
    bindPlainImport(statement, module, binder);
    return;
  }
  for (const { name, alias } of statement.names) {
    binder.bind(alias ?? name, module ? { type: 'member', module, name } : { type: 'external' });
  }
  if (statement.wildcard && module) {
    for (const name of binder.publicNames(module)) {
      binder.bind(name, { type: 'member', module, name });
    }
  }
}

/** `import a.b.c` binds `a`; `import a.b.c as m` binds `m` to the module `a.b.c`. */
function bindPlainImport(
  statement: RawImport,
  module: ResolvedModule | null,
  binder: ImportBinder,
): void {
  if (statement.alias !== null) {
    binder.bind(statement.alias, module ? { type: 'module', module } : { type: 'external' });
    return;
  }
  const [top] = statement.module.split('.');
  if (top === undefined || top === '') return;
  const root = binder.resolve(top, 0);
  binder.bind(top, root ? { type: 'module', module: root } : { type: 'external' });
}
