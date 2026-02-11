import type { AIProvider } from '@flowcode/types';

// ────────────────────────────────────────────────────────────
//  Tier & Task Constants (as const — no enums per coding rules)
// ────────────────────────────────────────────────────────────

/**
 * AI task tiers — matches Dev Pipeline §2.4
 * - RULES: Instant, $0, ~40% of tasks. Deterministic logic.
 * - LOCAL: <200ms, $0, ~30% of tasks. Local model (Phase 3A).
 * - CLOUD: <3s, costs tokens, ~30% of tasks. Claude API.
 */
export const AI_TIER = {
  RULES: 'rules',
  LOCAL: 'local',
  CLOUD: 'cloud',
} as const;

export type AiTier = (typeof AI_TIER)[keyof typeof AI_TIER];

/** Task types the router can handle */
export const AI_TASK = {
  VALIDATE_CONNECTION_SIMPLE: 'validate-connection-simple',
  VALIDATE_CONNECTION_COMPLEX: 'validate-connection-complex',
  GENERATE_BLOCK_KNOWN: 'generate-block-known',
  GENERATE_BLOCK_UNKNOWN: 'generate-block-unknown',
  SUGGEST_FIX: 'suggest-fix',
  GENERATE_CODE: 'generate-code',
  ANALYZE_PIPELINE: 'analyze-pipeline',
  NL_TO_PIPELINE: 'nl-to-pipeline',
} as const;

export type AiTask = (typeof AI_TASK)[keyof typeof AI_TASK];

// ────────────────────────────────────────────────────────────
//  Routing Table
// ────────────────────────────────────────────────────────────

const ROUTING_TABLE: Record<AiTask, AiTier> = {
  [AI_TASK.VALIDATE_CONNECTION_SIMPLE]: AI_TIER.RULES,
  [AI_TASK.VALIDATE_CONNECTION_COMPLEX]: AI_TIER.CLOUD,
  [AI_TASK.GENERATE_BLOCK_KNOWN]: AI_TIER.RULES,
  [AI_TASK.GENERATE_BLOCK_UNKNOWN]: AI_TIER.CLOUD,
  [AI_TASK.SUGGEST_FIX]: AI_TIER.CLOUD,
  [AI_TASK.GENERATE_CODE]: AI_TIER.CLOUD,
  [AI_TASK.ANALYZE_PIPELINE]: AI_TIER.CLOUD,
  [AI_TASK.NL_TO_PIPELINE]: AI_TIER.CLOUD,
} as const;

// ────────────────────────────────────────────────────────────
//  Tier Selection
// ────────────────────────────────────────────────────────────

/**
 * Returns the tier that should handle the given task.
 * Throws `AIServiceError` if the task is unknown.
 */
export const selectTier = (task: AiTask): AiTier => {
  return ROUTING_TABLE[task];
};

// ────────────────────────────────────────────────────────────
//  Task Classifiers
// ────────────────────────────────────────────────────────────

/**
 * Known safe type conversions the rules engine can handle without AI.
 * Anything not in this set (and not an identity match) routes to CLOUD.
 */
const RULES_CONVERSIONS = new Set(['number→string', 'array→series', 'series→dataframe']);

/**
 * Classifies a connection validation as simple (rules) or complex (cloud).
 *
 * - Same type or `any` on either side → RULES
 * - Known safe conversion → RULES
 * - Everything else → CLOUD (needs semantic analysis)
 */
export const classifyConnectionTask = (sourceType: string, targetType: string): AiTask => {
  if (sourceType === targetType || sourceType === 'any' || targetType === 'any') {
    return AI_TASK.VALIDATE_CONNECTION_SIMPLE;
  }

  if (RULES_CONVERSIONS.has(`${sourceType}→${targetType}`)) {
    return AI_TASK.VALIDATE_CONNECTION_SIMPLE;
  }

  return AI_TASK.VALIDATE_CONNECTION_COMPLEX;
};

/**
 * Classifies block generation as known (cached/rules) or unknown (cloud AI).
 */
export const classifyBlockGenTask = (moduleName: string, knownModules: Set<string>): AiTask => {
  return knownModules.has(moduleName)
    ? AI_TASK.GENERATE_BLOCK_KNOWN
    : AI_TASK.GENERATE_BLOCK_UNKNOWN;
};

// ────────────────────────────────────────────────────────────
//  Router Interface & Factory
// ────────────────────────────────────────────────────────────

export interface ModelRouter {
  readonly cloudProvider: AIProvider | null;
  readonly localProvider: AIProvider | null;
  selectTier: (task: AiTask) => AiTier;
  getProvider: (tier: AiTier) => AIProvider | null;
}

/**
 * Creates the model router instance.
 * Phase 1B: only cloud provider (Claude). Local provider added in Phase 3A.
 */
export const createModelRouter = (params: {
  cloudProvider: AIProvider;
  localProvider?: AIProvider;
}): ModelRouter => {
  return {
    cloudProvider: params.cloudProvider,
    localProvider: params.localProvider ?? null,
    selectTier,
    getProvider: (tier: AiTier): AIProvider | null => {
      if (tier === AI_TIER.CLOUD) return params.cloudProvider;
      if (tier === AI_TIER.LOCAL) return params.localProvider ?? null;
      return null; // RULES tier doesn't need a provider
    },
  };
};
