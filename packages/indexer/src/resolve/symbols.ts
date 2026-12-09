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

const NO_MATCHES: readonly NameMatch[] = [];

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

/** The resolved bases of a class, with what finding them looked at. */
interface CachedBases {
  resolved: ResolvedBase[];
  deps: Set<string>;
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
  private readonly bases = new Map<string, CachedBases | null>();
  /** For each sub-project, the sub-projects a name match from it may reach. */
  private visible = new Map<string, Set<string>>();
  private readonly position = new Map<string, number>();
  /** Answers of `matchesOnce`, and whether a method name has a method local to a function. */
  private readonly matched = new Map<string, NameMatch[]>();
  private readonly hasLocal = new Map<string, boolean>();
  /**
   * What the work in progress has looked at: other files' tables (`f:<path>`) and the
   * lists of definitions that share a name (`m:`, `c:`, `t:` and the name). Null when
   * nothing is being recorded.
   */
  private watching: Set<string> | null = null;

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
    for (const [index, file] of this.files.entries()) {
      this.byPath.set(file.facts.path, file);
      this.position.set(file.facts.path, index);
      this.indexNames(file);
    }
  }

  /**
   * Binds the imports of every file and works out which sub-projects see which. Call it
   * once after construction; `bindFile` then repeats it for single files.
   * @param depsOf - Gives the set that records what binding a file looked at.
   */
  bindAll(depsOf?: (file: FileSymbols) => Set<string>): void {
    // Bindings need every file's definitions, for `from module import *`.
    for (const file of this.files) this.bindFile(file, depsOf?.(file));
    this.refreshVisibleScopes();
  }

  /**
   * Binds the imports of one file again, after it or a file it imports from changed.
   * @param deps - Records what the binding looked at.
   */
  bindFile(file: FileSymbols, deps?: Set<string>): void {
    file.bindings.clear();
    file.reexports.clear();
    file.reexportedModules.length = 0;
    file.imports.length = 0;
    if (deps)
      this.track(deps, () => {
        this.bindImports(file);
      });
    else this.bindImports(file);
  }

  /**
   * Runs some resolution and records in `deps` what it looked at outside its own file.
   * A later change to one of those things means the result may differ.
   */
  track<T>(deps: Set<string>, run: () => T): T {
    const before = this.watching;
    this.watching = deps;
    try {
      return run();
    } finally {
      this.watching = before;
    }
  }

  /**
   * Replaces the facts of one file, whose path stays the same. Its imports are not bound
   * yet: call `bindFile` for it and for every file that has to be resolved again.
   * @returns The new symbols of the file, or null when the file takes no part in resolution.
   */
  replaceFile(facts: FileFacts): FileSymbols | null {
    const old = this.byPath.get(facts.path);
    const index = this.position.get(facts.path);
    if (!old || index === undefined) return null;
    this.unindexNames(old);
    this.matched.clear();
    this.hasLocal.clear();
    const next = createFileSymbols(facts, old.rules, old.scope);
    this.files[index] = next;
    this.byPath.set(facts.path, next);
    this.indexNames(next);
    return next;
  }

  /** The symbols of a file, or undefined when it takes no part in resolution. */
  fileAt(path: string): FileSymbols | undefined {
    return this.byPath.get(path);
  }

  /** Forgets resolved base classes. They are worked out again when asked for. */
  forgetBases(): void {
    this.bases.clear();
  }

  /**
   * Works out again which sub-projects see which, from every file's resolved imports.
   * @returns True when the answer changed, which can alter a name match in any file.
   */
  refreshVisibleScopes(): boolean {
    const before = this.visible;
    this.matched.clear();
    this.visible = new Map();
    for (const file of this.files) this.noteImportedScopes(file);
    if (before.size !== this.visible.size) return true;
    for (const [scope, seen] of this.visible) {
      const old = before.get(scope);
      if (old?.size !== seen.size) return true;
      for (const other of seen) if (!old.has(other)) return true;
    }
    return false;
  }

  private saw(file: FileSymbols): void {
    this.watching?.add(`f:${file.facts.path}`);
  }

  /**
   * Records that a name was looked for among a file's definitions and not found there.
   * If the file later gains a definition of that name, the result of the lookup changes.
   * @param name - A module-level name, or `Class.member`.
   */
  private missed(file: FileSymbols, name: string): void {
    this.watching?.add(missKey(file.facts.path, name));
  }

  /**
   * Whether one copy of a definition stands for the group rather than another: the
   * caller's own copy first, then one it can reach, then the one whose path sorts first,
   * so that the choice never depends on the order the files were read in.
   */
  private standsFor(file: FileSymbols, candidate: NameMatch, known: NameMatch): boolean {
    const own = (match: NameMatch): boolean => match.target.file.scope === file.scope;
    if (own(candidate) !== own(known)) return own(candidate);
    if (candidate.reachable !== known.reachable) return candidate.reachable;
    return candidate.target.file.facts.path < known.target.file.facts.path;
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
  methodsNamed(name: string, file: FileSymbols, scope: string | null): readonly NameMatch[] {
    const id = key(file.rules, name);
    this.watching?.add(`m:${id}`);
    const all = this.methodsByName.get(id);
    if (!all) return NO_MATCHES;

    // Almost every name has no method of a class written inside a function. The answer
    // then depends only on where the caller is, and is worked out once per place.
    let local = this.hasLocal.get(id);
    if (local === undefined) {
      local = all.some((method) => method.def.property !== true && localOwner(method) !== null);
      this.hasLocal.set(id, local);
    }
    if (!local) return this.matchesOnce(`m|${id}`, file, all);

    const methods = all.filter((method) => {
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
    const id = key(file.rules, name);
    this.watching?.add(`t:${id}`);
    const all = this.topLevelByName.get(id);
    return all ? this.matchesOnce(`t|${id}`, file, all) : NO_MATCHES;
  }

  /**
   * `matchesFor` for a whole list of a name index, remembered per sub-project and per
   * side of the test boundary: every caller there gets the same answer.
   */
  private matchesOnce(
    list: string,
    file: FileSymbols,
    candidates: readonly DefTarget[],
  ): readonly NameMatch[] {
    const id = `${list}|${file.scope}|${file.test ? 't' : 's'}`;
    let matches = this.matched.get(id);
    if (!matches) {
      matches = this.matchesFor(file, candidates);
      this.matched.set(id, matches);
    }
    return matches;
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
      const match: NameMatch = { target, reachable: this.canReach(file, target.file) };
      const known = byCopy.get(copy);
      if (!known || this.standsFor(file, match, known)) byCopy.set(copy, match);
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
    if (cached !== undefined) {
      // Whoever asks now depends on what finding the bases looked at then.
      if (cached && this.watching) for (const dep of cached.deps) this.watching.add(dep);
      return cached?.resolved ?? [];
    }

    this.bases.set(id, null);
    const resolved: ResolvedBase[] = [];
    const deps = new Set<string>([`f:${owner.file.facts.path}`]);
    this.track(deps, () => {
      for (const base of owner.def.bases) {
        const target = this.resolveBase(owner, base.parts);
        if (target) resolved.push({ target, line: base.line });
      }
    });
    this.bases.set(id, { resolved, deps });
    if (this.watching) for (const dep of deps) this.watching.add(dep);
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
    const id = key(owner.file.rules, name);
    this.watching?.add(`c:${id}`);
    const candidates = this.matchesOnce(
      `c|${id}`,
      owner.file,
      (this.classesByName.get(id) ?? []).filter((candidate) => localOwner(candidate) === null),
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
    this.saw(owner.file);

    if (!inheritedOnly) {
      const own = owner.file.members.get(owner.def.qualifiedName)?.get(name);
      if (own) return { type: 'def', file: owner.file, def: own, confidence: owner.confidence };
      this.missed(owner.file, `${owner.def.qualifiedName}.${name}`);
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
      this.saw(file);
      const visit = `${file.facts.path}\u0000${name}`;
      if (seen.has(visit)) return null;
      seen.add(visit);

      // `export default App` and `export { a as b }` name a module-level name of the file.
      const local = file.exportAliases.get(name) ?? name;
      const def = file.members.get(MODULE_SCOPE)?.get(local);
      if (def) return { type: 'def', file, def, confidence: 'exact' };
      const variable = values ? file.variables.get(local) : undefined;
      if (variable) return { type: 'def', file, def: variable, confidence: 'exact' };
      this.missed(file, local);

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

  /** Takes a file's definitions out of the name indexes. */
  private unindexNames(file: FileSymbols): void {
    const drop = (index: Map<string, DefTarget[]>, name: string): void => {
      const id = key(file.rules, name);
      const kept = (index.get(id) ?? []).filter((target) => target.file !== file);
      if (kept.length > 0) index.set(id, kept);
      else index.delete(id);
    };
    for (const members of file.members.values()) {
      for (const def of members.values()) {
        drop(this.methodsByName, def.name);
        drop(this.classesByName, def.name);
        drop(this.topLevelByName, def.name);
      }
    }
    for (const def of file.properties) drop(this.methodsByName, def.name);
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
    this.saw(file);
    // Every public name of the file is taken: any new one changes the result.
    this.watching?.add(`w:${file.facts.path}`);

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

/**
 * What other files can see of a file: its definitions with their names, kinds, parents
 * and bases, its imports and its exports. Two versions of a file with the same interface
 * resolve every other file's names the same way, so an edit inside a function body
 * changes nothing outside its own file.
 * @returns A string that is equal for equal interfaces.
 */
export function interfaceOf(facts: FileFacts): string {
  const known = INTERFACES.get(facts);
  if (known !== undefined) return known;
  const text = JSON.stringify([
    facts.defs.map((def) => [
      def.qualifiedName,
      def.kind,
      def.parent,
      def.property === true,
      def.bases.map((base) => base.parts.join('.')),
    ]),
    facts.imports.map((statement) => [
      statement.module,
      statement.level,
      statement.names,
      statement.wildcard,
      statement.alias,
      statement.reexport === true,
    ]),
    facts.exports ?? [],
  ]);
  INTERFACES.set(facts, text);
  return text;
}

const INTERFACES = new WeakMap<FileFacts, string>();

/**
 * The entries a file adds to the lists of definitions that share a name, as dependency
 * keys (`m:`, `c:`, `t:` and the name) with what it adds under each. A name match
 * elsewhere can only change when one of these changes.
 */
export function nameContributions(file: FileSymbols): Map<string, string> {
  const lists = new Map<string, string[]>();
  const add = (kind: string, def: RawDef): void => {
    const id = `${kind}:${key(file.rules, def.name)}`;
    const entry = `${def.qualifiedName}|${def.kind}|${String(def.property === true)}`;
    const list = lists.get(id);
    if (list) list.push(entry);
    else lists.set(id, [entry]);
  };
  for (const [scope, members] of file.members) {
    for (const def of members.values()) {
      if (def.kind === 'method') add('m', def);
      if (def.kind === 'class') add('c', def);
      if (scope === MODULE_SCOPE) add('t', def);
    }
  }
  for (const def of file.properties) add('m', def);
  return new Map([...lists].map(([id, list]) => [id, list.sort().join(',')]));
}

/** What a file's imports bind, as a string that is equal for equal bindings. */
export function bindingsDigest(file: FileSymbols): string {
  const one = (binding: Binding): string =>
    binding.type === 'external'
      ? 'x'
      : `${binding.type}|${binding.module.file ?? ''}|${binding.module.packageDir ?? ''}|` +
        `${binding.module.confidence}|${binding.type === 'member' ? binding.name : ''}`;
  const maps = [file.bindings, file.reexports].map((map) =>
    [...map].map(([name, binding]) => `${name}=${one(binding)}`).sort(),
  );
  const modules = file.reexportedModules.map(
    (module) => `${module.file ?? ''}|${module.packageDir ?? ''}|${module.confidence}`,
  );
  const imports = file.imports.map(({ module }) =>
    module ? `${module.file ?? ''}|${module.packageDir ?? ''}|${module.confidence}` : '-',
  );
  return JSON.stringify([maps, modules, imports]);
}

/** The dependency key of a lookup that did not find `name` among a file's definitions. */
function missKey(path: string, name: string): string {
  return `x:${path}:${name}`;
}

/**
 * Tells whether a file only gained definitions: every name it defined before still means
 * the same definition, and its imports and exports are what they were. That is the usual
 * edit, a function or a method added, and it can change another file's resolution in one
 * way only: a lookup of one of the new names that used to miss.
 * @returns The dependency keys of the lookups that can now find something, or null when
 *   the file changed in any other way and everything that looked into it has to be
 *   resolved again.
 */
export function gainedOnly(before: FileSymbols, after: FileSymbols): string[] | null {
  const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
  if (!same(importsOf(before.facts), importsOf(after.facts))) return null;
  if (!same(before.facts.exports ?? [], after.facts.exports ?? [])) return null;

  const path = after.facts.path;
  const gained: string[] = [`w:${path}`];
  for (const [scope, members] of before.members) {
    const now = after.members.get(scope);
    for (const [name, def] of members) {
      const next = now?.get(name);
      if (next?.qualifiedName !== def.qualifiedName || next.kind !== def.kind) return null;
      if (!same(def.bases, next.bases) && !sameBases(def, next)) return null;
    }
  }
  for (const name of before.variables.keys()) if (!after.variables.has(name)) return null;
  if (!same(namesOf(before.properties), namesOf(after.properties))) return null;

  for (const [scope, members] of after.members) {
    const old = before.members.get(scope);
    for (const name of members.keys()) {
      if (old?.has(name) === true) continue;
      // A new module-level name that the file also imports now means something else.
      if (scope === MODULE_SCOPE && (before.bindings.has(name) || before.reexports.has(name))) {
        return null;
      }
      gained.push(missKey(path, scope === MODULE_SCOPE ? name : `${scope}.${name}`));
    }
  }
  for (const name of after.variables.keys()) {
    if (before.variables.has(name)) continue;
    if (before.bindings.has(name) || before.reexports.has(name)) return null;
    gained.push(missKey(path, name));
  }
  return gained;
}

function importsOf(facts: FileFacts): unknown {
  return facts.imports.map((statement) => [
    statement.module,
    statement.level,
    statement.names,
    statement.wildcard,
    statement.alias,
    statement.reexport === true,
  ]);
}

function namesOf(defs: readonly RawDef[]): string[] {
  return defs.map((def) => def.qualifiedName);
}

/** Whether two versions of a class name the same bases, wherever the lines moved to. */
function sameBases(a: RawDef, b: RawDef): boolean {
  return (
    a.bases.length === b.bases.length &&
    a.bases.every((base, index) => base.parts.join('.') === b.bases[index]?.parts.join('.'))
  );
}
