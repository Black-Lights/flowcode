// apps/api/src/middleware/error-handler.ts
// Maps FlowCode errors to HTTP responses

import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';

import { FlowCodeError } from '@flowcode/types';

// ============================================================
//  Error → Status Code Mapping
// ============================================================

const ERROR_STATUS_MAP: ReadonlyMap<string, number> = new Map([
  ['AUTHENTICATION_ERROR', 401],
  ['AUTHORIZATION_ERROR', 403],
  ['GRAPH_VALIDATION_ERROR', 400],
  ['CONNECTION_ERROR', 400],
  ['FILE_VALIDATION_ERROR', 400],
  ['AI_SERVICE_ERROR', 502],
  ['EXECUTION_ERROR', 500],
  ['QUOTA_EXCEEDED', 429],
  ['STORAGE_QUOTA_EXCEEDED', 413],
  // Code canvas (local mode)
  ['CODE_NODE_NOT_FOUND', 404],
  ['CODE_NODE_AMBIGUOUS', 400],
  ['INDEX_NOT_READY', 503],
  ['NOT_A_SOURCE_NODE', 400],
  ['SOURCE_UNAVAILABLE', 404],
  ['INVALID_LAYOUT', 400],
  ['SOURCE_CONFLICT', 409],
  ['PIPELINE_EXISTS', 409],
  ['INVALID_SOURCE', 400],
]);

// ============================================================
//  Error Handler
// ============================================================

/**
 * Global Fastify error handler. Maps FlowCode errors to proper HTTP responses.
 * Registers via `app.setErrorHandler(createErrorHandler())`.
 *
 * @returns Fastify error handler function
 */
export const createErrorHandler = () => {
  return (
    error: FastifyError | FlowCodeError | Error,
    request: FastifyRequest,
    reply: FastifyReply,
  ): void => {
    // FlowCode domain errors
    if (error instanceof FlowCodeError) {
      const status = ERROR_STATUS_MAP.get(error.code) ?? 500;

      void reply.status(status).send({
        success: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.context ? { details: error.context } : {}),
        },
      });
      return;
    }

    // Fastify validation errors (body/query/params)
    if (
      'validation' in error &&
      Array.isArray((error as unknown as Record<string, unknown>)['validation'])
    ) {
      void reply.status(400).send({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: error.message,
        },
      });
      return;
    }

    // Fastify 404 — route not found
    if (
      'statusCode' in error &&
      (error as unknown as Record<string, unknown>)['statusCode'] === 404
    ) {
      void reply.status(404).send({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Route not found',
        },
      });
      return;
    }

    // Unknown errors — log and return 500
    request.log.error({ err: error }, 'Unhandled error');

    void reply.status(500).send({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  };
};
