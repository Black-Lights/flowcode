// apps/api/src/routes/agent.test.ts

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { z } from 'zod';

import {
  activeSessions,
  approvePlan,
  cancelSession,
  getSession,
  startSession,
} from '../services/agent-service';

// ============================================================
//  Request Schemas (mirrored from route for validation testing)
// ============================================================

const StartAgentSchema = z.object({
  goal: z.string().min(1).max(2000),
  autonomyLevel: z
    .enum(['full-auto', 'review-plan', 'step-by-step', 'manual-with-suggestions'])
    .default('review-plan'),
  graphSnapshot: z.unknown().optional(),
});

const AgentActionSchema = z.object({
  sessionId: z.string().min(1),
});

// ============================================================
//  Simulated handler logic (mirrors route handlers)
// ============================================================

interface HandlerResult {
  readonly statusCode: number;
  readonly body: {
    success: boolean;
    data?: Record<string, unknown>;
    error?: { code: string; message: string };
  };
}

const handleStartSession = (body: unknown, userId = 'user_123'): HandlerResult => {
  const parsed = StartAgentSchema.safeParse(body);
  if (!parsed.success) {
    return {
      statusCode: 400,
      body: { success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.message } },
    };
  }

  const result = startSession({
    userId,
    goal: parsed.data.goal,
    autonomyLevel: parsed.data.autonomyLevel,
    graphSnapshot: parsed.data.graphSnapshot,
  });

  return {
    statusCode: 200,
    body: { success: true, data: result as unknown as Record<string, unknown> },
  };
};

const handleApprove = (body: unknown): HandlerResult => {
  const parsed = AgentActionSchema.safeParse(body);
  if (!parsed.success) {
    return {
      statusCode: 400,
      body: { success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.message } },
    };
  }

  const approved = approvePlan(parsed.data.sessionId);
  if (!approved) {
    return {
      statusCode: 404,
      body: {
        success: false,
        error: {
          code: 'SESSION_NOT_FOUND',
          message: 'Session not found or not in pending-approval state',
        },
      },
    };
  }

  return { statusCode: 200, body: { success: true, data: { approved: true } } };
};

const handleCancel = (body: unknown): HandlerResult => {
  const parsed = AgentActionSchema.safeParse(body);
  if (!parsed.success) {
    return {
      statusCode: 400,
      body: { success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.message } },
    };
  }

  const cancelled = cancelSession(parsed.data.sessionId);
  if (!cancelled) {
    return {
      statusCode: 404,
      body: {
        success: false,
        error: { code: 'SESSION_NOT_FOUND', message: 'No active session with that ID' },
      },
    };
  }

  return { statusCode: 200, body: { success: true, data: { cancelled: true } } };
};

// ============================================================
//  Tests
// ============================================================

describe('agent routes', () => {
  beforeEach(() => {
    activeSessions.clear();
  });

  // ─── POST /api/v1/agent/run ────────────────────────────

  describe('POST /api/v1/agent/run', () => {
    it('creates a new session with valid input', () => {
      const result = handleStartSession({
        goal: 'Build a sentiment analysis pipeline',
      });

      expect(result.statusCode).toBe(200);
      expect(result.body.success).toBe(true);
      expect(result.body.data?.['sessionId']).toBeTruthy();
      expect(result.body.data?.['status']).toBe('planning');
    });

    it('uses default autonomyLevel when not provided', () => {
      const result = handleStartSession({ goal: 'Build something' });

      expect(result.statusCode).toBe(200);
      const sessionId = result.body.data?.['sessionId'] as string;
      const session = getSession(sessionId);
      expect(session?.autonomyLevel).toBe('review-plan');
    });

    it('rejects empty goal', () => {
      const result = handleStartSession({ goal: '' });

      expect(result.statusCode).toBe(400);
      expect(result.body.success).toBe(false);
      expect(result.body.error?.code).toBe('VALIDATION_ERROR');
    });

    it('rejects missing body', () => {
      const result = handleStartSession(undefined);

      expect(result.statusCode).toBe(400);
      expect(result.body.success).toBe(false);
    });

    it('rejects invalid autonomy level', () => {
      const result = handleStartSession({
        goal: 'Build',
        autonomyLevel: 'invalid-level',
      });

      expect(result.statusCode).toBe(400);
      expect(result.body.success).toBe(false);
    });
  });

  // ─── POST /api/v1/agent/approve ────────────────────────

  describe('POST /api/v1/agent/approve', () => {
    it('returns 404 for non-existent session', () => {
      const result = handleApprove({ sessionId: 'nonexistent' });

      expect(result.statusCode).toBe(404);
      expect(result.body.error?.code).toBe('SESSION_NOT_FOUND');
    });

    it('returns 404 when session is not in pending-approval state', () => {
      // Create a session (starts in 'planning')
      const startResult = handleStartSession({ goal: 'Build' });
      const sessionId = startResult.body.data?.['sessionId'] as string;

      const result = handleApprove({ sessionId });
      expect(result.statusCode).toBe(404);
    });

    it('rejects missing sessionId', () => {
      const result = handleApprove({});

      expect(result.statusCode).toBe(400);
    });
  });

  // ─── POST /api/v1/agent/cancel ─────────────────────────

  describe('POST /api/v1/agent/cancel', () => {
    it('cancels an active session', () => {
      vi.useFakeTimers();

      const startResult = handleStartSession({ goal: 'Build' });
      const sessionId = startResult.body.data?.['sessionId'] as string;

      const result = handleCancel({ sessionId });
      expect(result.statusCode).toBe(200);
      expect(result.body.data?.['cancelled']).toBe(true);

      // Session status should be cancelled
      const session = getSession(sessionId);
      expect(session?.status).toBe('cancelled');

      vi.useRealTimers();
    });

    it('returns 404 for non-existent session', () => {
      const result = handleCancel({ sessionId: 'nonexistent' });

      expect(result.statusCode).toBe(404);
    });

    it('rejects missing sessionId', () => {
      const result = handleCancel({});

      expect(result.statusCode).toBe(400);
    });
  });

  // ─── Agent Service ─────────────────────────────────────

  describe('agent-service', () => {
    it('startSession generates a session with nanoid', () => {
      const result = startSession({
        userId: 'u1',
        goal: 'Build ML pipeline',
        autonomyLevel: 'review-plan',
        graphSnapshot: null,
      });

      expect(result.sessionId).toHaveLength(10);
      expect(result.status).toBe('planning');
      expect(getSession(result.sessionId)).toBeDefined();
    });

    it('getSession returns undefined for unknown ID', () => {
      expect(getSession('nonexistent')).toBeUndefined();
    });

    it('cancelSession emits agent:complete event', () => {
      vi.useFakeTimers();

      const result = startSession({
        userId: 'u1',
        goal: 'Build',
        autonomyLevel: 'full-auto',
        graphSnapshot: null,
      });

      const onComplete = vi.fn();
      const session = getSession(result.sessionId);
      session?.emitter.on('agent:complete', onComplete);

      cancelSession(result.sessionId);

      expect(onComplete).toHaveBeenCalledWith(
        expect.objectContaining({ success: false, error: 'Cancelled by user' }),
      );

      vi.useRealTimers();
    });
  });
});
