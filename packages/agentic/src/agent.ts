import type { AgentContext, ToolResult } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

/**
 * Maximum number of ReAct iterations before aborting.
 */
export const MAX_ITERATIONS = 10;

/**
 * Timeout per step in milliseconds.
 */
export const STEP_TIMEOUT_MS = 5000;

/**
 * Runs the ReAct loop for a given natural-language request.
 *
 * 1. REASON — Analyse the request and current graph context.
 * 2. PLAN — Break the task into steps (produces plan artifact).
 * 3. ACT — Execute the current step via a tool.
 * 4. OBSERVE — Check the result.
 * 5. ITERATE — Revise if needed (up to MAX_ITERATIONS).
 * 6. COMPLETE — Produce verification artifacts.
 *
 * @throws AIServiceError — always in Phase 0 (not yet implemented).
 */
export function runReActLoop(_request: string, _context: AgentContext): Promise<ToolResult[]> {
  return Promise.reject(
    new AIServiceError('Not implemented — Phase 1B', {
      component: 'agent',
      method: 'runReActLoop',
    }),
  );
}
