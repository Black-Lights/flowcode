import type { CodeEdge, CodeGraph, CodeNode } from '@flowcode/types';

import { buildCodeGraph } from '../graph/build';
import type { EcmaProjectConfig } from '../languages/ecmascript/config';
import {
  createJavaScriptExtractor,
  createTypeScriptExtractor,
} from '../languages/ecmascript/extract';
import type { LanguageExtractor } from '../languages/language';
import { createPythonExtractor } from '../languages/python/extract';

/**
 * Builds a graph from in-memory Python files, for tests of cross-file behaviour.
 * @param files - File content by POSIX path relative to the project root.
 * @returns The graph for a project named `test`.
 */
export async function graphOf(files: Record<string, string>): Promise<CodeGraph> {
  const extractor = await createPythonExtractor();
  const facts = Object.entries(files).map(([path, text]) => extractor.extract(path, text));
  return buildCodeGraph('test', facts);
}

/**
 * Builds a graph from in-memory files of any indexed language, chosen by extension.
 * @param files - File content by POSIX path relative to the project root.
 * @param ecma - Package manifests and path aliases, as `readEcmaProjectConfig` would return them.
 * @param scopes - Folders that hold a project of their own, as `readProjectScopes` would
 *   return them.
 * @returns The graph for a project named `test`.
 */
export async function projectGraphOf(
  files: Record<string, string>,
  ecma?: EcmaProjectConfig,
  scopes: readonly string[] = [],
): Promise<CodeGraph> {
  const extractors: LanguageExtractor[] = await Promise.all([
    createPythonExtractor(),
    createJavaScriptExtractor(),
    createTypeScriptExtractor(),
  ]);
  const facts = Object.entries(files).map(([path, text]) => {
    const extension = path.slice(path.lastIndexOf('.')).toLowerCase();
    const extractor = extractors.find((candidate) => candidate.extensions.includes(extension));
    if (!extractor) throw new Error(`No extractor for ${path}`);
    return extractor.extract(path, text);
  });
  return buildCodeGraph('test', facts, [], { ...(ecma ? { ecma } : {}), scopes });
}

/** Joins lines into file content with a trailing newline. */
export function py(...lines: string[]): string {
  return `${lines.join('\n')}\n`;
}

/** Finds a node by ID or fails the test. */
export function nodeOf(graph: CodeGraph, id: string): CodeNode {
  const node = graph.nodes.find((candidate) => candidate.id === id);
  if (!node) throw new Error(`No node ${id}`);
  return node;
}

/** Finds an edge by kind and endpoints, or returns undefined. */
export function edgeOf(
  graph: CodeGraph,
  kind: CodeEdge['kind'],
  source: string,
  target: string,
): CodeEdge | undefined {
  return graph.edges.find(
    (edge) => edge.kind === kind && edge.source === source && edge.target === target,
  );
}

/** Lists edges of one kind as `source -> target` strings. */
export function edgesOf(graph: CodeGraph, kind: CodeEdge['kind']): string[] {
  return graph.edges
    .filter((edge) => edge.kind === kind)
    .map((edge) => `${edge.source} -> ${edge.target}`);
}
