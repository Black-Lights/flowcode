import type { AgentContext, AnyArtifact, Tool, ToolResult } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

import { executeStep } from './executor';
import { observe } from './observer';
import type { AgentPlan } from './planner';
import { createPlan } from './planner';

// ============================================================
//  Constants
// ============================================================

/** Maximum number of ReAct iterations before aborting. */
export const MAX_ITERATIONS = 10;

/** Timeout per step in milliseconds. */
export const STEP_TIMEOUT_MS = 5_000;

// ============================================================
//  Agent Loop Result
// ============================================================

/** Result of a complete agent loop run. */
export interface AgentLoopResult {
  readonly success: boolean;
  readonly iterations: number;
  readonly artifacts: AnyArtifact[];
  readonly toolResults: ToolResult[];
  readonly finalOutput: unknown;
  readonly error?: string;
}

// ============================================================
//  ReAct Loop
// ============================================================

/**
 * Core ReAct loop implementation.
 *
 * Flow (from Dev Pipeline §2.1):
 * 1. REASON: Analyse the goal and context
 * 2. PLAN: Create a step-by-step execution plan
 * 3. ACT: Execute each step by calling tools
 * 4. OBSERVE: Evaluate the result — does it satisfy the goal?
 * 5. ITERATE: If observation says retry, revise plan and continue
 * 6. COMPLETE: Return final result with artifacts
 *
 * Constraints:
 * - Max 10 iterations (prevents infinite loops)
 * - 5s timeout per step (prevents hanging)
 * - On failure after max iterations, falls back gracefully
 */
export const runReActLoop = async (params: {
  goal: string;
  tools: Tool[];
  context: AgentContext;
}): Promise<AgentLoopResult> => {
  const { goal, tools, context } = params;
  const allToolResults: ToolResult[] = [];
  const allArtifacts: AnyArtifact[] = [];

  let iterations = 0;
  let currentPlan: AgentPlan | null = null;

  try {
    // REASON + PLAN: Create initial execution plan
    currentPlan = await createPlan(goal, context, tools);

    // Execute plan steps with observation loop
    for (const step of currentPlan.steps) {
      if (iterations >= MAX_ITERATIONS) {
        return {
          success: false,
          iterations,
          artifacts: allArtifacts,
          toolResults: allToolResults,
          finalOutput: null,
          error: `Max iterations (${String(MAX_ITERATIONS)}) reached`,
        };
      }

      iterations++;

      // ACT: Execute the step with timeout
      const toolResult = await Promise.race([
        executeStep(step, tools, context),
        new Promise<ToolResult>((_, reject) => {
          setTimeout(() => {
            reject(
              new AIServiceError('Step timeout', {
                code: 'STEP_TIMEOUT',
              }),
            );
          }, STEP_TIMEOUT_MS);
        }),
      ]);

      allToolResults.push(toolResult);

      // OBSERVE: Evaluate the result
      const observation = await observe(toolResult, step, context);

      if (!observation.success && observation.shouldRetry) {
        // Re-plan if the observation says we need to adjust
        if (iterations < MAX_ITERATIONS) {
          currentPlan = await createPlan(`${goal} (retry: ${observation.reason})`, context, tools);
          // Continue with the new plan's remaining steps
          continue;
        }
      }

      if (!observation.success && !observation.shouldRetry) {
        // Non-recoverable failure
        return {
          success: false,
          iterations,
          artifacts: allArtifacts,
          toolResults: allToolResults,
          finalOutput: toolResult.output,
          error: observation.reason,
        };
      }
    }

    // COMPLETE: All steps executed successfully
    const lastResult =
      allToolResults.length > 0 ? allToolResults[allToolResults.length - 1] : undefined;
    const finalOutput = lastResult?.output ?? null;

    return {
      success: true,
      iterations,
      artifacts: allArtifacts,
      toolResults: allToolResults,
      finalOutput,
    };
  } catch (error) {
    // Graceful degradation: if loop fails entirely, return what we have
    return {
      success: false,
      iterations,
      artifacts: allArtifacts,
      toolResults: allToolResults,
      finalOutput: null,
      error: error instanceof Error ? error.message : String(error),
    };
  }
};
