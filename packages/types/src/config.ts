import { z } from 'zod';

export const EnvSchema = z.object({
  // Core
  FLOWCODE_API_URL: z.string().url().default('http://localhost:3001'),
  FLOWCODE_API_PORT: z.coerce.number().default(3001),
  FLOWCODE_ENABLE_AI_BLOCKS: z.coerce.boolean().default(false),
  FLOWCODE_ENABLE_EXECUTION: z.coerce.boolean().default(false),
  FLOWCODE_ENABLE_LOCAL_AI: z.coerce.boolean().default(false),

  // Auth (Phase 2A)
  FLOWCODE_BETTER_AUTH_SECRET: z.string().min(32).optional(),
  FLOWCODE_BETTER_AUTH_URL: z.string().url().default('http://localhost:3001'),
  FLOWCODE_GITHUB_CLIENT_ID: z.string().optional(),
  FLOWCODE_GITHUB_CLIENT_SECRET: z.string().optional(),
  FLOWCODE_GOOGLE_CLIENT_ID: z.string().optional(),
  FLOWCODE_GOOGLE_CLIENT_SECRET: z.string().optional(),
  FLOWCODE_TRUSTED_ORIGINS: z.string().optional(), // comma-separated

  // Redis (Phase 2A)
  FLOWCODE_REDIS_URL: z.string().url().default('redis://localhost:6379'),

  // Encryption — BYOK (Phase 2A)
  FLOWCODE_ENCRYPTION_KEY: z.string().min(64).optional(), // 32 bytes hex

  // S3/MinIO (Phase 2A)
  FLOWCODE_S3_ENDPOINT: z.string().url().optional(),
  FLOWCODE_S3_BUCKET: z.string().default('flowcode-workspace'),
  FLOWCODE_S3_ACCESS_KEY: z.string().optional(),
  FLOWCODE_S3_SECRET_KEY: z.string().optional(),
  FLOWCODE_S3_REGION: z.string().default('us-east-1'),
});

export type EnvConfig = z.infer<typeof EnvSchema>;
