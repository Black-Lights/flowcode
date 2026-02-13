import type { FlowGraph, NodeCategory } from '@flowcode/types';

import type { KnowledgeEntry } from './knowledge-store';

export interface AppliedPattern {
  readonly patternId: string;
  readonly suggestedNodes: readonly string[];
  readonly confidence: number;
}

// ============================================================
//  Pattern Data Shapes (narrowing helpers)
// ============================================================

interface ModulePreferenceData {
  readonly category: string;
  readonly moduleName: string;
  readonly count: number;
}

interface PipelineStructureData {
  readonly moduleSequence: readonly string[];
  readonly categorySequence: readonly string[];
  readonly nodeCount: number;
}

interface ParameterDefaultData {
  readonly moduleName: string;
  readonly paramName: string;
  readonly value: unknown;
}

const isModulePreference = (data: unknown): data is ModulePreferenceData =>
  typeof data === 'object' && data !== null && 'category' in data && 'moduleName' in data;

const isPipelineStructure = (data: unknown): data is PipelineStructureData =>
  typeof data === 'object' &&
  data !== null &&
  'moduleSequence' in data &&
  Array.isArray((data as PipelineStructureData).moduleSequence);

const isParameterDefault = (data: unknown): data is ParameterDefaultData =>
  typeof data === 'object' && data !== null && 'moduleName' in data && 'paramName' in data;

// ============================================================
//  Apply Patterns
// ============================================================

/**
 * Applies stored knowledge patterns to an existing graph to
 * suggest improvements or personalised modifications.
 *
 * Pattern types handled:
 * - **module-preference**: Suggests replacing a generic module
 *   with the user's preferred module for that category.
 * - **pipeline-structure**: Suggests missing pipeline stages
 *   based on typical category sequences.
 * - **parameter-default**: Suggests setting parameters to the
 *   user's preferred values.
 *
 * Returns an array of `AppliedPattern` suggestions that can be
 * shown to the user or injected into the planner prompt.
 */
export const applyPatterns = (
  graph: FlowGraph,
  patterns: readonly KnowledgeEntry[],
): Promise<readonly AppliedPattern[]> => {
  const applied: AppliedPattern[] = [];

  const nodeCategories = new Set<NodeCategory>(graph.nodes.map((n) => n.data.category));
  const nodeModules = new Set(graph.nodes.map((n) => n.data.moduleName));

  for (const pattern of patterns) {
    switch (pattern.patternType) {
      case 'module-preference': {
        if (!isModulePreference(pattern.data)) break;
        const { category, moduleName } = pattern.data;
        // If the graph has nodes in this category but NOT the preferred module
        if (nodeCategories.has(category as NodeCategory) && !nodeModules.has(moduleName)) {
          const relevantNodes = graph.nodes
            .filter((n) => n.data.category === category)
            .map((n) => n.id);
          applied.push({
            patternId: pattern.id,
            suggestedNodes: relevantNodes,
            confidence: 0.7,
          });
        }
        break;
      }

      case 'pipeline-structure': {
        if (!isPipelineStructure(pattern.data)) break;
        const { categorySequence } = pattern.data;
        // Suggest missing categories from the typical pipeline structure
        const missingCategories = categorySequence.filter(
          (cat) => !nodeCategories.has(cat as NodeCategory),
        );
        if (missingCategories.length > 0 && missingCategories.length < categorySequence.length) {
          applied.push({
            patternId: pattern.id,
            suggestedNodes: missingCategories,
            confidence: 0.5,
          });
        }
        break;
      }

      case 'parameter-default': {
        if (!isParameterDefault(pattern.data)) break;
        const { moduleName } = pattern.data;
        // If the graph uses this module, suggest the user's preferred params
        const matchingNodes = graph.nodes
          .filter((n) => n.data.moduleName === moduleName)
          .map((n) => n.id);
        if (matchingNodes.length > 0) {
          applied.push({
            patternId: pattern.id,
            suggestedNodes: matchingNodes,
            confidence: 0.6,
          });
        }
        break;
      }
    }
  }

  return Promise.resolve(applied);
};
