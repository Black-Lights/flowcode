import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { AIServiceError } from '@flowcode/types';

const PROMPT_DIR = new URL('.', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');

/**
 * Loads a prompt template file and interpolates `{{variable}}` placeholders.
 *
 * @param templateName – filename without extension (e.g. `'block-generation'`)
 * @param variables – key → value pairs for interpolation
 * @returns The fully interpolated prompt string
 * @throws AIServiceError – PROMPT_NOT_FOUND | PROMPT_VARIABLE_MISSING
 */
export const loadPrompt = (
  templateName: string,
  variables: Record<string, string> = {},
): string => {
  const filePath = join(PROMPT_DIR, `${templateName}.txt`);

  let template: string;
  try {
    template = readFileSync(filePath, 'utf-8');
  } catch {
    throw new AIServiceError(`Prompt template not found: ${templateName}`, {
      templateName,
      filePath,
    });
  }

  const result = template.replace(/\{\{(\w+)\}\}/g, (_match: string, key: string): string => {
    if (!(key in variables)) {
      throw new AIServiceError(
        `Missing prompt variable: {{${key}}} in template "${templateName}"`,
        { templateName, missingVariable: key },
      );
    }
    return variables[key] as string;
  });

  return result;
};

/**
 * Returns the names of every `.txt` prompt template in the prompts directory.
 */
export const listPrompts = (): string[] => {
  try {
    return readdirSync(PROMPT_DIR)
      .filter((f) => f.endsWith('.txt'))
      .map((f) => f.replace('.txt', ''));
  } catch {
    return [];
  }
};
