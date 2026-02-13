// ============================================================
//  AI Tier Router (Phase 2B)
//  Routes tasks to the optimal AI tier: rules → local → cloud
// ============================================================

/** Available AI execution tiers, ordered by latency. */
export const AI_TIER = {
  RULES: 'rules',
  LOCAL: 'local',
  CLOUD: 'cloud',
} as const;

export type AiTier = (typeof AI_TIER)[keyof typeof AI_TIER];

/** Task types the router can handle. */
export const AI_TASK_TYPE = {
  VALIDATE_CONNECTION: 'validate-connection',
  GENERATE_BLOCK: 'generate-block',
  SUGGEST_FIX: 'suggest-fix',
  GENERATE_CODE: 'generate-code',
  NL_TO_PIPELINE: 'nl-to-pipeline',
  SEMANTIC_OBSERVATION: 'semantic-observation',
  PIPELINE_REFINEMENT: 'pipeline-refinement',
  SEARCH_MODULES: 'search-modules',
  PREDICT_DATA_SHAPE: 'predict-data-shape',
} as const;

export type AiTaskType = (typeof AI_TASK_TYPE)[keyof typeof AI_TASK_TYPE];

/** Context available to the router for decision-making. */
export interface RouterContext {
  readonly localModelAvailable: boolean;
  readonly userPreference?: 'prefer-local' | 'prefer-cloud' | 'auto';
}

// ────────────────────────────────────────────────────────────
//  Task Classification
// ────────────────────────────────────────────────────────────

/** Tasks that can be handled entirely by the rules engine. */
const RULE_BASED_TASKS = new Set<AiTaskType>([
  AI_TASK_TYPE.VALIDATE_CONNECTION,
  AI_TASK_TYPE.SEARCH_MODULES,
  AI_TASK_TYPE.PREDICT_DATA_SHAPE,
]);

/** Tasks of medium complexity that a local model can handle. */
const MEDIUM_COMPLEXITY_TASKS = new Set<AiTaskType>([
  AI_TASK_TYPE.GENERATE_BLOCK,
  AI_TASK_TYPE.SUGGEST_FIX,
  AI_TASK_TYPE.SEMANTIC_OBSERVATION,
]);

/** Tasks requiring full cloud AI capability. */
const CLOUD_ONLY_TASKS = new Set<AiTaskType>([
  AI_TASK_TYPE.NL_TO_PIPELINE,
  AI_TASK_TYPE.GENERATE_CODE,
  AI_TASK_TYPE.PIPELINE_REFINEMENT,
]);

/**
 * Returns whether a task can be fully resolved by the rules engine.
 */
export const isRuleBasedTask = (task: AiTaskType): boolean => RULE_BASED_TASKS.has(task);

/**
 * Returns whether a task is medium complexity (suitable for local model).
 */
export const isMediumComplexity = (task: AiTaskType): boolean => MEDIUM_COMPLEXITY_TASKS.has(task);

/**
 * Returns whether a task requires cloud AI.
 */
export const isCloudOnly = (task: AiTaskType): boolean => CLOUD_ONLY_TASKS.has(task);

// ────────────────────────────────────────────────────────────
//  Tier Selection
// ────────────────────────────────────────────────────────────

const DEFAULT_CONTEXT: RouterContext = {
  localModelAvailable: false,
  userPreference: 'auto',
};

/**
 * Selects the best AI execution tier for a given task type.
 *
 * Routing priority:
 * 1. User preference override: `prefer-local` forces local for capable tasks.
 * 2. Rules engine: instant, deterministic, free — handles ~40% of tasks.
 * 3. Local model: <200ms, free — handles ~30% (if available).
 * 4. Cloud API: <3s, costs credits — handles ~30% (complex tasks).
 *
 * Fallback chain: cloud → local (if available) → rules
 */
export const selectTier = (task: AiTaskType, context: RouterContext = DEFAULT_CONTEXT): AiTier => {
  // User wants to prefer local model
  if (context.userPreference === 'prefer-local' && context.localModelAvailable) {
    // Only override if the task isn't cloud-only
    if (!isCloudOnly(task)) return AI_TIER.LOCAL;
  }

  // Tier 1: Rules engine — known patterns, validation, search
  if (isRuleBasedTask(task)) return AI_TIER.RULES;

  // Tier 2: Local model — medium complexity, if available
  if (context.localModelAvailable && isMediumComplexity(task)) return AI_TIER.LOCAL;

  // Tier 3: Cloud API — complex tasks, NL understanding, code generation
  return AI_TIER.CLOUD;
};
