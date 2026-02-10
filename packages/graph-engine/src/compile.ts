import type { FlowEdge, FlowNode } from '@flowcode/types';

// ============================================================
//  Transitive Dependency Resolution
// ============================================================

/**
 * Returns all upstream nodes that a given node depends on (transitively).
 * Performs a reverse BFS from the target node.
 *
 * @param nodeId - The node to resolve dependencies for.
 * @param nodes - All nodes in the graph.
 * @param edges - All edges in the graph.
 * @returns Array of upstream FlowNodes the target depends on (not including itself).
 */
export function resolveNodeDependencies(
  nodeId: string,
  nodes: FlowNode[],
  edges: FlowEdge[],
): FlowNode[] {
  const nodeMap = new Map<string, FlowNode>();
  for (const node of nodes) {
    nodeMap.set(node.id, node);
  }

  // Build reverse adjacency: target → sources
  const reverseAdj = new Map<string, string[]>();
  for (const node of nodes) {
    reverseAdj.set(node.id, []);
  }
  for (const edge of edges) {
    const sources = reverseAdj.get(edge.target);
    if (sources) {
      sources.push(edge.source);
    }
  }

  // BFS from nodeId following reverse edges
  const visited = new Set<string>();
  const queue: string[] = [...(reverseAdj.get(nodeId) ?? [])];
  const result: FlowNode[] = [];

  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined || visited.has(current)) continue;
    visited.add(current);

    const node = nodeMap.get(current);
    if (node) {
      result.push(node);
    }

    const upstreamIds = reverseAdj.get(current) ?? [];
    for (const upId of upstreamIds) {
      if (!visited.has(upId)) {
        queue.push(upId);
      }
    }
  }

  return result;
}

// ============================================================
//  Package Dependency Extraction
// ============================================================

/**
 * Extracts the set of Python packages required by all nodes in the graph.
 * Uses the `moduleName` property and maps common module prefixes to pip packages.
 *
 * @param nodes - All nodes whose packages should be resolved.
 * @returns Sorted array of unique package names.
 */
export function resolvePackageDependencies(nodes: FlowNode[]): string[] {
  const packages = new Set<string>();

  for (const node of nodes) {
    const pkg = moduleNameToPackage(node.data.moduleName);
    if (pkg) {
      packages.add(pkg);
    }
  }

  return [...packages].sort();
}

// ============================================================
//  Helpers
// ============================================================

/**
 * Known mappings from Python module names to pip package names.
 * Covers the top-50 modules in the FlowCode module library.
 */
const MODULE_TO_PACKAGE: Record<string, string> = {
  pandas: 'pandas',
  numpy: 'numpy',
  sklearn: 'scikit-learn',
  matplotlib: 'matplotlib',
  xgboost: 'xgboost',
  seaborn: 'seaborn',
  scipy: 'scipy',
  pickle: '', // stdlib — no pip install needed
  json: '', // stdlib
  builtins: '', // stdlib
};

/**
 * Maps a `moduleName` (e.g., "sklearn.model_selection.train_test_split") to a pip package.
 * @param moduleName - The module name from the node data.
 * @returns The pip package name, or undefined for stdlib modules.
 */
function moduleNameToPackage(moduleName: string): string | undefined {
  // Extract the top-level module: "sklearn.model_selection.train_test_split" → "sklearn"
  const topLevel = moduleName.split('.')[0];
  if (!topLevel) return undefined;

  const mapped = MODULE_TO_PACKAGE[topLevel];
  // If mapped is empty string → stdlib, skip it
  if (mapped === '') return undefined;
  // If mapped exists → use it
  if (mapped) return mapped;

  // Fall back: if not in the map, assume the top-level name IS the package
  return topLevel;
}
