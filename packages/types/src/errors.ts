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

/** Thrown when a request lacks valid authentication. */
export class AuthenticationError extends FlowCodeError {
  constructor(message: string = 'Authentication required', context?: Record<string, unknown>) {
    super(message, 'AUTHENTICATION_ERROR', context);
    this.name = 'AuthenticationError';
  }
}

/** Thrown when an authenticated user lacks permission. */
export class AuthorizationError extends FlowCodeError {
  constructor(message: string = 'Insufficient permissions', context?: Record<string, unknown>) {
    super(message, 'AUTHORIZATION_ERROR', context);
    this.name = 'AuthorizationError';
  }
}

/** Thrown when a user exceeds their file storage quota. */
export class StorageQuotaExceededError extends FlowCodeError {
  constructor(
    public readonly bytesUsed: number,
    public readonly bytesLimit: number,
  ) {
    super(
      `Storage quota exceeded: ${String(Math.round(bytesUsed / 1024 / 1024))}MB / ${String(Math.round(bytesLimit / 1024 / 1024))}MB used.`,
      'STORAGE_QUOTA_EXCEEDED',
      { bytesUsed, bytesLimit },
    );
    this.name = 'StorageQuotaExceededError';
  }
}

/** Thrown when an uploaded file fails validation. */
export class FileValidationError extends FlowCodeError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'FILE_VALIDATION_ERROR', context);
    this.name = 'FileValidationError';
  }
}
