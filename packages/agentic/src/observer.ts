import type { ToolResult } from '@flowcode/types';
import type { AgentContext } from '@flowcode/types';

import type { PlanStep } from './planner';

// ============================================================
//  Observation
// ============================================================

/** Observation from evaluating a tool result. */
export interface Observation {
  readonly success: boolean;
  readonly shouldRetry: boolean;
  readonly reason: string;
}

// ============================================================
//  Observer (Phase 1B — Rule-Based)
// ============================================================

/**
 * Evaluates a tool result and decides whether to continue, retry, or fail.
 *
 * Phase 1B observation is simple (rule-based):
 * - Tool succeeded → success, no retry
 * - Tool failed with transient error (timeout, rate-limit) → retry
 * - Tool failed with permanent error → no retry
 *
 * Phase 2A upgrades this to use AI for semantic observation.
 */
export const observe = (
  result: ToolResult,
  _step: PlanStep,
  _context: AgentContext,
): Promise<Observation> => {
  if (result.success) {
    return Promise.resolve({
      success: true,
      shouldRetry: false,
      reason: `Tool ${result.toolName} completed successfully in ${String(result.durationMs)}ms`,
    });
  }

  // Classify error as transient (retryable) or permanent
  const errorMsg = result.error ?? '';
  const isTransient =
    errorMsg.includes('timeout') ||
    errorMsg.includes('rate limit') ||
    errorMsg.includes('STEP_TIMEOUT') ||
    errorMsg.includes('AI_RATE_LIMITED');

  return Promise.resolve({
    success: false,
    shouldRetry: isTransient,
    reason: result.error ?? `Tool ${result.toolName} failed with unknown error`,
  });
};
