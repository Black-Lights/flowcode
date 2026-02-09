import type { FlowGraph } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

import type { KnowledgeEntry } from './knowledge-store';

export interface AppliedPattern {
  readonly patternId: string;
  readonly suggestedNodes: readonly string[];
  readonly confidence: number;
}

/**
 * Applies stored patterns to a graph to suggest improvements.
 */
export const applyPatterns = (
  _graph: FlowGraph,
  _patterns: readonly KnowledgeEntry[],
): Promise<readonly AppliedPattern[]> => {
  return Promise.reject(
    new AIServiceError('Not implemented — Phase 2B', { tool: 'pattern_applier' }),
  );
};
