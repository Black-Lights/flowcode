import { createFileNodeId, createSymbolNodeId } from '@flowcode/types';
import type { EdgeConfidence } from '@flowcode/types';

import type { FileFacts, RawDef, RawImport } from '../languages/language';

import { FAMILY_OF } from './rules';
import type {
  Binding,
  LanguageFamily,
  LanguageRules,
  ModuleLocation,
  ResolvedModule,
} from './rules';
import { ProjectScopes, isTestPath } from './scopes';

/** Key of the module scope in `FileSymbols.members`. */
const MODULE_SCOPE = '';

/** What a name refers to. */
export type Target =
  | { type: 'def'; file: FileSymbols; def: RawDef; confidence: EdgeConfidence }
  | { type: 'module'; location: ModuleLocation; confidence: EdgeConfidence }
  | { type: 'external' };

export type DefTarget = Extract<Target, { type: 'def' }>;

/** A definition a name could mean, and whether a name match from the caller may lead to it. */
export interface NameMatch {
  target: DefTarget;
  reachable: boolean;
}

export interface ResolvedImport {
  statement: RawImport;
  /** Null when the module is not in the project. */
  module: ResolvedModule | null;
}

export interface FileSymbols {
  facts: FileFacts;
  /** The rules of the file's language. */
  rules: LanguageRules;
  /** ID of the file node. */
  id: string;
  /** The sub-project the file belongs to. */
  scope: string;
  /** True for test code, which code outside the tests is never matched to by name. */
  test: boolean;
  defs: Map<string, RawDef>;
  /**
   * Scope (qualified name, or empty for the module) to the definitions directly inside it
   * by name. When a name is defined twice the last one wins, as it does at run time.
   */
  members: Map<string, Map<string, RawDef>>;
  /** Every definition of a name a scope defines more than once, by `scope\0name`, in source order. */
  repeated: Map<string, RawDef[]>;
  locals: Map<string, ReadonlySet<string>>;
  bindings: Map<string, Binding>;
  /** Names importable from the file that it does not bind: `export { a } from './m'`. */
  reexports: Map<string, Binding>;
  /** Modules whose every name is importable from the file: `export * from './m'`. */
  reexportedModules: ResolvedModule[];
  /** Exported name to the module-level name it stands for: `default`, `export { a as b }`. */
  exportAliases: Map<string, string>;
  /** Functions that are properties of object literals, which a value can be called with. */
  properties: RawDef[];
  /**
   * Module-level variables by name. They are kept apart from `members`: a variable is
   * something a name can be read from, never something a call resolves to.
   */
  variables: Map<string, RawDef>;
  imports: ResolvedImport[];
}

export interface ResolvedBase {
  target: DefTarget;
  line: number;
}

export const NAME_STATUS = {
  RESOLVED: 'resolved',
  UNBOUND: 'unbound',
  SHADOWED: 'shadowed',
  OPAQUE: 'opaque',
  NO_MEMBER: 'no-member',
} as const;

/**
 * The result of resolving a dotted name in a scope.
 * `resolved`: every part was followed to a target.
 * `unbound`: the first part is not bound anywhere in the file (a builtin, or a module
 *   variable that is not a definition).
 * `shadowed`: the first part is a parameter or local variable of an enclosing function.
 * `opaque`: the first part is imported from the project but is not a definition there.
 * `no-member`: `parts[index]` was not found on `owner`.
 */
export type NameResolution =
  | { status: 'resolved'; target: Target }
  | { status: 'unbound' }
  | { status: 'shadowed' }
  | { status: 'opaque' }
  | { status: 'no-member'; owner: Target; index: number };

/**
 * Symbol tables for a whole project and the rules for resolving a name to a definition.
 * What differs between languages (scoping, built-in names, how an import finds its file)
 * comes from each file's `LanguageRules`. Names are only ever matched inside one language
 * family: a Python call is never linked to a TypeScript method of the same name.
 */
export class ProjectSymbols {
  readonly files: FileSymbols[];
  private readonly byPath = new Map<string, FileSymbols>();
  private readonly methodsByName = new Map<string, DefTarget[]>();
  private readonly classesByName = new Map<string, DefTarget[]>();
  private readonly topLevelByName = new Map<string, DefTarget[]>();
  /**
   * Resolved bases by class. The key is the class's node ID, not its `RawDef`: two files
   * with the same content share their facts, so one `RawDef` can be a class of each.
   */
  private readonly bases = new Map<string, ResolvedBase[] | null>();
  /** For each sub-project, the sub-projects a name match from it may reach. */
  private readonly visible = new Map<string, Set<string>>();

  /**
   * @param facts - Facts of every indexed file.
   * @param rules - The rules of each language family present in the project.
   * @param scopes - The sub-projects of the project.
   */
  constructor(
    facts: readonly FileFacts[],
    private readonly rules: ReadonlyMap<LanguageFamily, LanguageRules>,
    private readonly scopes: ProjectScopes = new ProjectScopes(),
  ) {
    this.files = [];
    for (const file of facts) {
      const family = FAMILY_OF[file.language];
      const fileRules = family === undefined ? undefined : rules.get(family);
      // A file of a language with no rules has nodes but takes no part in resolution.
      if (fileRules) this.files.push(createFileSymbols(file, fileRules, scopes.of(file.path)));
    }
    for (const file of this.files) {
      this.byPath.set(file.facts.path, file);
      this.indexNames(file);
    }
    // Bindings need every file's definitions, for `from module import *`.
    for (const file of this.files) this.bindImports(file);
    for (const file of this.files) this.noteImportedScopes(file);
  }

  /**
   * Whether a name match from `file` may lead to `target`. A name match is a guess, so it
   * stays close to home: inside the caller's own sub-project, or in a sub-project the
   * caller's sub-project imports from.
   */
  private canReach(file: FileSymbols, target: FileSymbols): boolean {
    if (file.scope === target.scope) return true;
    return this.visible.get(file.scope)?.has(target.scope) === true;
  }

  /** A sub-project sees the sub-projects its files import from. */
  private noteImportedScopes(file: FileSymbols): void {
    if (this.scopes.single) return;
    for (const { module } of file.imports) {
      const place = module?.file ?? (module?.packageDir == null ? null : `${module.packageDir}/`);
      if (place === null) continue;
      const scope = this.scopes.of(place);
      if (scope === file.scope) continue;
      const seen = this.visible.get(file.scope);
      if (seen) seen.add(scope);
      else this.visible.set(file.scope, new Set([scope]));
    }
  }

  /** The node ID of a definition. */
  defId(target: DefTarget): string {
    return createSymbolNodeId(target.file.id, target.def.qualifiedName);
  }

  /** The node ID of a project file. */
  fileId(path: string): string | null {
    return this.byPath.get(path)?.id ?? null;
  }

  /**
   * Project methods with this name that code at the given place could be calling. A
   * method of a class defined inside a function is left out unless the call is inside
   * that same function, because instances of such a class do not normally leave it.
   * @param file - The file the call is in.
   * @param scope - Qualified name of the call's innermost enclosing definition, or null.
   */
  methodsNamed(name: string, file: FileSymbols, scope: string | null): NameMatch[] {
    const methods = (this.methodsByName.get(key(file.rules, name)) ?? []).filter((method) => {
      // A function on an object literal is usually returned from where it is written.
      if (method.def.property === true) return true;
      const owner = localOwner(method);
      if (owner === null) return true;
      return (
        method.file === file && scope !== null && (scope === owner || scope.startsWith(`${owner}.`))
      );
    });
    return this.matchesFor(file, methods);
  }

  /** Functions and classes defined at module level with this name, in any file of the family. */
  topLevelNamed(name: string, file: FileSymbols): readonly NameMatch[] {
    return this.matchesFor(file, this.topLevelByName.get(key(file.rules, name)) ?? []);
  }

  /**
   * Turns the definitions that share a name into what a name match from `file` can choose
   * between.
   *
   * - Code outside the tests does not see definitions in test files at all: a fake
   *   written for a test shares its method names with the real thing on purpose.
   * - The same definition in several copies of one project (the same path inside each
   *   sub-project, the same qualified name) is one candidate, not several: the copy the
   *   caller can reach stands for it. Without this, a folder with twelve copies of a
   *   project would have twelve candidates for every name and no match at all.
   * - A candidate is `reachable` when it is in the caller's sub-project or in one that
   *   sub-project imports from. A name match never leads anywhere else. An unreachable
   *   candidate still counts as a second candidate: two unrelated sub-projects that each
   *   define `commit` do not make the name unique in either.
   */
  private matchesFor(file: FileSymbols, candidates: readonly DefTarget[]): NameMatch[] {
    const visible = candidates.filter((candidate) => !candidate.file.test || file.test);
    if (this.scopes.single) return visible.map((target) => ({ target, reachable: true }));

    const byCopy = new Map<string, NameMatch>();
    for (const target of visible) {
      const inScope = target.file.facts.path.slice(target.file.scope.length);
      const copy = `${inScope}\u0000${target.def.qualifiedName}`;
      const reachable = this.canReach(file, target.file);
      const known = byCopy.get(copy);
      // The caller's own copy stands for the group; failing that, one it can reach.
      if (!known || target.file.scope === file.scope || (reachable && !known.reachable)) {
        if (known?.target.file.scope === file.scope) continue;
        byCopy.set(copy, { target, reachable });
      }
    }
    return [...byCopy.values()];
  }

  /**
   * Resolves a dotted name as Python would at the given place.
   * @param file - The file the name appears in.
   * @param scope - Qualified name of the innermost enclosing definition, or null.
   * @param parts - The dotted name, split.
   * @param line - The line of the use, for languages where the nearest definition wins.
   */
  resolveName(
    file: FileSymbols,
    scope: string | null,
    parts: readonly string[],
    line?: number,
  ): NameResolution {
    const [root, ...rest] = parts;
    if (root === undefined) return { status: NAME_STATUS.UNBOUND };

    const start = this.resolveRoot(file, scope, root, line);
    if (start === NAME_STATUS.UNBOUND) return { status: NAME_STATUS.UNBOUND };
    if (start === NAME_STATUS.SHADOWED) return { status: NAME_STATUS.SHADOWED };
    if (start === NAME_STATUS.OPAQUE) return { status: NAME_STATUS.OPAQUE };

    let target = start;
    for (const [offset, name] of rest.entries()) {
      const next = this.memberOf(target, name);
      if (!next) return { status: NAME_STATUS.NO_MEMBER, owner: target, index: offset + 1 };
      target = next;
    }
    return { status: NAME_STATUS.RESOLVED, target };
  }

  /**
   * Follows a dotted name that is used as a value (read, stored, passed) to the
   * definition it stands for. Unlike `resolveName` it also finds module-level variables,
   * and it stops at the last definition the name reaches: `Kind.RASTER.label` leads to
   * the class `Kind`, `EFFECTS.get` to the variable `EFFECTS`.
   * @returns The definition, or null when the name leads to none (a local, a builtin, a
   *   module, something outside the project).
   */
  resolveValue(
    file: FileSymbols,
    scope: string | null,
    parts: readonly string[],
    line?: number,
  ): DefTarget | null {
    const [root, ...rest] = parts;
    if (root === undefined) return null;

    if (file.rules.selfNames.has(root)) {
      const [member] = rest;
      const owner = this.enclosingClass(file, scope);
      return owner && member !== undefined ? this.classMember(owner, member) : null;
    }

    const start = this.resolveRoot(file, scope, root, line, true);
    if (typeof start === 'string') return null;

    let target: Target = start;
    let reached: DefTarget | null = start.type === 'def' ? start : null;
    for (const name of rest) {
      const next = this.memberOf(target, name, true);
      if (!next || next.type === 'external') break;
      target = next;
      if (next.type === 'def') reached = next;
    }
    return reached;
  }

  /**
   * Finds the class whose `self` is in scope: the nearest enclosing class.
   * @returns The class, or null when the scope is not inside a class.
   */
  enclosingClass(file: FileSymbols, scope: string | null): DefTarget | null {
    for (let current = scope; current !== null; ) {
      const def = file.defs.get(current);
      if (!def) return null;
      if (def.kind === 'class') return { type: 'def', file, def, confidence: 'exact' };
      current = def.parent;
    }
    return null;
  }

  /**
   * Looks up a member on a class and then on its resolved base classes.
   * @param owner - The class.
   * @param name - The member's name.
   * @param inheritedOnly - Skip the class itself, as `super()` does.
   */
  classMember(owner: DefTarget, name: string, inheritedOnly = false): DefTarget | null {
    return this.findMember(owner, name, inheritedOnly, new Set());
  }

  /** The base classes of a class that resolve to project classes. */
  basesOf(owner: DefTarget): readonly ResolvedBase[] {
    const id = this.defId(owner);
    const cached = this.bases.get(id);
    // Null marks a class whose bases are being resolved: a cycle, which has no bases.
    if (cached !== undefined) return cached ?? [];

    this.bases.set(id, null);
    const resolved: ResolvedBase[] = [];
    for (const base of owner.def.bases) {
      const target = this.resolveBase(owner, base.parts);
      if (target) resolved.push({ target, line: base.line });
    }
    this.bases.set(id, resolved);
    return resolved;
  }

  /**
   * Looks up a name on a module: a definition in its file, a name its file imports
   * (a re-export), or a submodule of the package.
   */
  moduleMember(location: ModuleLocation, name: string): Target | null {
    return this.findModuleMember(location, name, new Set(), false);
  }

  private resolveBase(owner: DefTarget, parts: readonly string[]): DefTarget | null {
    const resolution = this.resolveName(owner.file, owner.def.parent, parts);
    if (resolution.status === NAME_STATUS.RESOLVED) {
      const { target } = resolution;
      return target.type === 'def' && target.def.kind === 'class' ? target : null;
    }
    // Not bound in the file (for example it arrives through `import *` from outside the
    // project): accept a name match when exactly one project class has that name.
    const [name] = parts;
    if (resolution.status !== NAME_STATUS.UNBOUND || parts.length !== 1 || name === undefined) {
      return null;
    }
    // A class defined inside a function cannot be a base of a class somewhere else.
    const candidates = this.matchesFor(
      owner.file,
      (this.classesByName.get(key(owner.file.rules, name)) ?? []).filter(
        (candidate) => localOwner(candidate) === null,
      ),
    );
    const [only] = candidates;
    return candidates.length === 1 && only?.reachable === true
      ? { ...only.target, confidence: 'heuristic' }
      : null;
  }

  private findMember(
    owner: DefTarget,
    name: string,
    inheritedOnly: boolean,
    visiting: Set<string>,
  ): DefTarget | null {
    const id = this.defId(owner);
    if (visiting.has(id)) return null;
    visiting.add(id);

    if (!inheritedOnly) {
      const own = owner.file.members.get(owner.def.qualifiedName)?.get(name);
      if (own) return { type: 'def', file: owner.file, def: own, confidence: owner.confidence };
    }
    for (const base of this.basesOf(owner)) {
      const confidence = weakest(owner.confidence, base.target.confidence);
      const found = this.findMember({ ...base.target, confidence }, name, false, visiting);
      if (found) return found;
    }
    return null;
  }

  private memberOf(target: Target, name: string, values = false): Target | null {
    switch (target.type) {
      case 'external':
        return target;
      case 'module': {
        const member = this.findModuleMember(target.location, name, new Set(), values);
        return member ? withConfidence(member, target.confidence) : null;
      }
      case 'def':
        return target.def.kind === 'class' ? this.classMember(target, name) : null;
    }
  }

  /** @param values - Also find module-level variables, for a name used as a value. */
  private findModuleMember(
    location: ModuleLocation,
    name: string,
    seen: Set<string>,
    values: boolean,
  ): Target | null {
    const file = location.file === null ? undefined : this.byPath.get(location.file);
    if (file) {
      const visit = `${file.facts.path}\u0000${name}`;
      if (seen.has(visit)) return null;
      seen.add(visit);

      // `export default App` and `export { a as b }` name a module-level name of the file.
      const local = file.exportAliases.get(name) ?? name;
      const def = file.members.get(MODULE_SCOPE)?.get(local);
      if (def) return { type: 'def', file, def, confidence: 'exact' };
      const variable = values ? file.variables.get(local) : undefined;
      if (variable) return { type: 'def', file, def: variable, confidence: 'exact' };

      const binding = file.bindings.get(local) ?? file.reexports.get(name);
      const bound = binding ? this.resolveBinding(binding, seen, values) : null;
      if (bound) return bound;

      for (const module of file.reexportedModules) {
        const member = this.findModuleMember(module, name, seen, values);
        if (member) return withConfidence(member, module.confidence);
      }

      if (location.packageDir !== null) {
        const submodule = file.rules.submodule(location.packageDir, name);
        if (submodule) return { type: 'module', location: submodule, confidence: 'exact' };
      }
      return null;
    }
    // A package with no file of its own: only its submodules can be named.
    if (location.packageDir !== null) {
      for (const rules of this.rules.values()) {
        const submodule = rules.submodule(location.packageDir, name);
        if (submodule) return { type: 'module', location: submodule, confidence: 'exact' };
      }
    }
    return null;
  }

  private resolveBinding(binding: Binding, seen: Set<string>, values = false): Target | null {
    switch (binding.type) {
      case 'external':
        return { type: 'external' };
      case 'module':
        return { type: 'module', location: binding.module, confidence: binding.module.confidence };
      case 'member': {
        const member = this.findModuleMember(binding.module, binding.name, seen, values);
        return member ? withConfidence(member, binding.module.confidence) : null;
      }
    }
  }

  /**
   * Resolves the first part of a name through the enclosing scopes. A function sees its
   * own nested definitions and locals, then those of enclosing functions, then the
   * module. A class body is visible only to code directly inside it, and only in a
   * language where a class body is a scope; it is never visible to the class's methods.
   */
  private resolveRoot(
    file: FileSymbols,
    scope: string | null,
    name: string,
    line?: number,
    values = false,
  ): Target | 'unbound' | 'shadowed' | 'opaque' {
    let innermost = true;
    for (let current = scope; current !== null; ) {
      const def = file.defs.get(current);
      if (!def) break;
      if (def.kind !== 'class' || (innermost && file.rules.classBodyIsScope)) {
        const nested = definedIn(file, current, name, line);
        if (nested) return { type: 'def', file, def: nested, confidence: 'exact' };
        if (file.locals.get(current)?.has(name) === true) return NAME_STATUS.SHADOWED;
      }
      innermost = false;
      current = def.parent;
    }

    const def = definedIn(file, MODULE_SCOPE, name, line);
    if (def) return { type: 'def', file, def, confidence: 'exact' };
    const variable = values ? file.variables.get(name) : undefined;
    if (variable) return { type: 'def', file, def: variable, confidence: 'exact' };

    const binding = file.bindings.get(name);
    if (!binding) return NAME_STATUS.UNBOUND;
    return this.resolveBinding(binding, new Set(), values) ?? NAME_STATUS.OPAQUE;
  }

  private indexNames(file: FileSymbols): void {
    for (const [scope, members] of file.members) {
      for (const def of members.values()) {
        const target: DefTarget = { type: 'def', file, def, confidence: 'exact' };
        if (def.kind === 'method') push(this.methodsByName, key(file.rules, def.name), target);
        if (def.kind === 'class') push(this.classesByName, key(file.rules, def.name), target);
        if (scope === MODULE_SCOPE) push(this.topLevelByName, key(file.rules, def.name), target);
      }
    }
    for (const def of file.properties) {
      const target: DefTarget = { type: 'def', file, def, confidence: 'exact' };
      push(this.methodsByName, key(file.rules, def.name), target);
    }
  }

  private bindImports(file: FileSymbols): void {
    for (const statement of file.facts.imports) {
      const module = file.rules.resolveImport(file.facts.path, statement);
      file.imports.push({ statement, module });
      file.rules.bindImport(statement, module, {
        bind: (name, binding) => file.bindings.set(name, binding),
        reexport: (name, binding) => file.reexports.set(name, binding),
        reexportAll: (source) => file.reexportedModules.push(source),
        resolve: (name, level) =>
          file.rules.resolveImport(file.facts.path, {
            module: name,
            level,
            names: null,
            wildcard: false,
            alias: null,
            line: statement.line,
          }),
        publicNames: (source) => this.publicNames(source),
      });
    }
  }

  /** The names `from module import *` brings in: everything public the module defines or imports. */
  private publicNames(module: ModuleLocation): string[] {
    const file = module.file === null ? undefined : this.byPath.get(module.file);
    if (!file) return [];

    const names = new Set<string>(file.members.get(MODULE_SCOPE)?.keys());
    for (const statement of file.facts.imports) {
      if (statement.names === null) {
        const [top] = statement.module.split('.');
        const bound = statement.alias ?? top;
        if (bound !== undefined && bound !== '') names.add(bound);
      } else {
        for (const { name, alias } of statement.names) names.add(alias ?? name);
      }
    }
    return [...names].filter((name) => !name.startsWith('_'));
  }
}

function createFileSymbols(facts: FileFacts, rules: LanguageRules, scope: string): FileSymbols {
  const defs = new Map<string, RawDef>();
  const members = new Map<string, Map<string, RawDef>>();
  const locals = new Map<string, ReadonlySet<string>>();
  const repeated = new Map<string, RawDef[]>();
  const properties: RawDef[] = [];
  const variables = new Map<string, RawDef>();
  for (const def of facts.defs) {
    defs.set(def.qualifiedName, def);
    if (def.locals.length > 0) locals.set(def.qualifiedName, new Set(def.locals));
    if (def.kind === 'variable') {
      variables.set(def.name, def);
      continue;
    }
    // A property of an object literal is not a name of the scope it is written in.
    if (def.property === true) {
      properties.push(def);
      continue;
    }
    const scope = def.parent ?? MODULE_SCOPE;
    let scopeMembers = members.get(scope);
    if (!scopeMembers) {
      scopeMembers = new Map();
      members.set(scope, scopeMembers);
    }
    const earlier = scopeMembers.get(def.name);
    if (earlier) {
      const all = repeated.get(`${scope}\u0000${def.name}`) ?? [earlier];
      all.push(def);
      repeated.set(`${scope}\u0000${def.name}`, all);
    }
    scopeMembers.set(def.name, def);
  }
  return {
    facts,
    rules,
    id: createFileNodeId(facts.language, facts.path),
    scope,
    test: isTestPath(facts.path),
    defs,
    members,
    repeated,
    locals,
    bindings: new Map(),
    reexports: new Map(),
    reexportedModules: [],
    exportAliases: new Map((facts.exports ?? []).map((entry) => [entry.exported, entry.local])),
    properties,
    variables,
    imports: [],
  };
}

/**
 * The definition a bare name means in a scope. When the scope defines the name more than
 * once, the language decides: the last one, or the nearest one written before the use.
 */
function definedIn(
  file: FileSymbols,
  scope: string,
  name: string,
  line: number | undefined,
): RawDef | undefined {
  const last = file.members.get(scope)?.get(name);
  if (!last || line === undefined || !file.rules.nearestDefinitionWins) return last;
  const all = file.repeated.get(`${scope}\u0000${name}`);
  if (!all) return last;
  // The nearest definition that starts at or before the use; a use before every
  // definition (a hoisted function) means the first one.
  let nearest = all[0];
  for (const def of all) {
    if (def.range.startLine <= line) nearest = def;
  }
  return nearest ?? last;
}

/** Name indexes are kept per language family. */
function key(rules: LanguageRules, name: string): string {
  return `${rules.family}\u0000${name}`;
}

/**
 * The function a definition is local to: the nearest enclosing function or method,
 * looking through enclosing classes. Null for a definition reachable from module level.
 */
function localOwner(target: DefTarget): string | null {
  for (let current = target.def.parent; current !== null; ) {
    const def = target.file.defs.get(current);
    if (!def) return null;
    if (def.kind !== 'class') return def.qualifiedName;
    current = def.parent;
  }
  return null;
}

function push(index: Map<string, DefTarget[]>, name: string, target: DefTarget): void {
  const list = index.get(name);
  if (list) list.push(target);
  else index.set(name, [target]);
}

/** A chain of steps is only as sure as its least sure step. */
export function weakest(a: EdgeConfidence, b: EdgeConfidence): EdgeConfidence {
  return a === 'exact' && b === 'exact' ? 'exact' : 'heuristic';
}

function withConfidence(target: Target, through: EdgeConfidence): Target {
  if (target.type === 'external') return target;
  return { ...target, confidence: weakest(target.confidence, through) };
}
