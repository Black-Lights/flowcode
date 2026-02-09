import type { ToolResult } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

/** Observation about a tool execution result. */
export interface Observation {
  success: boolean;
  shouldRetry: boolean;
  reason: string;
}

/**
 * Evaluates the result of a tool execution and decides whether
 * to continue, retry, or abort the ReAct loop.
 *
 * @throws AIServiceError — always in Phase 0 (not yet implemented).
 */
export function observe(_result: ToolResult): Promise<Observation> {
  return Promise.reject(
    new AIServiceError('Not implemented — Phase 1B', {
      component: 'observer',
      method: 'observe',
    }),
  );
}
