import {
  PROJECT_NODE_ID,
  createFileNodeId,
  createFolderNodeId,
  createSymbolNodeId,
} from '@flowcode/types';
import type {
  CodeDiagnostic,
  CodeEdge,
  CodeGraph,
  CodeLanguage,
  CodeNode,
  ExternalImport,
} from '@flowcode/types';

import { EMPTY_ECMA_CONFIG } from '../languages/ecmascript/config';
import type { EcmaProjectConfig } from '../languages/ecmascript/config';
import { createEcmaRules } from '../languages/ecmascript/rules';
import type { FileFacts } from '../languages/language';
import { resolveLinks } from '../languages/markup/links';
import { createPythonRules } from '../languages/python/rules';
import { compareExternal, resolveFile } from '../resolve/edges';
import type { FileResolution } from '../resolve/edges';
import { FAMILY_OF, LANGUAGE_FAMILY } from '../resolve/rules';
import type { LanguageFamily, LanguageRules } from '../resolve/rules';
import { ProjectScopes } from '../resolve/scopes';
import {
  ProjectSymbols,
  bindingsDigest,
  gainedOnly,
  interfaceOf,
  nameContributions,
} from '../resolve/symbols';
import type { FileSymbols } from '../resolve/symbols';

/** What the cross-file pass needs besides the facts of the files. */
export interface ProjectConfig {
  /** Manifests and path aliases, for JavaScript and TypeScript imports. */
  ecma?: EcmaProjectConfig;
  /**
   * Folders that hold a project of their own, as POSIX paths (see `readProjectScopes`).
   * Names are not matched by guessing from one of them into another.
   */
  scopes?: readonly string[];
}

/** How the last `GraphBuilder.update` got its graph. */
export interface BuildStats {
  /** True when every file was resolved, false when only the files a change can reach were. */
  full: boolean;
  /** Files whose imports, calls and uses were resolved in this run. */
  resolved: number;
}

/**
 * Assembles a code graph from per-file facts. This is the cross-file pass: it builds the
 * folder hierarchy and resolves imports, base classes and calls into edges. It reads no
 * files.
 * @param rootName - Name of the project folder, used as the project node's label.
 * @param files - Facts for every indexed file.
 * @param extraDiagnostics - Problems found before extraction, such as unreadable files.
 * @param config - Project configuration read beside the files, such as package manifests.
 * @returns A deterministic graph: nodes and edges sorted by ID.
 */
export function buildCodeGraph(
  rootName: string,
  files: readonly FileFacts[],
  extraDiagnostics: readonly CodeDiagnostic[] = [],
  config: ProjectConfig = {},
): CodeGraph {
  return new GraphBuilder(rootName).update(files, extraDiagnostics, config);
}

/** What the builder keeps for one file between runs. */
interface FileState {
  facts: FileFacts;
  /** The file node and one node per definition, sorted by ID. */
  nodes: CodeNode[];
  resolution: FileResolution;
  /** What resolving the file looked at outside it (see `ProjectSymbols.track`). */
  deps: Set<string>;
  /** `bindingsDigest` of the file when it was last bound. */
  bindings: string;
}

/**
 * Builds the graph of one project again and again as its files change.
 *
 * The first run resolves every file. A later run with the same set of files resolves only
 * the files a change can reach, and takes the nodes and edges of all others from the run
 * before:
 *
 * - the changed files themselves;
 * - when a changed file only gained definitions (a function or a method was added), the
 *   files that had looked for one of the new names and not found it;
 * - when its interface changed in any other way (a definition, import or export removed
 *   or renamed), every file whose resolution looked into that file;
 * - in both cases, every file that looked up a name whose list of definitions changed;
 * - and so on through any file whose imports bind something else as a result.
 *
 * An edit inside a function body changes no interface, so it costs the resolution of one
 * file. A file added or removed, or a changed configuration, resolves everything: where an
 * import leads depends on the whole set of paths.
 *
 * The result is the same graph `buildCodeGraph` gives for the same facts.
 */
export class GraphBuilder {
  /** How the last update was done. */
  stats: BuildStats = { full: true, resolved: 0 };

  private symbols: ProjectSymbols | null = null;
  private states = new Map<string, FileState>();
  /** For each dependency key, the files whose resolution looked at it. */
  private readonly dependents = new Map<string, Set<string>>();
  private shape = '';
  /** The language of every file by path, for links from HTML files. */
  private languages = new Map<string, CodeLanguage>();
  private nodes: CodeNode[] = [];
  private edges: CodeEdge[] = [];
  private externalImports: ExternalImport[] = [];

  /** @param rootName - Name of the project folder, used as the project node's label. */
  constructor(private readonly rootName: string) {}

  /**
   * @param files - Facts for every indexed file, in any order.
   * @param extraDiagnostics - Problems found before extraction, such as unreadable files.
   * @param config - Project configuration read beside the files.
   * @returns The graph. Nodes and edges of files that were not resolved again are the
   *   same objects as in the graph of the run before: do not change them.
   */
  update(
    files: readonly FileFacts[],
    extraDiagnostics: readonly CodeDiagnostic[] = [],
    config: ProjectConfig = {},
  ): CodeGraph {
    const sorted = [...files].sort((a, b) => compare(a.path, b.path));
    // Where an import leads depends on which paths exist and on the configuration.
    const shape = JSON.stringify([
      sorted.map((file) => `${file.language}:${file.path}`),
      config.ecma ?? null,
      config.scopes ?? [],
    ]);
    if (this.symbols === null || shape !== this.shape) {
      this.shape = shape;
      this.rebuild(sorted, config);
    } else {
      this.refresh(sorted);
    }

    const diagnostics: CodeDiagnostic[] = [...extraDiagnostics];
    for (const file of sorted) {
      for (const diagnostic of file.diagnostics) {
        diagnostics.push({ path: file.path, line: diagnostic.line, message: diagnostic.message });
      }
    }
    return {
      version: '1.0',
      rootId: PROJECT_NODE_ID,
      rootName: this.rootName,
      nodes: this.nodes,
      edges: this.edges,
      externalImports: this.externalImports,
      diagnostics: diagnostics.sort(
        (a, b) => compare(a.path, b.path) || a.line - b.line || compare(a.message, b.message),
      ),
    };
  }

  /** Resolves every file from nothing. */
  private rebuild(sorted: readonly FileFacts[], config: ProjectConfig): void {
    const pathsOf = (family: LanguageFamily): string[] =>
      sorted.filter((file) => FAMILY_OF[file.language] === family).map((file) => file.path);
    const scopes = new ProjectScopes(config.scopes);
    const rules = new Map<LanguageFamily, LanguageRules>([
      [LANGUAGE_FAMILY.PYTHON, createPythonRules(pathsOf(LANGUAGE_FAMILY.PYTHON), scopes)],
      [
        LANGUAGE_FAMILY.ECMASCRIPT,
        createEcmaRules(
          pathsOf(LANGUAGE_FAMILY.ECMASCRIPT),
          config.ecma ?? EMPTY_ECMA_CONFIG,
          scopes,
        ),
      ],
    ]);
    const symbols = new ProjectSymbols(sorted, rules, scopes);
    this.symbols = symbols;
    this.languages = new Map(sorted.map((file) => [file.path, file.language]));
    this.states = new Map();
    this.dependents.clear();

    const deps = new Map<string, Set<string>>();
    symbols.bindAll((file) => {
      const set = new Set<string>();
      deps.set(file.facts.path, set);
      return set;
    });
    for (const facts of sorted) {
      const file = symbols.fileAt(facts.path);
      this.store(facts, file, deps.get(facts.path) ?? new Set());
    }
    this.stats = { full: true, resolved: symbols.files.length };
    this.assemble(sorted);
  }

  /** Resolves again what a change to some files can reach. The set of paths is the same. */
  private refresh(sorted: readonly FileFacts[]): void {
    const symbols = this.symbols;
    if (symbols === null) return;

    const changed = sorted.filter((facts) => {
      const before = this.states.get(facts.path)?.facts;
      return before !== facts && before?.hash !== facts.hash;
    });
    if (changed.length === 0) {
      this.stats = { full: false, resolved: 0 };
      return;
    }

    // 1. Put the new facts in place and find out what other files could notice.
    const stale = new Set<string>();
    const noticed = new Set<string>();
    for (const facts of changed) {
      const before = this.states.get(facts.path);
      const old = symbols.fileAt(facts.path);
      stale.add(facts.path);
      if (!before || !old) continue;
      const oldNames = nameContributions(old);
      const next = symbols.replaceFile(facts);
      if (interfaceOf(before.facts) === interfaceOf(facts)) continue;
      // A file that only gained definitions matters to the lookups that missed those
      // names; any other change matters to everything that looked into the file.
      const gained = next ? gainedOnly(old, next) : null;
      for (const key of gained ?? [`f:${facts.path}`]) noticed.add(key);
      const newNames = next ? nameContributions(next) : new Map<string, string>();
      for (const [key, value] of oldNames) if (newNames.get(key) !== value) noticed.add(key);
      for (const key of newNames.keys()) if (!oldNames.has(key)) noticed.add(key);
    }
    for (const key of noticed) {
      for (const path of this.dependents.get(key) ?? []) stale.add(path);
    }

    // 2. Bind the imports of every stale file again. A file whose imports now bind
    //    something else has changed for the files that looked into it, and so on.
    const deps = new Map<string, Set<string>>();
    const queue = [...stale];
    for (let path = queue.pop(); path !== undefined; path = queue.pop()) {
      const file = symbols.fileAt(path);
      if (!file) continue;
      const set = new Set<string>();
      deps.set(path, set);
      symbols.bindFile(file, set);
      if (bindingsDigest(file) === this.states.get(path)?.bindings) continue;
      for (const dependent of this.dependents.get(`f:${path}`) ?? []) {
        if (stale.has(dependent)) continue;
        stale.add(dependent);
        queue.push(dependent);
      }
    }
    symbols.forgetBases();

    // 3. Which sub-projects see which decides name matches everywhere.
    const everything = symbols.refreshVisibleScopes();
    const toResolve = everything ? sorted.map((facts) => facts.path) : [...stale];

    // 4. Resolve.
    const byPath = new Map(sorted.map((facts) => [facts.path, facts]));
    for (const path of toResolve) {
      const facts = byPath.get(path);
      if (!facts) continue;
      const kept = deps.get(path) ?? this.bindingDeps(path);
      this.store(facts, symbols.fileAt(path), kept);
    }
    this.stats = { full: everything, resolved: toResolve.length };
    this.assemble(sorted, new Set(toResolve));
  }

  /**
   * The dependencies a file's binding recorded, for a file that is resolved again without
   * being bound again: what its imports looked at has not changed.
   */
  private bindingDeps(path: string): Set<string> {
    const symbols = this.symbols;
    const file = symbols?.fileAt(path);
    const set = new Set<string>();
    if (symbols && file) symbols.bindFile(file, set);
    return set;
  }

  /** Resolves one file and keeps the result with what it depended on. */
  private store(facts: FileFacts, file: FileSymbols | undefined, deps: Set<string>): void {
    const symbols = this.symbols;
    let resolution: FileResolution;
    if (symbols && file) {
      resolution = symbols.track(deps, () => resolveFile(symbols, file));
    } else {
      // A file of a language with no names to resolve: an HTML file still leads
      // somewhere, by the addresses it writes. Where they lead depends on the set of
      // paths only, which is the same for as long as this builder is not rebuilt.
      const links = facts.links ? resolveLinks(facts, this.languages) : null;
      resolution = {
        edges: links?.edges ?? [],
        externalImports: links?.externalImports ?? [],
        callStats: new Map([
          [
            createFileNodeId(facts.language, facts.path),
            { total: 0, resolved: 0, ambiguous: 0, unmatched: 0 },
          ],
        ]),
      };
    }

    for (const key of this.states.get(facts.path)?.deps ?? []) {
      this.dependents.get(key)?.delete(facts.path);
    }
    // A file always looks at itself; that is not a dependency on anything else.
    deps.delete(`f:${facts.path}`);
    for (const key of deps) {
      const set = this.dependents.get(key);
      if (set) set.add(facts.path);
      else this.dependents.set(key, new Set([facts.path]));
    }
    this.states.set(facts.path, {
      facts,
      nodes: fileNodes(facts, resolution),
      resolution,
      deps,
      bindings: file ? bindingsDigest(file) : '',
    });
  }

  /**
   * Puts the graph's sorted lists together.
   * @param resolved - The files resolved in this run. Everything else in the lists of the
   *   run before is kept as it is. Omitted: build the lists from nothing.
   */
  private assemble(sorted: readonly FileFacts[], resolved?: ReadonlySet<string>): void {
    if (resolved === undefined) {
      const nodes = folderNodes(this.rootName, sorted);
      const edges: CodeEdge[] = [];
      const externalImports: ExternalImport[] = [];
      for (const state of this.states.values()) {
        nodes.push(...state.nodes);
        edges.push(...state.resolution.edges);
        externalImports.push(...state.resolution.externalImports);
      }
      this.nodes = nodes.sort((a, b) => compare(a.id, b.id));
      this.edges = edges.sort((a, b) => compare(a.id, b.id));
      this.externalImports = externalImports.sort(compareExternal);
      return;
    }

    // The folders do not change while the set of paths is the same: only the nodes,
    // edges and imports of the resolved files are taken out and put back.
    const fileIds = new Set<string>();
    const newNodes: CodeNode[] = [];
    const newEdges: CodeEdge[] = [];
    const newExternal: ExternalImport[] = [];
    for (const path of resolved) {
      const state = this.states.get(path);
      if (!state) continue;
      fileIds.add(createFileNodeId(state.facts.language, path));
      newNodes.push(...state.nodes);
      newEdges.push(...state.resolution.edges);
      newExternal.push(...state.resolution.externalImports);
    }
    const ofResolvedFile = (id: string): boolean => {
      const separator = id.indexOf('::');
      return fileIds.has(separator === -1 ? id : id.slice(0, separator));
    };
    this.nodes = mergeSorted(
      this.nodes.filter((node) => !ofResolvedFile(node.id)),
      newNodes.sort((a, b) => compare(a.id, b.id)),
      (a, b) => compare(a.id, b.id),
    );
    this.edges = mergeSorted(
      this.edges.filter((edge) => !ofResolvedFile(edge.source)),
      newEdges.sort((a, b) => compare(a.id, b.id)),
      (a, b) => compare(a.id, b.id),
    );
    this.externalImports = mergeSorted(
      this.externalImports.filter((entry) => !fileIds.has(entry.source)),
      newExternal.sort(compareExternal),
      compareExternal,
    );
  }
}

/** The file node and the node of every definition in the file, sorted by ID. */
function fileNodes(file: FileFacts, resolution: FileResolution): CodeNode[] {
  const fileId = createFileNodeId(file.language, file.path);
  const children = new Map<string | null, number>();
  for (const def of file.defs) children.set(def.parent, (children.get(def.parent) ?? 0) + 1);

  const nodes: CodeNode[] = [
    {
      id: fileId,
      kind: 'file',
      parentId: folderIdOf(dirname(file.path)),
      label: basename(file.path),
      language: file.language,
      path: file.path,
      range: file.range,
      childCount: children.get(null) ?? 0,
      hash: file.hash,
      callStats: resolution.callStats.get(fileId) ?? null,
    },
  ];
  for (const def of file.defs) {
    const id = createSymbolNodeId(fileId, def.qualifiedName);
    const node: CodeNode = {
      id,
      kind: def.kind,
      parentId: def.parent === null ? fileId : createSymbolNodeId(fileId, def.parent),
      label: def.name,
      language: file.language,
      path: file.path,
      range: def.range,
      childCount: children.get(def.qualifiedName) ?? 0,
      hash: def.hash,
      callStats: resolution.callStats.get(id) ?? null,
    };
    if (def.signature !== undefined) node.signature = def.signature;
    if (def.decorators !== undefined) node.decorators = def.decorators;
    nodes.push(node);
  }
  return nodes.sort((a, b) => compare(a.id, b.id));
}

/** The project node and one node per folder that holds an indexed file, directly or not. */
function folderNodes(rootName: string, files: readonly FileFacts[]): CodeNode[] {
  const nodes = new Map<string, CodeNode>();
  const add = (id: string, parentId: string | null, label: string, path: string): CodeNode => {
    const node: CodeNode = {
      id,
      kind: parentId === null ? 'project' : 'folder',
      parentId,
      label,
      language: null,
      path,
      range: null,
      childCount: 0,
      hash: null,
      callStats: null,
    };
    nodes.set(id, node);
    return node;
  };
  add(PROJECT_NODE_ID, null, rootName, '');

  /** Makes the folder node for `path` and those above it, and returns it. */
  const ensure = (path: string): CodeNode | undefined => {
    const id = folderIdOf(path);
    const known = nodes.get(id);
    if (known) return known;
    const parent = ensure(dirname(path));
    if (parent) parent.childCount += 1;
    return add(id, folderIdOf(dirname(path)), basename(path), path);
  };
  for (const file of files) {
    const folder = ensure(dirname(file.path));
    if (folder) folder.childCount += 1;
  }
  return [...nodes.values()];
}

/** The ID of the node for a folder path; the project node for the project folder. */
function folderIdOf(path: string): string {
  return path === '' ? PROJECT_NODE_ID : createFolderNodeId(path);
}

/** Merges two sorted lists into one. */
function mergeSorted<T>(a: readonly T[], b: readonly T[], order: (x: T, y: T) => number): T[] {
  if (b.length === 0) return [...a];
  const merged: T[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const x = a[i] as T;
    const y = b[j] as T;
    if (order(x, y) <= 0) {
      merged.push(x);
      i += 1;
    } else {
      merged.push(y);
      j += 1;
    }
  }
  while (i < a.length) merged.push(a[i++] as T);
  while (j < b.length) merged.push(b[j++] as T);
  return merged;
}

function dirname(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? '' : path.slice(0, slash);
}

function basename(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
