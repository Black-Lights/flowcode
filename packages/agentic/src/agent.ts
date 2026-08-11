import type { AgentContext, AIProvider, AnyArtifact, Tool, ToolResult } from '@flowcode/types';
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
export const STEP_TIMEOUT_MS = 30_000;

// ============================================================
//  Agent Loop Types
// ============================================================

/** Events emitted during the agent loop for real-time streaming. */
export interface AgentEvent {
  readonly type: 'agent:plan' | 'agent:step' | 'agent:complete' | 'agent:error';
  readonly data: unknown;
}

/** Callback for streaming events from the loop to the service layer. */
export type OnAgentEvent = (event: AgentEvent) => void;

/** Result of a complete agent loop run. */
export interface AgentLoopResult {
  readonly success: boolean;
  readonly iterations: number;
  readonly artifacts: AnyArtifact[];
  readonly toolResults: ToolResult[];
  readonly finalOutput: unknown;
  readonly error?: string;
  readonly plan?: AgentPlan;
}

/** Parameters for the ReAct loop. */
export interface ReActLoopParams {
  readonly goal: string;
  readonly tools: Tool[];
  readonly context: AgentContext;
  readonly aiProvider?: AIProvider;
  readonly onEvent?: OnAgentEvent;
}

// ============================================================
//  ReAct Loop
// ============================================================

/**
 * Core ReAct loop implementation.
 *
 * Flow (from Dev Pipeline §2.1):
 * 1. REASON: Analyse the goal and context
 * 2. PLAN: Create a step-by-step execution plan (AI-powered if provider given)
 * 3. ACT: Execute each step by calling tools
 * 4. OBSERVE: Evaluate the result — does it satisfy the goal?
 * 5. ITERATE: If observation says retry, revise plan and continue
 * 6. COMPLETE: Return final result with artifacts
 *
 * Constraints:
 * - Max 10 iterations (prevents infinite loops)
 * - 30s timeout per step (prevents hanging)
 * - On failure after max iterations, falls back gracefully
 */
export const runReActLoop = async (params: ReActLoopParams): Promise<AgentLoopResult> => {
  const { goal, tools, context, aiProvider, onEvent } = params;
  const allToolResults: ToolResult[] = [];
  const allArtifacts: AnyArtifact[] = [];

  let iterations = 0;
  let currentPlan: AgentPlan | null = null;

  const emit = (event: AgentEvent): void => {
    onEvent?.(event);
  };

  try {
    // REASON + PLAN: Create initial execution plan (with AI if provider given)
    currentPlan = await createPlan(goal, context, tools, aiProvider);

    // Emit the plan so the service layer can stream it to the frontend
    emit({
      type: 'agent:plan',
      data: currentPlan,
    });

    // Execute plan steps with observation loop
    for (const step of currentPlan.steps) {
      if (iterations >= MAX_ITERATIONS) {
        const result: AgentLoopResult = {
          success: false,
          iterations,
          artifacts: allArtifacts,
          toolResults: allToolResults,
          finalOutput: null,
          error: `Max iterations (${String(MAX_ITERATIONS)}) reached`,
          plan: currentPlan,
        };
        emit({ type: 'agent:complete', data: result });
        return result;
      }

      iterations++;

      // Emit step-starting event
      emit({
        type: 'agent:step',
        data: {
          stepId: step.id,
          toolName: step.toolName,
          status: 'running',
          description: step.description,
        },
      });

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

      // Emit step-completed event with the tool result
      emit({
        type: 'agent:step',
        data: {
          stepId: step.id,
          toolName: step.toolName,
          status: toolResult.success ? 'completed' : 'failed',
          description: step.description,
          output: toolResult.output,
          error: toolResult.error,
        },
      });

      // OBSERVE: Evaluate the result
      const observation = await observe(toolResult, step, context);

      if (!observation.success && observation.shouldRetry) {
        // Re-plan if the observation says we need to adjust
        if (iterations < MAX_ITERATIONS) {
          currentPlan = await createPlan(
            `${goal} (retry: ${observation.reason})`,
            context,
            tools,
            aiProvider,
          );
          emit({ type: 'agent:plan', data: currentPlan });
          // Continue with the new plan's remaining steps
          continue;
        }
      }

      if (!observation.success && !observation.shouldRetry) {
        // Non-recoverable failure
        const result: AgentLoopResult = {
          success: false,
          iterations,
          artifacts: allArtifacts,
          toolResults: allToolResults,
          finalOutput: toolResult.output,
          error: observation.reason,
          plan: currentPlan,
        };
        emit({ type: 'agent:complete', data: result });
        return result;
      }
    }

    // COMPLETE: All steps executed successfully
    const lastResult =
      allToolResults.length > 0 ? allToolResults[allToolResults.length - 1] : undefined;
    const finalOutput = lastResult?.output ?? null;

    const result: AgentLoopResult = {
      success: true,
      iterations,
      artifacts: allArtifacts,
      toolResults: allToolResults,
      finalOutput,
      plan: currentPlan,
    };
    emit({ type: 'agent:complete', data: result });
    return result;
  } catch (error) {
    // Graceful degradation: if loop fails entirely, return what we have
    const result: AgentLoopResult = {
      success: false,
      iterations,
      artifacts: allArtifacts,
      toolResults: allToolResults,
      finalOutput: null,
      error: error instanceof Error ? error.message : String(error),
      plan: currentPlan ?? undefined,
    };
    emit({ type: 'agent:error', data: result });
    return result;
  }
};
