import { AIServiceError } from '@flowcode/types';

/** Available AI execution tiers, ordered by latency. */
export const AI_TIER = {
  RULES: 'rules',
  LOCAL: 'local',
  CLOUD: 'cloud',
} as const;

export type AiTier = (typeof AI_TIER)[keyof typeof AI_TIER];

/**
 * Selects the best AI execution tier for a given task type.
 *
 * - Rules engine: instant, deterministic lookups.
 * - Local model: <200 ms, on-device inference.
 * - Cloud API: <3 s, full LLM capability.
 *
 * @throws AIServiceError — always in Phase 0 (not yet implemented).
 */
export function selectTier(_taskType: string): AiTier {
  throw new AIServiceError('Not implemented — Phase 1B', {
    component: 'router',
    method: 'selectTier',
  });
}
