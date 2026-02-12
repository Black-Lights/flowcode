// apps/api/src/middleware/error-handler.test.ts
/* eslint-disable @typescript-eslint/no-unsafe-assignment */

import { describe, expect, it, vi } from 'vitest';

import {
    AIServiceError,
    AuthenticationError,
    AuthorizationError,
    ExecutionError,
    FileValidationError,
    FlowCodeError,
    GraphValidationError,
    QuotaExceededError,
    StorageQuotaExceededError,
} from '@flowcode/types';

import { createErrorHandler } from './error-handler';

// ============================================================
//  Helpers
// ============================================================

const makeMockRequest = (): unknown => ({
  log: { error: vi.fn() },
});

const makeMockReply = () => {
  const reply = {
    status: vi.fn().mockReturnThis(),
    send: vi.fn().mockResolvedValue(undefined),
  };
  return reply;
};

// ============================================================
//  Tests
// ============================================================

describe('createErrorHandler', () => {
  const handler = createErrorHandler();

  it('should return 401 for AuthenticationError', () => {
    const request = makeMockRequest();
    const reply = makeMockReply();
    const error = new AuthenticationError('No session');

    handler(error, request as never, reply as never);

    expect(reply.status).toHaveBeenCalledWith(401);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({ code: 'AUTHENTICATION_ERROR' }),
      }),
    );
  });

  it('should return 403 for AuthorizationError', () => {
    const request = makeMockRequest();
    const reply = makeMockReply();
    const error = new AuthorizationError('Not allowed');

    handler(error, request as never, reply as never);

    expect(reply.status).toHaveBeenCalledWith(403);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({ code: 'AUTHORIZATION_ERROR' }),
      }),
    );
  });

  it('should return 400 for GraphValidationError', () => {
    const request = makeMockRequest();
    const reply = makeMockReply();
    const error = new GraphValidationError('Invalid graph', { nodeId: 'n1' });

    handler(error, request as never, reply as never);

    expect(reply.status).toHaveBeenCalledWith(400);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({
          code: 'GRAPH_VALIDATION_ERROR',
          details: { nodeId: 'n1' },
        }),
      }),
    );
  });

  it('should return 429 for QuotaExceededError', () => {
    const request = makeMockRequest();
    const reply = makeMockReply();
    const error = new QuotaExceededError(5000, 5000, '2026-01-01');

    handler(error, request as never, reply as never);

    expect(reply.status).toHaveBeenCalledWith(429);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({ code: 'QUOTA_EXCEEDED' }),
      }),
    );
  });

  it('should return 413 for StorageQuotaExceededError', () => {
    const request = makeMockRequest();
    const reply = makeMockReply();
    const error = new StorageQuotaExceededError(100_000_000, 50_000_000);

    handler(error, request as never, reply as never);

    expect(reply.status).toHaveBeenCalledWith(413);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({ code: 'STORAGE_QUOTA_EXCEEDED' }),
      }),
    );
  });

  it('should return 502 for AIServiceError', () => {
    const request = makeMockRequest();
    const reply = makeMockReply();
    const error = new AIServiceError('Model unavailable');

    handler(error, request as never, reply as never);

    expect(reply.status).toHaveBeenCalledWith(502);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({ code: 'AI_SERVICE_ERROR' }),
      }),
    );
  });

  it('should return 500 for ExecutionError', () => {
    const request = makeMockRequest();
    const reply = makeMockReply();
    const error = new ExecutionError('Runtime crash');

    handler(error, request as never, reply as never);

    expect(reply.status).toHaveBeenCalledWith(500);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({ code: 'EXECUTION_ERROR' }),
      }),
    );
  });

  it('should return 400 for FileValidationError', () => {
    const request = makeMockRequest();
    const reply = makeMockReply();
    const error = new FileValidationError('Invalid file type');

    handler(error, request as never, reply as never);

    expect(reply.status).toHaveBeenCalledWith(400);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({ code: 'FILE_VALIDATION_ERROR' }),
      }),
    );
  });

  it('should return 500 for unknown FlowCode errors', () => {
    const request = makeMockRequest();
    const reply = makeMockReply();
    const error = new FlowCodeError('Something weird', 'UNKNOWN_CODE' as never);

    handler(error, request as never, reply as never);

    expect(reply.status).toHaveBeenCalledWith(500);
  });

  it('should return 400 for Fastify validation errors', () => {
    const request = makeMockRequest();
    const reply = makeMockReply();
    const error = {
      validation: [{ keyword: 'required' }],
      message: 'body must have required property "name"',
    };

    handler(error as never, request as never, reply as never);

    expect(reply.status).toHaveBeenCalledWith(400);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({ code: 'VALIDATION_ERROR' }),
      }),
    );
  });

  it('should return 404 for Fastify route-not-found errors', () => {
    const request = makeMockRequest();
    const reply = makeMockReply();
    const error = { statusCode: 404, message: 'Route GET:/foo not found' };

    handler(error as never, request as never, reply as never);

    expect(reply.status).toHaveBeenCalledWith(404);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({ code: 'NOT_FOUND' }),
      }),
    );
  });

  it('should return 500 for completely unknown errors and not leak details', () => {
    const request = makeMockRequest();
    const reply = makeMockReply();
    const error = new Error('secret DB password issue');

    handler(error as never, request as never, reply as never);

    expect(reply.status).toHaveBeenCalledWith(500);
    expect(reply.send).toHaveBeenCalledWith({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
    });
    // Secret message should NOT appear in the response
    expect(reply.send).not.toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({ message: expect.stringContaining('secret') }),
      }),
    );
  });
});
