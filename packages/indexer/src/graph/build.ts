import {
  PROJECT_NODE_ID,
  createFileNodeId,
  createFolderNodeId,
  createSymbolNodeId,
} from '@flowcode/types';
import type { CodeDiagnostic, CodeGraph, CodeNode } from '@flowcode/types';

import { EMPTY_ECMA_CONFIG } from '../languages/ecmascript/config';
import type { EcmaProjectConfig } from '../languages/ecmascript/config';
import { createEcmaRules } from '../languages/ecmascript/rules';
import type { FileFacts } from '../languages/language';
import { createPythonRules } from '../languages/python/rules';
import { resolveEdges } from '../resolve/edges';
import { FAMILY_OF, LANGUAGE_FAMILY } from '../resolve/rules';
import type { LanguageFamily, LanguageRules } from '../resolve/rules';
import { ProjectScopes } from '../resolve/scopes';
import { ProjectSymbols } from '../resolve/symbols';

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

/**
 * Assembles a code graph from per-file facts. This is the cross-file pass: it builds the
 * folder hierarchy and resolves imports, base classes and calls into edges. It reads no
 * files, so re-indexing one changed file means replacing that file's facts and calling
 * this again.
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
  const sorted = [...files].sort((a, b) => compare(a.path, b.path));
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
  const resolved = resolveEdges(new ProjectSymbols(sorted, rules, scopes));

  const nodes = new Map<string, CodeNode>();
  nodes.set(PROJECT_NODE_ID, {
    id: PROJECT_NODE_ID,
    kind: 'project',
    parentId: null,
    label: rootName,
    language: null,
    path: '',
    range: null,
    childCount: 0,
    hash: null,
    callStats: null,
  });

  const diagnostics: CodeDiagnostic[] = [...extraDiagnostics];
  for (const file of sorted) {
    const fileId = createFileNodeId(file.language, file.path);
    nodes.set(fileId, {
      id: fileId,
      kind: 'file',
      parentId: ensureFolders(nodes, dirname(file.path)),
      label: basename(file.path),
      language: file.language,
      path: file.path,
      range: file.range,
      childCount: 0,
      hash: file.hash,
      callStats: resolved.callStats.get(fileId) ?? null,
    });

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
        childCount: 0,
        hash: def.hash,
        callStats: resolved.callStats.get(id) ?? null,
      };
      if (def.signature !== undefined) node.signature = def.signature;
      if (def.decorators !== undefined) node.decorators = def.decorators;
      nodes.set(id, node);
    }

    for (const diagnostic of file.diagnostics) {
      diagnostics.push({ path: file.path, line: diagnostic.line, message: diagnostic.message });
    }
  }

  for (const node of nodes.values()) {
    const parent = node.parentId === null ? undefined : nodes.get(node.parentId);
    if (parent) parent.childCount += 1;
  }

  return {
    version: '1.0',
    rootId: PROJECT_NODE_ID,
    rootName,
    nodes: [...nodes.values()].sort((a, b) => compare(a.id, b.id)),
    edges: resolved.edges,
    externalImports: resolved.externalImports,
    diagnostics: diagnostics.sort(
      (a, b) => compare(a.path, b.path) || a.line - b.line || compare(a.message, b.message),
    ),
  };
}

/** Creates the folder node for `path` and its ancestors if missing, and returns its ID. */
function ensureFolders(nodes: Map<string, CodeNode>, path: string): string {
  if (path === '') return PROJECT_NODE_ID;
  const id = createFolderNodeId(path);
  if (!nodes.has(id)) {
    nodes.set(id, {
      id,
      kind: 'folder',
      parentId: ensureFolders(nodes, dirname(path)),
      label: basename(path),
      language: null,
      path,
      range: null,
      childCount: 0,
      hash: null,
      callStats: null,
    });
  }
  return id;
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
