import { createCodeEdgeId, createSymbolNodeId } from '@flowcode/types';
import type {
  CallStats,
  CodeEdge,
  CodeEdgeKind,
  EdgeConfidence,
  ExternalImport,
} from '@flowcode/types';

import { CALL_RECEIVER } from '../languages/language';
import type { RawCall } from '../languages/language';

import { NAME_STATUS, weakest } from './symbols';
import type { DefTarget, FileSymbols, ProjectSymbols } from './symbols';

export interface ResolvedEdges {
  edges: CodeEdge[];
  externalImports: ExternalImport[];
  /** Call statistics by node ID, for every file and definition. */
  callStats: Map<string, CallStats>;
}

const CALL_OUTCOME = {
  AMBIGUOUS: 'ambiguous',
  UNMATCHED: 'unmatched',
} as const;

/** A call resolves to a definition, or it is dropped as ambiguous or unmatched. */
type CallOutcome = DefTarget | (typeof CALL_OUTCOME)[keyof typeof CALL_OUTCOME];

/** What one file contributes to the graph besides its nodes. */
export interface FileResolution {
  /** Edges that start in the file, sorted by ID. */
  edges: CodeEdge[];
  /** Imports of the file that left the project, sorted by line and module. */
  externalImports: ExternalImport[];
  /** Call statistics by node ID, for the file and every definition in it. */
  callStats: Map<string, CallStats>;
}

/**
 * Resolves every import, base class and call of a project into edges.
 * @param symbols - The project's symbol tables.
 * @returns The edges sorted by ID, the imports that left the project, and per-node call
 *   statistics that account for every call site, including the dropped ones.
 */
export function resolveEdges(symbols: ProjectSymbols): ResolvedEdges {
  const edges: CodeEdge[] = [];
  const externalImports: ExternalImport[] = [];
  const callStats = new Map<string, CallStats>();
  for (const file of symbols.files) {
    const resolved = resolveFile(symbols, file);
    edges.push(...resolved.edges);
    externalImports.push(...resolved.externalImports);
    for (const [id, stats] of resolved.callStats) callStats.set(id, stats);
  }
  return {
    edges: edges.sort((a, b) => compare(a.id, b.id)),
    externalImports: externalImports.sort(compareExternal),
    callStats,
  };
}

/** The order of `externalImports` in a graph. */
export function compareExternal(a: ExternalImport, b: ExternalImport): number {
  return compare(a.source, b.source) || a.line - b.line || compare(a.module, b.module);
}

/**
 * Resolves the imports, base classes, calls and uses of one file. Every edge it returns
 * starts in that file, so a file's edges can be computed again without touching those of
 * any other file.
 */
export function resolveFile(symbols: ProjectSymbols, file: FileSymbols): FileResolution {
  const collector = new EdgeCollector();
  const externalImports = new Map<string, ExternalImport>();
  const callStats = new Map<string, CallStats>();

  addImportEdges(symbols, file, collector, externalImports);

  callStats.set(file.id, emptyStats());
  for (const def of file.facts.defs) {
    const target: DefTarget = { type: 'def', file, def, confidence: 'exact' };
    const id = symbols.defId(target);
    callStats.set(id, emptyStats());
    for (const base of symbols.basesOf(target)) {
      collector.add('inherits', id, symbols.defId(base.target), base.target.confidence, base.line);
    }
  }

  for (const call of file.facts.calls) {
    // A call outside any definition belongs to the file itself.
    const source = call.scope === null ? file.id : createSymbolNodeId(file.id, call.scope);
    const stats = callStats.get(source) ?? emptyStats();
    callStats.set(source, stats);

    const outcome = resolveCall(symbols, file, call);
    stats.total += 1;
    if (outcome === CALL_OUTCOME.AMBIGUOUS) stats.ambiguous += 1;
    else if (outcome === CALL_OUTCOME.UNMATCHED) stats.unmatched += 1;
    else {
      stats.resolved += 1;
      collector.add('calls', source, symbols.defId(outcome), outcome.confidence, call.line);
    }

    // `TABLE.get(key)` and `handler()` read a module-level variable to make the call.
    if (call.receiver === CALL_RECEIVER.NAME) {
      const read = symbols.resolveValue(file, call.scope, call.parts, call.line);
      if (read?.def.kind === 'variable') addReference(collector, source, read, [call.line]);
    }
  }

  for (const ref of file.facts.refs) {
    const source = ref.scope === null ? file.id : createSymbolNodeId(file.id, ref.scope);
    const target = symbols.resolveValue(file, ref.scope, ref.parts, ref.lines[0]);
    if (target) addReference(collector, source, target, ref.lines);
  }

  return {
    edges: collector.finish(),
    externalImports: [...externalImports.values()].sort(compareExternal),
    callStats,
  };
}

/**
 * Adds a `references` edge: the source uses the target as a value. An edge between a
 * block and one of the blocks it is inside of, or holds, says nothing and is left out
 * (`export default App` in the file that defines `App`, a method naming its own class).
 */
function addReference(
  collector: EdgeCollector,
  source: string,
  target: DefTarget,
  lines: readonly number[],
): void {
  const targetId = createSymbolNodeId(target.file.id, target.def.qualifiedName);
  if (targetId === source || holds(source, targetId) || holds(targetId, source)) return;
  for (const line of lines) collector.add('references', source, targetId, target.confidence, line);
}

/** Whether the node `outer` contains the node `inner`, read from their IDs. */
function holds(outer: string, inner: string): boolean {
  if (!inner.startsWith(outer)) return false;
  const rest = inner.slice(outer.length);
  // A file holds `file::name`; a definition holds `file::name.member`.
  return rest.startsWith('::') || (outer.includes('::') && rest.startsWith('.'));
}

function addImportEdges(
  symbols: ProjectSymbols,
  file: FileSymbols,
  collector: EdgeCollector,
  externalImports: Map<string, ExternalImport>,
): void {
  for (const { statement, module } of file.imports) {
    if (!module) {
      const name = file.rules.externalName(statement);
      const external: ExternalImport = { source: file.id, module: name, line: statement.line };
      externalImports.set(`${file.id}\u0000${name}\u0000${String(statement.line)}`, external);
      continue;
    }

    const add = (path: string | null, confidence: EdgeConfidence): void => {
      const target = path === null || path === file.facts.path ? null : symbols.fileId(path);
      if (target !== null) collector.add('imports', file.id, target, confidence, statement.line);
    };
    add(module.file, module.confidence);

    // `from package import submodule` also depends on the submodule's file.
    if (!file.rules.importsSubmodules) continue;
    for (const { name } of statement.names ?? []) {
      const member = symbols.moduleMember(module, name);
      if (member?.type === 'module') {
        add(member.location.file, weakest(module.confidence, member.confidence));
      }
    }
  }
}

function resolveCall(symbols: ProjectSymbols, file: FileSymbols, call: RawCall): CallOutcome {
  const { parts, receiver, scope } = call;
  const name = parts[parts.length - 1];
  // `handlers[0]()` and the like: the callee has no name to resolve.
  if (name === undefined) return CALL_OUTCOME.UNMATCHED;

  if (receiver === CALL_RECEIVER.SUPER) {
    const owner = symbols.enclosingClass(file, scope);
    const inherited = owner && parts.length === 1 ? symbols.classMember(owner, name, true) : null;
    if (inherited) return inherited;
    // `super(...)` with no constructor written in the project: it constructs the base.
    if (owner && parts.length === 1 && name === file.rules.superCallName) {
      const [base] = symbols.basesOf(owner);
      if (base) return base.target;
    }
    return dropped(symbols, file, call);
  }
  if (receiver === CALL_RECEIVER.DYNAMIC) return uniqueMethod(symbols, file, call);

  const [root] = parts;
  if (root !== undefined && file.rules.selfNames.has(root) && parts.length >= 2) {
    const owner = symbols.enclosingClass(file, scope);
    if (owner) {
      // `self.method()` is looked up on the class and its bases. A miss means the method
      // comes from outside the project or is set dynamically, so no name match is tried.
      if (parts.length === 2)
        return symbols.classMember(owner, name) ?? dropped(symbols, file, call);
      // `self.attr.method()`: the type of `attr` is unknown. It is not the class the
      // call is written in: a wrapper that calls the method of the same name on what it
      // wraps (`self.inner.send()` inside `send`) is calling the inner object.
      const match = uniqueMethod(symbols, file, call);
      const ownMethod =
        typeof match !== 'string' &&
        match.file === owner.file &&
        match.def.parent === owner.def.qualifiedName;
      return ownMethod ? CALL_OUTCOME.AMBIGUOUS : match;
    }
  }

  const resolution = symbols.resolveName(file, scope, parts, call.line);
  switch (resolution.status) {
    case NAME_STATUS.RESOLVED:
      // Calling a class is instantiating it; calling a module or external name is not
      // a project call.
      return resolution.target.type === 'def' ? resolution.target : CALL_OUTCOME.UNMATCHED;
    case NAME_STATUS.SHADOWED:
    case NAME_STATUS.OPAQUE:
      // A bare parameter or variable is called: its value is unknown. With attributes
      // after it (`parser.parse()`), only the method name is known.
      return parts.length === 1 ? CALL_OUTCOME.UNMATCHED : uniqueMethod(symbols, file, call);
    case NAME_STATUS.UNBOUND:
      if (parts.length > 1) {
        // `console.log()`, `Math.max()`: a method of an object the language provides.
        if (root !== undefined && file.rules.isGlobalObject(root)) return CALL_OUTCOME.UNMATCHED;
        return uniqueMethod(symbols, file, call);
      }
      if (file.rules.isBuiltinCallable(name)) return CALL_OUTCOME.UNMATCHED;
      // A bare name the file never binds cannot be reached by a name match alone.
      return symbols.topLevelNamed(name, file).length > 0
        ? CALL_OUTCOME.AMBIGUOUS
        : CALL_OUTCOME.UNMATCHED;
    case NAME_STATUS.NO_MEMBER:
      if (resolution.index < parts.length - 1) return uniqueMethod(symbols, file, call);
      // The last part is missing on a known owner: on a module it is a variable; on a
      // class it is inherited from outside the project or set dynamically.
      return resolution.owner.type === 'module'
        ? CALL_OUTCOME.UNMATCHED
        : dropped(symbols, file, call);
  }
}

/**
 * The name-match rule for a method call on a receiver of unknown type: an edge only when
 * exactly one project method the call could reach has that name, and the name is not
 * also common outside the project.
 */
function uniqueMethod(symbols: ProjectSymbols, file: FileSymbols, call: RawCall): CallOutcome {
  const name = call.parts[call.parts.length - 1];
  if (name === undefined) return CALL_OUTCOME.UNMATCHED;
  const candidates = symbols.methodsNamed(name, file, call.scope);
  const [only] = candidates;
  if (!only) return CALL_OUTCOME.UNMATCHED;
  if (candidates.length > 1 || !only.reachable || file.rules.isCommonMethodName(name)) {
    return CALL_OUTCOME.AMBIGUOUS;
  }
  return { ...only.target, confidence: 'heuristic' };
}

/** Classifies a call that gets no edge: ambiguous when the project has a method of that name. */
function dropped(symbols: ProjectSymbols, file: FileSymbols, call: RawCall): CallOutcome {
  const name = call.parts[call.parts.length - 1];
  if (name === undefined) return CALL_OUTCOME.UNMATCHED;
  return symbols.methodsNamed(name, file, call.scope).length > 0
    ? CALL_OUTCOME.AMBIGUOUS
    : CALL_OUTCOME.UNMATCHED;
}

function emptyStats(): CallStats {
  return { total: 0, resolved: 0, ambiguous: 0, unmatched: 0 };
}

interface PendingEdge {
  kind: CodeEdgeKind;
  source: string;
  target: string;
  confidence: EdgeConfidence;
  lines: Set<number>;
}

/** Merges repeated relations into one edge per (kind, source, target). */
class EdgeCollector {
  private readonly edges = new Map<string, PendingEdge>();

  add(
    kind: CodeEdgeKind,
    source: string,
    target: string,
    confidence: EdgeConfidence,
    line: number,
  ): void {
    const id = createCodeEdgeId(kind, source, target);
    const existing = this.edges.get(id);
    if (existing) {
      existing.lines.add(line);
      // One exact occurrence makes the relation certain.
      if (confidence === 'exact') existing.confidence = 'exact';
    } else {
      this.edges.set(id, { kind, source, target, confidence, lines: new Set([line]) });
    }
  }

  finish(): CodeEdge[] {
    return [...this.edges.entries()]
      .map(([id, edge]) => ({
        id,
        source: edge.source,
        target: edge.target,
        kind: edge.kind,
        confidence: edge.confidence,
        lines: [...edge.lines].sort((a, b) => a - b),
      }))
      .sort((a, b) => compare(a.id, b.id));
  }
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
