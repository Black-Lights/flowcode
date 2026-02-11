// AI client — server-only exports (Node.js required)
// These modules depend on node:fs, @anthropic-ai/sdk, etc.
// Do NOT import from the browser — use '@flowcode/ai-client' barrel instead.

export {
  BlockGenClaudeResponseSchema,
  ValidationClaudeResponseSchema,
  createClaudeProvider,
} from './providers/claude-provider';
export type { ClaudeProvider, TokenUsage } from './providers/claude-provider';

export { listPrompts, loadPrompt } from './prompts/prompt-loader';
