import type { AgentContext, Tool, ToolResult } from '@flowcode/types';

const registry = new Map<string, Tool>();

/**
 * Registers a tool in the global registry.
 * @param tool - The tool to register.
 * @throws Error if a tool with the same name is already registered.
 */
export function registerTool(tool: Tool): void {
  if (registry.has(tool.name)) {
    throw new Error(`Tool "${tool.name}" is already registered`);
  }
  registry.set(tool.name, tool);
}

/**
 * Retrieves a tool by name from the registry.
 * @param name - The name of the tool to retrieve.
 * @returns The tool if found, otherwise undefined.
 */
export function getTool(name: string): Tool | undefined {
  return registry.get(name);
}

/**
 * Returns all registered tools.
 * @returns An array of all registered tools.
 */
export function getAllTools(): Tool[] {
  return Array.from(registry.values());
}

/**
 * Removes a tool from the registry by name.
 * @param name - The name of the tool to remove.
 * @returns True if the tool was removed, false if it was not found.
 */
export function removeTool(name: string): boolean {
  return registry.delete(name);
}

/**
 * Clears all tools from the registry.
 */
export function clearRegistry(): void {
  registry.clear();
}

/**
 * Safely executes a tool with Zod-based input/output validation and timing.
 *
 * - Validates input against `tool.inputSchema` before execution.
 * - Validates output against `tool.outputSchema` after execution.
 * - Catches all errors and returns them in the `ToolResult` (never throws).
 * - Tracks execution duration in `durationMs`.
 */
export const executeToolSafe = async (
  tool: Tool,
  input: unknown,
  context: AgentContext,
): Promise<ToolResult> => {
  const startTime = performance.now();

  // Validate input
  const inputParsed = tool.inputSchema.safeParse(input);
  if (!inputParsed.success) {
    return {
      toolName: tool.name,
      success: false,
      output: null,
      error: `Invalid input: ${inputParsed.error.message}`,
      durationMs: performance.now() - startTime,
    };
  }

  try {
    const output = await tool.execute(inputParsed.data, context);

    // Validate output
    const outputParsed = tool.outputSchema.safeParse(output);
    if (!outputParsed.success) {
      return {
        toolName: tool.name,
        success: false,
        output,
        error: `Output schema mismatch: ${outputParsed.error.message}`,
        durationMs: performance.now() - startTime,
      };
    }

    return {
      toolName: tool.name,
      success: true,
      output: outputParsed.data,
      error: undefined,
      durationMs: performance.now() - startTime,
    };
  } catch (err) {
    return {
      toolName: tool.name,
      success: false,
      output: null,
      error: err instanceof Error ? err.message : String(err),
      durationMs: performance.now() - startTime,
    };
  }
};
