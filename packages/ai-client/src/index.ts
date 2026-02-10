// AI client — provider implementations + model router

export {
  BlockGenClaudeResponseSchema,
  ValidationClaudeResponseSchema,
  createClaudeProvider,
} from './providers/claude-provider';
export type { ClaudeProvider, TokenUsage } from './providers/claude-provider';

export { listPrompts, loadPrompt } from './prompts/prompt-loader';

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
