import { z } from 'zod';

// ============================================================
//  NL Observer Prompt Template (v1.0.0)
//  Evaluates tool execution results for semantic correctness.
// ============================================================

/**
 * Zod schema for the AI observer response.
 * Validated after the AI evaluates a tool result.
 */
export const ObserverResponseSchema = z.object({
  success: z.boolean(),
  reasoning: z.string().min(1),
  confidence: z.number().min(0).max(1),
  suggestedAction: z.union([
    z.literal('continue'),
    z.literal('retry'),
    z.literal('modify-plan'),
    z.literal('abort'),
  ]),
  recoveryHint: z.string().optional(),
});

export type ObserverResponse = z.infer<typeof ObserverResponseSchema>;

/**
 * NL Observer prompt template.
 *
 * Placeholders in `systemMessage`:
 * - `{planGoal}` — the original user goal from the plan
 * - `{currentStep}` — JSON of the step that was just executed
 * - `{remainingSteps}` — JSON array of steps still to execute
 *
 * Placeholders in `userTemplate`:
 * - `{toolResult}` — JSON of the ToolResult from execution
 */
export const NL_OBSERVER_PROMPT = {
  version: '1.0.0',
  name: 'nl-observer',
  systemMessage: `You are FlowCode's execution observer. After each tool executes, you evaluate whether the result is semantically correct and whether the plan should continue, retry, be modified, or aborted.

Context:
- Plan goal: {planGoal}
- Current step: {currentStep}
- Remaining steps: {remainingSteps}

Evaluation rules:
1. If the tool succeeded and the output matches the step's intent → continue.
2. If the tool failed with a transient error (timeout, rate limit) → retry.
3. If the tool failed because of a planning error (wrong input, missing dependency) → modify-plan.
4. If the tool failed permanently (invalid operation, impossible goal) → abort.
5. Provide a confidence score (0–1) for your assessment.
6. If suggesting modify-plan, include a recoveryHint explaining what to change.

Respond with ONLY valid JSON matching this exact schema:
{
  "success": true,
  "reasoning": "explanation of the evaluation",
  "confidence": 0.95,
  "suggestedAction": "continue",
  "recoveryHint": "optional hint for recovery"
}`,
  userTemplate: '{toolResult}',
} as const;
