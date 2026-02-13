import { nanoid } from 'nanoid';

import { NL_PLANNER_PROMPT, PlannerResponseSchema } from '@flowcode/ai-client';
import type { AgentContext, AIProvider, Tool } from '@flowcode/types';

// ============================================================
//  Plan Step & Agent Plan
// ============================================================

/** A single step in an agent's execution plan. */
export interface PlanStep {
  readonly id: string;
  readonly toolName: string;
  readonly input: Record<string, unknown>;
  readonly description: string;
  readonly order: number;
}

/** The full plan produced by the planner. */
export interface AgentPlan {
  readonly id: string;
  readonly goal: string;
  readonly steps: PlanStep[];
  readonly reasoning: string;
  readonly createdAt: string;
  readonly estimatedCredits: number;
  readonly estimatedBlocks: number;
  readonly estimatedConnections: number;
}

// ============================================================
//  Rule-Based Planner (preserved from Phase 1B)
// ============================================================

/**
 * Attempts to create a plan using deterministic pattern matching.
 * Returns an empty-steps plan when no rule matches.
 */
export const createRuleBasedPlan = (
  goal: string,
  context: AgentContext,
  availableTools: Tool[],
): AgentPlan => {
  const toolNames = new Set(availableTools.map((t) => t.name));
  const steps: PlanStep[] = [];

  const goalLower = goal.toLowerCase();

  if (goalLower.includes('generate block') || goalLower.includes('create block')) {
    const moduleMatch =
      goal.match(/for\s+["']?([^"']+?)["']?\s*$/i) ?? goal.match(/block\s+["']?([^"']+?)["']?/i);
    const moduleName = moduleMatch?.[1]?.trim() ?? '';

    if (toolNames.has('create_block')) {
      steps.push({
        id: nanoid(10),
        toolName: 'create_block',
        input: { moduleName },
        description: `Generate block definition for ${moduleName}`,
        order: 0,
      });
    }
  }

  if (goalLower.includes('validate connection') || goalLower.includes('check connection')) {
    if (toolNames.has('validate_connection')) {
      const connectionData = (context as unknown as Record<string, unknown>).connectionData ?? {};
      steps.push({
        id: nanoid(10),
        toolName: 'validate_connection',
        input: connectionData as Record<string, unknown>,
        description: 'Validate the connection between ports',
        order: 0,
      });
    }
  }

  if (goalLower.includes('fix') || goalLower.includes('suggest fix')) {
    if (toolNames.has('suggest_fix')) {
      const connectionData = (context as unknown as Record<string, unknown>).connectionData ?? {};
      steps.push({
        id: nanoid(10),
        toolName: 'suggest_fix',
        input: connectionData as Record<string, unknown>,
        description: 'Suggest a fix for the invalid connection',
        order: 0,
      });
    }
  }

  return {
    id: nanoid(10),
    goal,
    steps,
    reasoning:
      steps.length > 0
        ? `Identified ${String(steps.length)} step(s) to achieve: ${goal}`
        : `No applicable tools found for goal: ${goal}`,
    createdAt: new Date().toISOString(),
    estimatedCredits: 0,
    estimatedBlocks: steps.filter((s) => s.toolName === 'create_block').length,
    estimatedConnections: steps.filter((s) => s.toolName === 'connect_ports').length,
  };
};

// ============================================================
//  AI-Powered Planner (Phase 2B)
// ============================================================

/**
 * Interpolates placeholders in a template string using `{key}` syntax.
 */
const interpolate = (template: string, vars: Record<string, string>): string =>
  template.replace(/\{(\w+)\}/g, (_match: string, key: string): string => vars[key] ?? '');

/**
 * Calls the AIProvider to generate a structured plan from NL input.
 * The response is validated against `PlannerResponseSchema` before conversion.
 */
export const createAIPlan = async (
  goal: string,
  context: AgentContext,
  availableTools: Tool[],
  aiProvider: AIProvider,
): Promise<AgentPlan> => {
  const toolList = JSON.stringify(
    availableTools.map((t) => ({ name: t.name, description: t.description })),
  );

  const systemMessage = interpolate(NL_PLANNER_PROMPT.systemMessage, {
    toolList,
    workspaceFiles: '[]',
    knowledgePatterns: '[]',
  });

  const userMessage = interpolate(NL_PLANNER_PROMPT.userTemplate, {
    userInput: goal,
  });

  const graph = await aiProvider.generatePipeline({
    prompt: `${systemMessage}\n\n${userMessage}`,
    context: context.graph,
  });

  // The AIProvider.generatePipeline returns a FlowGraph, but we need to
  // extract the plan structure from the response metadata.
  // For NL planning, we use the raw JSON response which is validated by Zod.
  // This cast handles the fact that generatePipeline may return plan data
  // when called with the planner prompt.
  const rawResponse: unknown = graph;
  const parsed = PlannerResponseSchema.parse(rawResponse);

  return {
    id: nanoid(10),
    goal: parsed.goal,
    steps: parsed.steps.map((step, index) => ({
      id: nanoid(10),
      toolName: step.toolName,
      input: step.input,
      description: step.description,
      order: index,
    })),
    reasoning: parsed.reasoning,
    createdAt: new Date().toISOString(),
    estimatedCredits: parsed.estimatedCredits,
    estimatedBlocks: parsed.estimatedBlocks,
    estimatedConnections: parsed.estimatedConnections,
  };
};

// ============================================================
//  Main Entry Point — Hybrid Planner
// ============================================================

/**
 * Creates an execution plan for a given goal.
 *
 * Routing:
 * 1. Try rule-based patterns first (instant, 0 credits)
 * 2. If no rule matches AND an AI provider is available, use AI planner
 * 3. Otherwise return the empty rule-based plan
 */
export const createPlan = async (
  goal: string,
  context: AgentContext,
  availableTools: Tool[],
  aiProvider?: AIProvider,
): Promise<AgentPlan> => {
  // 1. Try rule-based patterns (instant, free)
  const rulePlan = createRuleBasedPlan(goal, context, availableTools);
  if (rulePlan.steps.length > 0) return rulePlan;

  // 2. Fall back to AI planner if available
  if (aiProvider) {
    return createAIPlan(goal, context, availableTools, aiProvider);
  }

  // 3. No AI available — return empty plan
  return rulePlan;
};
