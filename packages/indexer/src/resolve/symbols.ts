import { createFileNodeId, createSymbolNodeId } from '@flowcode/types';
import type { EdgeConfidence } from '@flowcode/types';

import type { FileFacts, RawDef, RawImport } from '../languages/language';
import type {
  ModuleLocation,
  PythonModuleIndex,
  ResolvedModule,
} from '../languages/python/modules';

/** Key of the module scope in `FileSymbols.members`. */
const MODULE_SCOPE = '';

/** What a name refers to. */
export type Target =
  | { type: 'def'; file: FileSymbols; def: RawDef; confidence: EdgeConfidence }
  | { type: 'module'; location: ModuleLocation; confidence: EdgeConfidence }
  | { type: 'external' };

export type DefTarget = Extract<Target, { type: 'def' }>;

/** What an import statement binds a local name to. */
type Binding =
  | { type: 'module'; module: ResolvedModule }
  /** `from module import name`: resolved when used, because it may be a re-export. */
  | { type: 'member'; module: ResolvedModule; name: string }
  | { type: 'external' };

export interface ResolvedImport {
  statement: RawImport;
  /** Null when the module is not in the project. */
  module: ResolvedModule | null;
}

export interface FileSymbols {
  facts: FileFacts;
  /** ID of the file node. */
  id: string;
  defs: Map<string, RawDef>;
  /**
   * Scope (qualified name, or empty for the module) to the definitions directly inside it
   * by name. When a name is defined twice the last one wins, as it does at run time.
   */
  members: Map<string, Map<string, RawDef>>;
  locals: Map<string, ReadonlySet<string>>;
  bindings: Map<string, Binding>;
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
 * The scoping rules are Python's.
 */
export class ProjectSymbols {
  readonly files: FileSymbols[];
  private readonly byPath = new Map<string, FileSymbols>();
  private readonly methodsByName = new Map<string, DefTarget[]>();
  private readonly classesByName = new Map<string, DefTarget[]>();
  private readonly topLevelByName = new Map<string, DefTarget[]>();
  private readonly bases = new Map<RawDef, ResolvedBase[] | null>();

  constructor(
    facts: readonly FileFacts[],
    private readonly modules: PythonModuleIndex,
  ) {
    this.files = facts.map(createFileSymbols);
    for (const file of this.files) {
      this.byPath.set(file.facts.path, file);
      this.indexNames(file);
    }
    // Bindings need every file's definitions, for `from module import *`.
    for (const file of this.files) this.bindImports(file);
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
  methodsNamed(name: string, file: FileSymbols, scope: string | null): DefTarget[] {
    return (this.methodsByName.get(name) ?? []).filter((method) => {
      const owner = localOwner(method);
      if (owner === null) return true;
      return (
        method.file === file && scope !== null && (scope === owner || scope.startsWith(`${owner}.`))
      );
    });
  }

  /** Functions and classes defined at module level with this name, in any file. */
  topLevelNamed(name: string): readonly DefTarget[] {
    return this.topLevelByName.get(name) ?? [];
  }

  /**
   * Resolves a dotted name as Python would at the given place.
   * @param file - The file the name appears in.
   * @param scope - Qualified name of the innermost enclosing definition, or null.
   * @param parts - The dotted name, split.
   */
  resolveName(file: FileSymbols, scope: string | null, parts: readonly string[]): NameResolution {
    const [root, ...rest] = parts;
    if (root === undefined) return { status: NAME_STATUS.UNBOUND };

    const start = this.resolveRoot(file, scope, root);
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
    const cached = this.bases.get(owner.def);
    // Null marks a class whose bases are being resolved: a cycle, which has no bases.
    if (cached !== undefined) return cached ?? [];

    this.bases.set(owner.def, null);
    const resolved: ResolvedBase[] = [];
    for (const base of owner.def.bases) {
      const target = this.resolveBase(owner, base.parts);
      if (target) resolved.push({ target, line: base.line });
    }
    this.bases.set(owner.def, resolved);
    return resolved;
  }

  /**
   * Looks up a name on a module: a definition in its file, a name its file imports
   * (a re-export), or a submodule of the package.
   */
  moduleMember(location: ModuleLocation, name: string): Target | null {
    return this.findModuleMember(location, name, new Set());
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
    const candidates = (this.classesByName.get(name) ?? []).filter(
      (candidate) => localOwner(candidate) === null,
    );
    const [only] = candidates;
    return candidates.length === 1 && only ? { ...only, confidence: 'heuristic' } : null;
  }

  private findMember(
    owner: DefTarget,
    name: string,
    inheritedOnly: boolean,
    visiting: Set<RawDef>,
  ): DefTarget | null {
    if (visiting.has(owner.def)) return null;
    visiting.add(owner.def);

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

  private memberOf(target: Target, name: string): Target | null {
    switch (target.type) {
      case 'external':
        return target;
      case 'module': {
        const member = this.moduleMember(target.location, name);
        return member ? withConfidence(member, target.confidence) : null;
      }
      case 'def':
        return target.def.kind === 'class' ? this.classMember(target, name) : null;
    }
  }

  private findModuleMember(
    location: ModuleLocation,
    name: string,
    seen: Set<string>,
  ): Target | null {
    const file = location.file === null ? undefined : this.byPath.get(location.file);
    if (file) {
      const key = `${file.facts.path}\u0000${name}`;
      if (seen.has(key)) return null;
      seen.add(key);

      const def = file.members.get(MODULE_SCOPE)?.get(name);
      if (def) return { type: 'def', file, def, confidence: 'exact' };

      const binding = file.bindings.get(name);
      const bound = binding ? this.resolveBinding(binding, seen) : null;
      if (bound) return bound;
    }
    if (location.packageDir !== null) {
      const submodule = this.modules.submodule(location.packageDir, name);
      if (submodule) return { type: 'module', location: submodule, confidence: 'exact' };
    }
    return null;
  }

  private resolveBinding(binding: Binding, seen: Set<string>): Target | null {
    switch (binding.type) {
      case 'external':
        return { type: 'external' };
      case 'module':
        return { type: 'module', location: binding.module, confidence: binding.module.confidence };
      case 'member': {
        const member = this.findModuleMember(binding.module, binding.name, seen);
        return member ? withConfidence(member, binding.module.confidence) : null;
      }
    }
  }

  /**
   * Resolves the first part of a name through the enclosing scopes. A function sees its
   * own nested definitions and locals, then those of enclosing functions, then the
   * module. A class body is visible only to code directly inside it, not to its methods.
   */
  private resolveRoot(
    file: FileSymbols,
    scope: string | null,
    name: string,
  ): Target | 'unbound' | 'shadowed' | 'opaque' {
    let innermost = true;
    for (let current = scope; current !== null; ) {
      const def = file.defs.get(current);
      if (!def) break;
      if (def.kind !== 'class' || innermost) {
        const nested = file.members.get(current)?.get(name);
        if (nested) return { type: 'def', file, def: nested, confidence: 'exact' };
        if (file.locals.get(current)?.has(name) === true) return NAME_STATUS.SHADOWED;
      }
      innermost = false;
      current = def.parent;
    }

    const def = file.members.get(MODULE_SCOPE)?.get(name);
    if (def) return { type: 'def', file, def, confidence: 'exact' };

    const binding = file.bindings.get(name);
    if (!binding) return NAME_STATUS.UNBOUND;
    return this.resolveBinding(binding, new Set()) ?? NAME_STATUS.OPAQUE;
  }

  private indexNames(file: FileSymbols): void {
    for (const [scope, members] of file.members) {
      for (const def of members.values()) {
        const target: DefTarget = { type: 'def', file, def, confidence: 'exact' };
        if (def.kind === 'method') push(this.methodsByName, def.name, target);
        if (def.kind === 'class') push(this.classesByName, def.name, target);
        if (scope === MODULE_SCOPE) push(this.topLevelByName, def.name, target);
      }
    }
  }

  private bindImports(file: FileSymbols): void {
    for (const statement of file.facts.imports) {
      const module = this.modules.resolve(file.facts.path, statement.module, statement.level);
      file.imports.push({ statement, module });

      if (statement.names === null) {
        this.bindPlainImport(file, statement, module);
        continue;
      }
      for (const { name, alias } of statement.names) {
        file.bindings.set(
          alias ?? name,
          module ? { type: 'member', module, name } : { type: 'external' },
        );
      }
      if (statement.wildcard && module) {
        for (const name of this.publicNames(module)) {
          file.bindings.set(name, { type: 'member', module, name });
        }
      }
    }
  }

  /** `import a.b.c` binds `a`; `import a.b.c as m` binds `m` to the module `a.b.c`. */
  private bindPlainImport(
    file: FileSymbols,
    statement: RawImport,
    module: ResolvedModule | null,
  ): void {
    if (statement.alias !== null) {
      file.bindings.set(
        statement.alias,
        module ? { type: 'module', module } : { type: 'external' },
      );
      return;
    }
    const [top] = statement.module.split('.');
    if (top === undefined || top === '') return;
    const root = this.modules.resolve(file.facts.path, top, 0);
    file.bindings.set(top, root ? { type: 'module', module: root } : { type: 'external' });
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

function createFileSymbols(facts: FileFacts): FileSymbols {
  const defs = new Map<string, RawDef>();
  const members = new Map<string, Map<string, RawDef>>();
  const locals = new Map<string, ReadonlySet<string>>();
  for (const def of facts.defs) {
    defs.set(def.qualifiedName, def);
    const scope = def.parent ?? MODULE_SCOPE;
    let scopeMembers = members.get(scope);
    if (!scopeMembers) {
      scopeMembers = new Map();
      members.set(scope, scopeMembers);
    }
    scopeMembers.set(def.name, def);
    if (def.locals.length > 0) locals.set(def.qualifiedName, new Set(def.locals));
  }
  return {
    facts,
    id: createFileNodeId(facts.language, facts.path),
    defs,
    members,
    locals,
    bindings: new Map(),
    imports: [],
  };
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
