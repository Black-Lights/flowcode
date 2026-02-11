// AI client — browser-safe exports (router, cache)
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
