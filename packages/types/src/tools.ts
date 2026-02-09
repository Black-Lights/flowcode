import type { z } from 'zod';

import type { AnyArtifact } from './artifacts';
import type { FlowGraph } from './graph';

// ============================================================
//  Agent Context
// ============================================================

/** Context passed to every tool execution call. */
export interface AgentContext {
  graph: FlowGraph;
  artifacts: AnyArtifact[];
  userId: string;
  sessionId: string;
}

// ============================================================
//  Tool Interface
// ============================================================

/** A typed tool that the ReAct agent can invoke. */
export interface Tool {
  name: string;
  description: string;
  inputSchema: z.ZodSchema;
  outputSchema: z.ZodSchema;
  execute(input: unknown, context: AgentContext): Promise<unknown>;
}

/** Result returned after a tool execution. */
export interface ToolResult {
  toolName: string;
  success: boolean;
  output: unknown;
  error?: string;
  durationMs: number;
}
