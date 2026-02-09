import type { AgentContext, ToolResult } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

/**
 * Executes a single plan step by calling the appropriate tool.
 *
 * @throws AIServiceError — always in Phase 0 (not yet implemented).
 */
export function executeStep(
  _toolName: string,
  _input: unknown,
  _context: AgentContext,
): Promise<ToolResult> {
  return Promise.reject(
    new AIServiceError('Not implemented — Phase 1B', {
      component: 'executor',
      method: 'executeStep',
    }),
  );
}
