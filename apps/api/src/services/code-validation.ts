// Service: Creates a CodeValidatorAIProvider from a Claude API key.
// Returns null if no key is configured (AI validation disabled).

import type { CodeValidatorAIProvider } from '@flowcode/code-gen';

import { createClaudeProvider } from '@flowcode/ai-client/server';

/**
 * Creates the AI provider adapter for code validation.
 *
 * @param claudeApiKey - The Claude API key. If falsy, returns null (validation skipped).
 * @returns A `CodeValidatorAIProvider` wrapping Claude, or null.
 */
export const createCodeValidationProvider = (
  claudeApiKey: string | undefined,
): CodeValidatorAIProvider | null => {
  if (!claudeApiKey) return null;

  const claude = createClaudeProvider({ apiKey: claudeApiKey });

  return {
    id: 'claude-code-validator',
    complete: (prompt: string) => claude.completeText(prompt, 4_096),
  };
};
