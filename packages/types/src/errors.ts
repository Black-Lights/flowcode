/**
 * Base error class for all FlowCode errors.
 * Provides a machine-readable `code` and optional structured `context`.
 */
export class FlowCodeError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly context?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'FlowCodeError';
  }
}

/** Thrown when a graph fails structural or semantic validation. */
export class GraphValidationError extends FlowCodeError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'GRAPH_VALIDATION_ERROR', context);
    this.name = 'GraphValidationError';
  }
}

/** Thrown when an AI provider call fails. */
export class AIServiceError extends FlowCodeError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'AI_SERVICE_ERROR', context);
    this.name = 'AIServiceError';
  }
}

/** Thrown when pipeline execution fails. */
export class ExecutionError extends FlowCodeError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'EXECUTION_ERROR', context);
    this.name = 'ExecutionError';
  }
}

/** Thrown when a connection between ports is invalid. */
export class ConnectionError extends FlowCodeError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'CONNECTION_ERROR', context);
    this.name = 'ConnectionError';
  }
}

/** Thrown when a user exceeds their token quota. */
export class QuotaExceededError extends FlowCodeError {
  constructor(
    public readonly tokensUsed: number,
    public readonly tokensLimit: number,
    public readonly resetTimestamp: string,
  ) {
    super(
      `Quota exceeded: ${String(tokensUsed)}/${String(tokensLimit)} tokens used. Resets at ${resetTimestamp}.`,
      'QUOTA_EXCEEDED',
      { tokensUsed, tokensLimit, resetTimestamp },
    );
    this.name = 'QuotaExceededError';
  }
}
