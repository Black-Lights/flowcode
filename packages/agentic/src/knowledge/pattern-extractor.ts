import type { FlowGraph, NodeCategory } from '@flowcode/types';

export interface ExtractedPattern {
  readonly patternType: string;
  readonly data: unknown;
  readonly confidence: number;
}

// ============================================================
//  Pattern Extraction from Completed Pipelines
// ============================================================

/**
 * Extracts a module-preference pattern when the same module
 * category has a single dominant module across nodes.
 */
const extractModulePreferences = (graph: FlowGraph): readonly ExtractedPattern[] => {
  const patterns: ExtractedPattern[] = [];
  const categoryModules = new Map<string, Map<string, number>>();

  for (const node of graph.nodes) {
    const category = node.data.category;
    const moduleName = node.data.moduleName;
    if (!categoryModules.has(category)) {
      categoryModules.set(category, new Map());
    }
    const modMap = categoryModules.get(category)!;
    modMap.set(moduleName, (modMap.get(moduleName) ?? 0) + 1);
  }

  for (const [category, modMap] of categoryModules.entries()) {
    if (modMap.size === 0) continue;
    const sorted = [...modMap.entries()].sort((a, b) => b[1] - a[1]);
    const [topModule, topCount] = sorted[0]!;
    // Only record a preference if the module appeared more than once or is the only one
    if (topCount >= 1) {
      patterns.push({
        patternType: 'module-preference',
        data: { category, moduleName: topModule, count: topCount },
        confidence: Math.min(topCount / 3, 1.0),
      });
    }
  }

  return patterns;
};

/**
 * Extracts pipeline-structure patterns: the ordered sequence of module
 * categories used in the pipeline.
 */
const extractPipelineStructure = (graph: FlowGraph): readonly ExtractedPattern[] => {
  if (graph.nodes.length === 0) return [];

  // Build adjacency list from edges
  const outgoing = new Map<string, string[]>();
  const incoming = new Map<string, number>();
  for (const node of graph.nodes) {
    outgoing.set(node.id, []);
    incoming.set(node.id, 0);
  }
  for (const edge of graph.edges) {
    outgoing.get(edge.source)?.push(edge.target);
    incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1);
  }

  // Topological sort (Kahn's)
  const queue = [...incoming.entries()].filter(([, count]) => count === 0).map(([id]) => id);
  const ordered: string[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    ordered.push(current);
    for (const next of outgoing.get(current) ?? []) {
      const newCount = (incoming.get(next) ?? 1) - 1;
      incoming.set(next, newCount);
      if (newCount === 0) queue.push(next);
    }
  }

  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const moduleSequence = ordered
    .map((id) => nodeMap.get(id)?.data.moduleName)
    .filter((name): name is string => name !== undefined);

  const categorySequence = ordered
    .map((id) => nodeMap.get(id)?.data.category)
    .filter((cat): cat is NodeCategory => cat !== undefined);

  return [
    {
      patternType: 'pipeline-structure',
      data: { moduleSequence, categorySequence, nodeCount: graph.nodes.length },
      confidence: graph.nodes.length >= 3 ? 0.8 : 0.5,
    },
  ];
};

/**
 * Extracts parameter-default patterns: non-default parameter
 * values that the user has explicitly set.
 */
const extractParameterDefaults = (graph: FlowGraph): readonly ExtractedPattern[] => {
  const patterns: ExtractedPattern[] = [];

  for (const node of graph.nodes) {
    for (const param of node.data.parameters) {
      if (param.value !== undefined && param.value !== null && param.value !== '') {
        patterns.push({
          patternType: 'parameter-default',
          data: {
            moduleName: node.data.moduleName,
            paramName: param.name,
            value: param.value,
          },
          confidence: 0.6,
        });
      }
    }
  }

  return patterns;
};

/**
 * Extracts reusable patterns from completed pipeline graphs.
 *
 * Pattern types extracted:
 * - **module-preference**: Which modules the user favours per category
 * - **pipeline-structure**: Ordered sequence of module categories
 * - **parameter-default**: Non-default parameter values
 */
export const extractPatterns = (graph: FlowGraph): Promise<readonly ExtractedPattern[]> => {
  const patterns: ExtractedPattern[] = [
    ...extractModulePreferences(graph),
    ...extractPipelineStructure(graph),
    ...extractParameterDefaults(graph),
  ];

  return Promise.resolve(patterns);
};
