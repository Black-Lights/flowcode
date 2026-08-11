import { z } from 'zod';

// ============================================================
//  NL Planner Prompt Template (v1.0.0)
//  Converts natural language pipeline descriptions into
//  structured AgentPlan step sequences.
// ============================================================

/**
 * Zod schema for a single step in the AI planner response.
 * The AI returns this structure for each tool invocation.
 */
export const PlannerStepResponseSchema = z.object({
  toolName: z.string().min(1),
  input: z.record(z.unknown()),
  description: z.string().min(1),
});

/**
 * Zod schema for the full AI planner response.
 * Validated before converting into an AgentPlan.
 */
export const PlannerResponseSchema = z.object({
  goal: z.string().min(1),
  reasoning: z.string().min(1),
  steps: z.array(PlannerStepResponseSchema).min(1),
  estimatedCredits: z.number().int().nonnegative(),
  estimatedBlocks: z.number().int().nonnegative(),
  estimatedConnections: z.number().int().nonnegative(),
});

export type PlannerStepResponse = z.infer<typeof PlannerStepResponseSchema>;
export type PlannerResponse = z.infer<typeof PlannerResponseSchema>;

/**
 * NL Planner prompt template.
 *
 * Placeholders in `systemMessage`:
 * - `{toolList}` — JSON array of available tool names + descriptions
 * - `{workspaceFiles}` — list of user's workspace file paths
 * - `{knowledgePatterns}` — previously learned user patterns
 *
 * Placeholders in `userTemplate`:
 * - `{userInput}` — the raw natural language request
 */
export const NL_PLANNER_PROMPT = {
  version: '1.0.0',
  name: 'nl-planner',
  systemMessage: `You are FlowCode's pipeline architect. Given a natural language description, produce a step-by-step plan using the available tools. Each step MUST use exactly one tool from the available tool list.

Rules:
1. Every block must be created with create_block before it can be connected.
2. Use connect_ports to wire blocks together after creation.
3. Use search_modules first if the user's description is ambiguous and you need to find the right module.
4. Always specify the full tool input — never leave required fields empty.
5. Order steps logically: create blocks first, then connect them.
6. Estimate total credits, blocks, and connections accurately.
7. CRITICAL: You MUST assign a unique 'id' (e.g., "node_1", "node_2") to every create_block step. Use these exact IDs in subsequent connect_ports steps (sourceNodeId/targetNodeId).

Available tools:
{toolList}

User's workspace files:
{workspaceFiles}

User's known patterns:
{knowledgePatterns}

Respond with ONLY valid JSON matching this exact schema:
{
  "goal": "the original user request",
  "reasoning": "brief explanation of why this plan achieves the goal",
  "steps": [
    {
      "toolName": "create_block",
      "input": { "id": "node_1", "moduleName": "pandas.read_csv" },
      "description": "Create node_1 for loading data"
    }
  ],
  "estimatedCredits": 3,
  "estimatedBlocks": 5,
  "estimatedConnections": 4
}`,
  userTemplate: '{userInput}',
} as const;
