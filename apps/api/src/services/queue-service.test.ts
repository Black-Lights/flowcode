// apps/api/src/services/queue-service.test.ts

import { describe, expect, it, vi } from 'vitest';

import {
  type AiJobData,
  type AiJobResult,
  JOB_PRIORITY,
  createQueueService,
  createQueueWorker,
  getTierPriority,
} from './queue-service';

// ============================================================
//  Mock BullMQ — avoid real Redis connection
// ============================================================

const mockAdd = vi.fn();
const mockClose = vi.fn();

vi.mock('bullmq', () => {
  const QueueMock = vi.fn().mockImplementation(() => ({
    add: mockAdd,
    close: mockClose,
  }));

  const WorkerMock = vi.fn().mockImplementation(() => ({
    close: vi.fn(),
  }));

  return { Queue: QueueMock, Worker: WorkerMock };
});

// ============================================================
//  Helpers
// ============================================================

const MOCK_CONNECTION = { host: 'localhost', port: 6379 };

const makeJob = (overrides: Partial<AiJobData> = {}): AiJobData => ({
  userId: 'user_test01',
  tier: 'free',
  operation: 'generate-block',
  params: { prompt: 'test' },
  ...overrides,
});

// ============================================================
//  Tests
// ============================================================

describe('queue-service', () => {
  describe('getTierPriority', () => {
    it('should return correct priority for team tier', () => {
      expect(getTierPriority('team')).toBe(JOB_PRIORITY.TEAM);
      expect(getTierPriority('team')).toBe(1);
    });

    it('should return correct priority for pro tier', () => {
      expect(getTierPriority('pro')).toBe(JOB_PRIORITY.PRO);
      expect(getTierPriority('pro')).toBe(2);
    });

    it('should return free priority as default', () => {
      expect(getTierPriority('free')).toBe(JOB_PRIORITY.FREE);
      expect(getTierPriority('free')).toBe(3);
      expect(getTierPriority('unknown')).toBe(3);
    });
  });

  describe('JOB_PRIORITY', () => {
    it('should have team < pro < free (lower = higher priority)', () => {
      expect(JOB_PRIORITY.TEAM).toBeLessThan(JOB_PRIORITY.PRO);
      expect(JOB_PRIORITY.PRO).toBeLessThan(JOB_PRIORITY.FREE);
    });
  });

  describe('createQueueService', () => {
    it('should enqueue a job with tier-based priority', async () => {
      mockAdd.mockResolvedValue({ id: 'job_abc123' });

      const service = createQueueService({ connection: MOCK_CONNECTION });
      const job = makeJob({ tier: 'pro' });
      const jobId = await service.enqueue(job);

      expect(jobId).toBe('job_abc123');
      expect(mockAdd).toHaveBeenCalledWith('generate-block', job, {
        priority: JOB_PRIORITY.PRO,
      });
    });

    it('should return empty string when job id is undefined', async () => {
      mockAdd.mockResolvedValue({ id: undefined });

      const service = createQueueService({ connection: MOCK_CONNECTION });
      const jobId = await service.enqueue(makeJob());

      expect(jobId).toBe('');
    });

    it('should preserve job data including BYOK key', async () => {
      mockAdd.mockResolvedValue({ id: 'job_byok01' });

      const service = createQueueService({ connection: MOCK_CONNECTION });
      const job = makeJob({ byokApiKey: 'sk-secret', tier: 'team' });
      await service.enqueue(job);

      expect(mockAdd).toHaveBeenCalledWith('generate-block', job, {
        priority: JOB_PRIORITY.TEAM,
      });
    });

    it('should close queue gracefully', async () => {
      mockClose.mockResolvedValue(undefined);

      const service = createQueueService({ connection: MOCK_CONNECTION });
      await service.close();

      expect(mockClose).toHaveBeenCalled();
    });

    it('should expose getQueue method', () => {
      const service = createQueueService({ connection: MOCK_CONNECTION });
      const queue = service.getQueue();

      expect(queue).toBeDefined();
      expect(typeof queue.add).toBe('function');
    });
  });

  describe('createQueueWorker', () => {
    it('should create a worker with processor function', () => {
      const processor = vi.fn().mockResolvedValue({
        success: true,
        data: { result: 'ok' },
      } satisfies AiJobResult);

      const worker = createQueueWorker({ connection: MOCK_CONNECTION }, processor);

      expect(worker).toBeDefined();
    });
  });
});
