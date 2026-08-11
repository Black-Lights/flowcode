import { nanoid } from 'nanoid';
import { z } from 'zod';

import type { PatchOperation } from '@flowcode/ai-client';
import {
  NL_PLANNER_PROMPT,
  NL_REFINEMENT_PROMPT,
  PlannerResponseSchema,
  RefinementResponseSchema,
} from '@flowcode/ai-client';
import type { AgentContext, AIProvider, FlowGraph, Tool, WorkspaceFile } from '@flowcode/types';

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
 * Helper to extract schema descriptions from tool definitions.
 * This provides the AI with strict input requirements to prevent hallucinations.
 */
const getToolSignature = (tool: Tool): Record<string, unknown> => {
  const schema = tool.inputSchema;
  const params: Record<string, string> = {};

  if (schema instanceof z.ZodObject) {
    const shape = schema.shape as Record<string, z.ZodTypeAny>;
    for (const [key, value] of Object.entries(shape)) {
      params[key] = value.description ?? 'No description';
      if (value.isOptional()) {
        params[key] += ' (optional)';
      }
    }
  }

  return {
    name: tool.name,
    description: tool.description,
    parameters: params,
  };
};

// ============================================================
//  Workspace File Matching
// ============================================================

/** A match result from comparing NL text against workspace files. */
export interface FileMatch {
  readonly file: WorkspaceFile;
  readonly score: number;
  readonly matchedTerm: string;
}

/**
 * Matches natural-language references in a goal to workspace files.
 *
 * Scoring:
 *  - Exact filename match (case-insensitive) → score 1.0
 *  - Filename-without-extension match → score 0.8
 *  - Substring of originalName found in goal → score 0.5
 *
 * Returns matches sorted by score descending.
 * Empty array when no workspace files are provided or no matches found.
 */
export const matchWorkspaceFiles = (
  goal: string,
  files: readonly WorkspaceFile[] | undefined,
): readonly FileMatch[] => {
  if (!files || files.length === 0) return [];

  const goalLower = goal.toLowerCase();
  const matches: FileMatch[] = [];

  for (const file of files) {
    const nameLower = file.originalName.toLowerCase();
    const nameWithoutExt = nameLower.replace(/\.[^.]+$/, '');
    // Normalise underscores/hyphens to spaces for flexible matching
    const nameNormalised = nameWithoutExt.replace(/[_-]/g, ' ');
    const goalNormalised = goalLower.replace(/[_-]/g, ' ');

    if (goalLower.includes(nameLower)) {
      // Exact filename in goal — e.g. "load sales_data.csv"
      matches.push({ file, score: 1.0, matchedTerm: file.originalName });
    } else if (goalLower.includes(nameWithoutExt) || goalNormalised.includes(nameNormalised)) {
      // Filename without extension — e.g. "load sales_data" or "load sales data"
      matches.push({ file, score: 0.8, matchedTerm: nameWithoutExt });
    } else {
      // Check if significant tokens from the filename appear in the goal
      const tokens = nameNormalised.split(/\s+/).filter((t) => t.length > 2);
      const matchedTokens = tokens.filter((t) => goalNormalised.includes(t));
      if (matchedTokens.length > 0 && matchedTokens.length >= tokens.length / 2) {
        matches.push({
          file,
          score: 0.5,
          matchedTerm: matchedTokens.join(' '),
        });
      }
    }
  }

  return matches.sort((a, b) => b.score - a.score);
};

/**
 * Serialises workspace files into a simple list for prompt injection.
 */
const formatWorkspaceFiles = (files: readonly WorkspaceFile[] | undefined): string => {
  if (!files || files.length === 0) return '[]';
  return JSON.stringify(
    files.map((f) => ({ id: f.id, name: f.originalName, mimeType: f.mimeType })),
  );
};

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
  const toolList = JSON.stringify(availableTools.map(getToolSignature));

  const workspaceFiles = formatWorkspaceFiles(context.workspaceFiles);

  // Run file matching so the plan can reference matched files
  const fileMatches = matchWorkspaceFiles(goal, context.workspaceFiles);
  const fileMatchContext =
    fileMatches.length > 0
      ? `\n\nMatched workspace files for this request:\n${JSON.stringify(
          fileMatches.map((m) => ({
            id: m.file.id,
            name: m.file.originalName,
            score: m.score,
          })),
        )}`
      : '';

  const systemMessage = interpolate(NL_PLANNER_PROMPT.systemMessage, {
    toolList,
    workspaceFiles,
    knowledgePatterns: '[]',
  });

  const userMessage = interpolate(NL_PLANNER_PROMPT.userTemplate, {
    userInput: goal + fileMatchContext,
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
//  AI-Powered Refinement Planner (Phase 2B Week 21)
// ============================================================

/** A refinement plan that modifies an existing pipeline in-place. */
export interface RefinementPlan {
  readonly id: string;
  readonly originalGoal: string;
  readonly refinementGoal: string;
  readonly reasoning: string;
  readonly patches: readonly RefinementPatch[];
  readonly createdAt: string;
  readonly estimatedCredits: number;
}

/** A single patch operation in a refinement plan. */
export interface RefinementPatch {
  readonly id: string;
  readonly action: PatchOperation['action'];
  readonly toolName: string;
  readonly input: Record<string, unknown>;
  readonly description: string;
  readonly order: number;
}

/**
 * Serialises a FlowGraph's nodes and edges for prompt injection.
 */
const formatPipeline = (graph: FlowGraph): string =>
  JSON.stringify({
    nodes: graph.nodes.map((n) => ({
      id: n.id,
      moduleName: n.data.moduleName,
      label: n.data.label,
      ports: n.data.ports.map((p) => ({ id: p.id, label: p.label, direction: p.direction })),
    })),
    edges: graph.edges.map((e) => ({
      id: e.id,
      source: e.source,
      sourceHandle: e.sourceHandle,
      target: e.target,
      targetHandle: e.targetHandle,
    })),
  });

/**
 * Creates a refinement plan that modifies an existing pipeline
 * instead of rebuilding from scratch.
 *
 * Uses the NL_REFINEMENT_PROMPT template which receives:
 *  - The current pipeline graph (nodes + edges)
 *  - The original goal that produced the pipeline
 *  - The follow-up refinement request
 *  - Available tools
 *  - Known user patterns (knowledge base)
 *
 * The response is validated against `RefinementResponseSchema`.
 */
export const createRefinementPlan = async (
  refinementGoal: string,
  originalGoal: string,
  currentGraph: FlowGraph,
  availableTools: Tool[],
  aiProvider: AIProvider,
  knowledgePatterns: string = '[]',
): Promise<RefinementPlan> => {
  const toolList = JSON.stringify(availableTools.map(getToolSignature));

  const currentPipeline = formatPipeline(currentGraph);

  const systemMessage = interpolate(NL_REFINEMENT_PROMPT.systemMessage, {
    toolList,
    currentPipeline,
    originalGoal,
    knowledgePatterns,
  });

  const userMessage = interpolate(NL_REFINEMENT_PROMPT.userTemplate, {
    userInput: refinementGoal,
  });

  const rawResponse: unknown = await aiProvider.generatePipeline({
    prompt: `${systemMessage}\n\n${userMessage}`,
    context: currentGraph,
  });

  const parsed = RefinementResponseSchema.parse(rawResponse);

  return {
    id: nanoid(10),
    originalGoal: parsed.originalGoal,
    refinementGoal: parsed.refinementGoal,
    reasoning: parsed.reasoning,
    patches: parsed.patches.map((patch, index) => ({
      id: nanoid(10),
      action: patch.action,
      toolName: patch.toolName,
      input: patch.input,
      description: patch.description,
      order: index,
    })),
    createdAt: new Date().toISOString(),
    estimatedCredits: parsed.estimatedCredits,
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
