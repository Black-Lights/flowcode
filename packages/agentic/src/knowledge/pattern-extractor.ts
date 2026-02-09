import type { FlowGraph } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

export interface ExtractedPattern {
  readonly patternType: string;
  readonly data: unknown;
  readonly confidence: number;
}

/**
 * Extracts reusable patterns from completed pipeline graphs.
 */
export const extractPatterns = (_graph: FlowGraph): Promise<readonly ExtractedPattern[]> => {
  return Promise.reject(
    new AIServiceError('Not implemented — Phase 2B', { tool: 'pattern_extractor' }),
  );
};
