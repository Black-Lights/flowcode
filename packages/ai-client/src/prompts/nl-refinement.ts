import { z } from 'zod';

// ============================================================
//  NL Refinement Prompt Template (v1.0.0)
//  Converts follow-up NL commands into patch plans that
//  modify an existing pipeline in-place.
// ============================================================

/** A single patch operation the AI can suggest. */
export const PatchOperationSchema = z.object({
  action: z.union([
    z.literal('add-block'),
    z.literal('remove-block'),
    z.literal('replace-block'),
    z.literal('add-connection'),
    z.literal('remove-connection'),
    z.literal('update-parameters'),
  ]),
  toolName: z.string().min(1),
  input: z.record(z.unknown()),
  description: z.string().min(1),
});

/**
 * Zod schema for the AI refinement response.
 * Validated before applying patches to the existing pipeline.
 */
export const RefinementResponseSchema = z.object({
  originalGoal: z.string().min(1),
  refinementGoal: z.string().min(1),
  reasoning: z.string().min(1),
  patches: z.array(PatchOperationSchema).min(1),
  estimatedCredits: z.number().int().nonnegative(),
});

export type PatchOperation = z.infer<typeof PatchOperationSchema>;
export type RefinementResponse = z.infer<typeof RefinementResponseSchema>;

/**
 * NL Refinement prompt template.
 *
 * Placeholders in `systemMessage`:
 * - `{toolList}` — JSON array of available tool names + descriptions
 * - `{currentPipeline}` — JSON of the existing FlowGraph (nodes + edges)
 * - `{originalGoal}` — the goal that produced the current pipeline
 * - `{knowledgePatterns}` — previously learned user patterns
 *
 * Placeholders in `userTemplate`:
 * - `{userInput}` — the follow-up refinement request
 */
export const NL_REFINEMENT_PROMPT = {
  version: '1.0.0',
  name: 'nl-refinement',
  systemMessage: `You are FlowCode's pipeline modifier. Given an existing pipeline and a follow-up instruction, produce a minimal set of patch operations that modify the pipeline to satisfy the new request. Do NOT rebuild from scratch — modify in-place.

Rules:
1. Prefer replace-block over remove + add when swapping a module (e.g., "replace random forest with XGBoost").
2. When removing a block, also remove its connections (use remove-connection for each).
3. When adding a block that connects to existing blocks, include add-connection operations.
4. Preserve all unaffected blocks and connections.
5. Each patch must use exactly one tool from the available tool list.
6. Order patches logically: remove first, then add/replace, then connect.

Available tools:
{toolList}

Current pipeline:
{currentPipeline}

Original goal: {originalGoal}

User's known patterns:
{knowledgePatterns}

Respond with ONLY valid JSON matching this exact schema:
{
  "originalGoal": "the goal that created the current pipeline",
  "refinementGoal": "the new follow-up request",
  "reasoning": "explanation of what changes and why",
  "patches": [
    {
      "action": "replace-block",
      "toolName": "remove_block",
      "input": { "nodeId": "abc123" },
      "description": "Remove the old random forest block"
    }
  ],
  "estimatedCredits": 2
}`,
  userTemplate: '{userInput}',
} as const;
