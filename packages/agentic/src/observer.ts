import { NL_OBSERVER_PROMPT, ObserverResponseSchema } from '@flowcode/ai-client';
import type { AgentContext, AIProvider, ToolResult } from '@flowcode/types';

import type { AgentPlan, PlanStep } from './planner';

// ============================================================
//  Observation
// ============================================================

/** Observation from evaluating a tool result. */
export interface Observation {
  readonly success: boolean;
  readonly shouldRetry: boolean;
  readonly reason: string;
  readonly confidence: number;
  readonly suggestedAction: 'continue' | 'retry' | 'modify-plan' | 'abort';
  readonly recoveryHint?: string;
}

// ============================================================
//  Rule-Based Observer (preserved from Phase 1B)
// ============================================================

/**
 * Evaluates a tool result using deterministic pattern matching.
 * Fast and free — handles simple success/failure classification.
 */
export const observeRuleBased = (
  result: ToolResult,
  _step: PlanStep,
  _context: AgentContext,
): Observation => {
  if (result.success) {
    return {
      success: true,
      shouldRetry: false,
      reason: `Tool ${result.toolName} completed successfully in ${String(result.durationMs)}ms`,
      confidence: 1.0,
      suggestedAction: 'continue',
    };
  }

  // Classify error as transient (retryable) or permanent
  const errorMsg = result.error ?? '';
  const isTransient =
    errorMsg.includes('timeout') ||
    errorMsg.includes('rate limit') ||
    errorMsg.includes('STEP_TIMEOUT') ||
    errorMsg.includes('AI_RATE_LIMITED');

  return {
    success: false,
    shouldRetry: isTransient,
    reason: result.error ?? `Tool ${result.toolName} failed with unknown error`,
    confidence: isTransient ? 0.8 : 0.9,
    suggestedAction: isTransient ? 'retry' : 'abort',
  };
};

// ============================================================
//  AI-Powered Observer (Phase 2B)
// ============================================================

/**
 * Interpolates placeholders in a template string using `{key}` syntax.
 */
const interpolate = (template: string, vars: Record<string, string>): string =>
  template.replace(/\{(\w+)\}/g, (_match: string, key: string): string => vars[key] ?? '');

/**
 * Evaluates a tool result using AI semantic analysis.
 * Determines if the output actually achieves the step's intent.
 */
export const observeAI = async (
  result: ToolResult,
  step: PlanStep,
  _context: AgentContext,
  plan: AgentPlan,
  aiProvider: AIProvider,
): Promise<Observation> => {
  const remainingSteps = plan.steps.filter((s) => s.order > step.order);

  const systemMessage = interpolate(NL_OBSERVER_PROMPT.systemMessage, {
    planGoal: plan.goal,
    currentStep: JSON.stringify(step),
    remainingSteps: JSON.stringify(remainingSteps),
  });

  const userMessage = interpolate(NL_OBSERVER_PROMPT.userTemplate, {
    toolResult: JSON.stringify(result),
  });

  const rawResponse = await aiProvider.generatePipeline({
    prompt: `${systemMessage}\n\n${userMessage}`,
    context: _context.graph,
  });

  const parsed = ObserverResponseSchema.parse(rawResponse);

  return {
    success: parsed.success,
    shouldRetry: parsed.suggestedAction === 'retry',
    reason: parsed.reasoning,
    confidence: parsed.confidence,
    suggestedAction: parsed.suggestedAction,
    recoveryHint: parsed.recoveryHint,
  };
};

// ============================================================
//  Main Entry Point — Hybrid Observer
// ============================================================

/**
 * Evaluates a tool result and decides whether to continue, retry, or fail.
 *
 * Routing:
 * 1. Simple success/failure → rule-based (instant, free)
 * 2. Complex semantic evaluation → AI-powered (if provider available)
 * 3. Fallback to rule-based if no AI provider
 */
export const observe = async (
  result: ToolResult,
  step: PlanStep,
  context: AgentContext,
  plan?: AgentPlan,
  aiProvider?: AIProvider,
): Promise<Observation> => {
  // Simple cases: rule-based is sufficient
  if (result.success) {
    return observeRuleBased(result, step, context);
  }

  // For failures with an AI provider and a plan, use semantic evaluation
  if (aiProvider && plan) {
    try {
      return await observeAI(result, step, context, plan, aiProvider);
    } catch {
      // AI observation failed — fall back to rules
      return observeRuleBased(result, step, context);
    }
  }

  // Default: rule-based
  return observeRuleBased(result, step, context);
};
