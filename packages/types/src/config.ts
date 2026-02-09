import { z } from 'zod';

export const EnvSchema = z.object({
  FLOWCODE_API_URL: z.string().url().default('http://localhost:3001'),
  FLOWCODE_API_PORT: z.coerce.number().default(3001),
  FLOWCODE_ENABLE_AI_BLOCKS: z.coerce.boolean().default(false),
  FLOWCODE_ENABLE_EXECUTION: z.coerce.boolean().default(false),
  FLOWCODE_ENABLE_LOCAL_AI: z.coerce.boolean().default(false),
});

export type EnvConfig = z.infer<typeof EnvSchema>;
