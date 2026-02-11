import type { AgentContext, Tool, ToolResult } from '@flowcode/types';

import type { PlanStep } from './planner';
import { executeToolSafe } from './tools/tool-registry';

// ============================================================
//  Step Executor
// ============================================================

/**
 * Executes a single plan step by finding and invoking the correct tool.
 *
 * Returns a `ToolResult` — never throws. If the tool is not found,
 * the result will have `success: false` with an error message.
 */
export const executeStep = async (
  step: PlanStep,
  tools: Tool[],
  context: AgentContext,
): Promise<ToolResult> => {
  const tool = tools.find((t) => t.name === step.toolName);

  if (!tool) {
    return {
      toolName: step.toolName,
      success: false,
      output: null,
      error: `Tool not found: ${step.toolName}`,
      durationMs: 0,
    };
  }

  return executeToolSafe(tool, step.input, context);
};
