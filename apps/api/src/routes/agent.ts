// /api/v1/agent routes — NL pipeline builder sessions + WebSocket streaming

import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';
import { z } from 'zod';

import type { AgentSession } from '../services/agent-service';
import {
  approvePlan,
  cancelSession,
  drainBuffer,
  getSession,
  startSession,
} from '../services/agent-service';

// ============================================================
//  Request Schemas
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
//  WebSocket client message schemas
// ============================================================

const WsClientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('agent:approve'), sessionId: z.string() }),
  z.object({ type: z.literal('agent:modify'), sessionId: z.string(), modifiedPlan: z.unknown() }),
  z.object({ type: z.literal('agent:cancel'), sessionId: z.string() }),
]);

// ============================================================
//  Route registration
// ============================================================

export const registerAgentRoutes = (app: FastifyInstance): void => {
  // ── POST /api/v1/agent/run — Start an agent session ─────
  app.post('/api/v1/agent/run', {
    handler: async (request, reply) => {
      const user = (request as unknown as { user?: { id: string } }).user;
      const userId = user?.id ?? 'anonymous';

      const parsed = StartAgentSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: parsed.error.message },
        });
      }

      const result = startSession({
        userId,
        goal: parsed.data.goal,
        autonomyLevel: parsed.data.autonomyLevel,
        graphSnapshot: parsed.data.graphSnapshot,
      });

      return reply.send({
        success: true,
        data: result,
      });
    },
  });

  // ── POST /api/v1/agent/approve — Approve a pending plan ─
  app.post('/api/v1/agent/approve', {
    handler: async (request, reply) => {
      const parsed = AgentActionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: parsed.error.message },
        });
      }

      const approved = approvePlan(parsed.data.sessionId);
      if (!approved) {
        return reply.status(404).send({
          success: false,
          error: {
            code: 'SESSION_NOT_FOUND',
            message: 'Session not found or not in pending-approval state',
          },
        });
      }

      return reply.send({ success: true, data: { approved: true } });
    },
  });

  // ── POST /api/v1/agent/cancel — Cancel an active session ─
  app.post('/api/v1/agent/cancel', {
    handler: async (request, reply) => {
      const parsed = AgentActionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: parsed.error.message },
        });
      }

      const cancelled = cancelSession(parsed.data.sessionId);
      if (!cancelled) {
        return reply.status(404).send({
          success: false,
          error: { code: 'SESSION_NOT_FOUND', message: 'No active session with that ID' },
        });
      }

      return reply.send({ success: true, data: { cancelled: true } });
    },
  });

  // ── GET /api/v1/agent/stream (WebSocket) ────────────────
  app.get('/api/v1/agent/stream', { websocket: true }, (socket: WebSocket, request) => {
    const query = request.query as { sessionId?: string };
    if (!query.sessionId) {
      socket.send(JSON.stringify({ type: 'error', message: 'Missing sessionId query param' }));
      socket.close();
      return;
    }

    const session: AgentSession | undefined = getSession(query.sessionId);
    if (!session) {
      socket.send(JSON.stringify({ type: 'error', message: 'Session not found' }));
      socket.close();
      return;
    }

    const { emitter } = session;

    // ── Forward events to WebSocket ──

    const onStep = (data: unknown): void => {
      socket.send(JSON.stringify({ type: 'agent:step', payload: data }));
    };

    const onArtifact = (data: unknown): void => {
      socket.send(JSON.stringify({ type: 'agent:artifact', payload: data }));
    };

    const onComplete = (data: unknown): void => {
      socket.send(JSON.stringify({ type: 'agent:complete', payload: data }));
      cleanup();
      socket.close();
    };

    const onPlan = (data: unknown): void => {
      socket.send(JSON.stringify({ type: 'agent:plan', payload: data }));
    };

    const cleanup = (): void => {
      emitter.off('agent:step', onStep);
      emitter.off('agent:plan', onPlan);
      emitter.off('agent:artifact', onArtifact);
      emitter.off('agent:complete', onComplete);
    };

    emitter.on('agent:step', onStep);
    emitter.on('agent:plan', onPlan);
    emitter.on('agent:artifact', onArtifact);
    emitter.on('agent:complete', onComplete);

    // Replay any events that were buffered before WS connected
    drainBuffer(session);

    // ── Handle messages from client ──
    socket.on('message', (raw: unknown) => {
      try {
        const msg: unknown = JSON.parse(String(raw));
        const parsed = WsClientMessageSchema.safeParse(msg);
        if (!parsed.success) return;

        switch (parsed.data.type) {
          case 'agent:approve':
            approvePlan(parsed.data.sessionId);
            break;
          case 'agent:cancel':
            cancelSession(parsed.data.sessionId);
            break;
          case 'agent:modify':
            // Modification handling will be implemented in Week 21
            break;
        }
      } catch {
        // Malformed JSON — ignore
      }
    });

    socket.on('close', cleanup);
  });
};
