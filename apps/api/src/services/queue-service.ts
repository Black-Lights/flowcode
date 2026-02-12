// apps/api/src/services/queue-service.ts
// BullMQ AI request queue + worker — framework-agnostic

import { Queue, Worker } from 'bullmq';
import type { ConnectionOptions } from 'bullmq';

// ============================================================
//  Queue Configuration
// ============================================================

const QUEUE_NAME = process.env.FLOWCODE_BULLMQ_QUEUE_NAME ?? 'flowcode-ai';

// ============================================================
//  Job Priorities (lower number = higher priority)
// ============================================================

export const JOB_PRIORITY = {
  TEAM: 1,
  PRO: 2,
  FREE: 3,
} as const;

export const getTierPriority = (tier: string): number => {
  if (tier === 'team') return JOB_PRIORITY.TEAM;
  if (tier === 'pro') return JOB_PRIORITY.PRO;
  return JOB_PRIORITY.FREE;
};

// ============================================================
//  Job Interfaces
// ============================================================

export interface AiJobData {
  readonly userId: string;
  readonly tier: string;
  readonly operation: string; // 'generate-block' | 'validate-connection' | etc.
  readonly params: Record<string, unknown>;
  readonly byokApiKey?: string; // Decrypted BYOK key (never persisted to queue storage)
}

export interface AiJobResult {
  readonly success: boolean;
  readonly data?: unknown;
  readonly error?: string;
}

// ============================================================
//  Dependency Interface
// ============================================================

export interface QueueServiceDeps {
  readonly connection: ConnectionOptions;
}

// ============================================================
//  Queue Factory
// ============================================================

export const createQueueService = (deps: QueueServiceDeps) => {
  const queue = new Queue<AiJobData, AiJobResult>(QUEUE_NAME, {
    connection: deps.connection,
    defaultJobOptions: {
      removeOnComplete: { age: 3600, count: 1000 }, // Keep completed jobs for 1 hour
      removeOnFail: { age: 86400, count: 5000 }, // Keep failed jobs for 1 day
      attempts: 2,
      backoff: { type: 'exponential', delay: 1000 },
    },
  });

  return {
    /**
     * Enqueue an AI request with tier-based priority.
     */
    async enqueue(job: AiJobData): Promise<string> {
      const added = await queue.add(job.operation, job, {
        priority: getTierPriority(job.tier),
      });
      return added.id ?? '';
    },

    /** Get the underlying queue for monitoring. */
    getQueue: () => queue,

    /** Graceful shutdown. */
    async close(): Promise<void> {
      await queue.close();
    },
  };
};

// ============================================================
//  Worker Factory
// ============================================================

export const createQueueWorker = (
  deps: QueueServiceDeps,
  processor: (job: AiJobData) => Promise<AiJobResult>,
) => {
  return new Worker<AiJobData, AiJobResult>(QUEUE_NAME, async (job) => processor(job.data), {
    connection: deps.connection,
    concurrency: 5, // Process up to 5 AI requests concurrently
    limiter: {
      max: 10, // Max 10 jobs per 10 seconds (AI rate limit protection)
      duration: 10_000,
    },
  });
};

// ============================================================
//  Type Export
// ============================================================

export type QueueService = ReturnType<typeof createQueueService>;
