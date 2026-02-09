import type { Tool } from '@flowcode/types';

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
