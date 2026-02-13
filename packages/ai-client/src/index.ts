// AI client — browser-safe exports (router, cache, NL prompt templates)
// Server-only exports (claude-provider, prompt-loader) are in ./server.ts

export {
  AI_TASK,
  AI_TIER,
  classifyBlockGenTask,
  classifyConnectionTask,
  createModelRouter,
  selectTier,
} from './router';
export type { AiTask, AiTier, ModelRouter } from './router';

export { createResponseCache } from './cache/response-cache';

// NL prompt templates + response schemas (browser-safe, no fs)
export {
  NL_OBSERVER_PROMPT,
  NL_PLANNER_PROMPT,
  NL_REFINEMENT_PROMPT,
  ObserverResponseSchema,
  PatchOperationSchema,
  PlannerResponseSchema,
  PlannerStepResponseSchema,
  RefinementResponseSchema,
} from './prompts';
export type {
  ObserverResponse,
  PatchOperation,
  PlannerResponse,
  PlannerStepResponse,
  RefinementResponse,
} from './prompts';
