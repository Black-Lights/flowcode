import { nanoid } from 'nanoid';

import type { AgentContext, Tool } from '@flowcode/types';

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
}

// ============================================================
//  Rule-Based Planner (Phase 1B)
// ============================================================

/**
 * Creates an execution plan for a given goal.
 *
 * For Phase 1B, planning is deterministic (rule-based):
 * - "generate block for X" → [create_block(X)]
 * - "validate connection X→Y" → [validate_connection(X, Y)]
 * - "fix connection X→Y" → [suggest_fix(X, Y)]
 *
 * Phase 2A upgrades this to use the AI for NL→plan conversion.
 */
export const createPlan = (
  goal: string,
  context: AgentContext,
  availableTools: Tool[],
): Promise<AgentPlan> => {
  const toolNames = new Set(availableTools.map((t) => t.name));
  const steps: PlanStep[] = [];

  const goalLower = goal.toLowerCase();

  if (goalLower.includes('generate block') || goalLower.includes('create block')) {
    // Extract module name from goal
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

  return Promise.resolve({
    id: nanoid(10),
    goal,
    steps,
    reasoning:
      steps.length > 0
        ? `Identified ${String(steps.length)} step(s) to achieve: ${goal}`
        : `No applicable tools found for goal: ${goal}`,
    createdAt: new Date().toISOString(),
  });
};
