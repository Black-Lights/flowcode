import { FlowCodeError } from '@flowcode/types';

/** Thrown when the graph is asked for before the first index has finished. */
export class IndexNotReadyError extends FlowCodeError {
  constructor(message = 'The project is still being indexed') {
    super(message, 'INDEX_NOT_READY');
    this.name = 'IndexNotReadyError';
  }
}

/** Thrown when source is asked for a node that has none: the project or a folder. */
export class NotASourceNodeError extends FlowCodeError {
  constructor(nodeId: string) {
    super(`${nodeId} has no source text of its own`, 'NOT_A_SOURCE_NODE', { nodeId });
    this.name = 'NotASourceNodeError';
  }
}

/** Thrown when a node's file can no longer be read, for example because it was deleted. */
export class SourceUnavailableError extends FlowCodeError {
  constructor(nodeId: string, path: string) {
    super(`Cannot read ${path}; index the project again`, 'SOURCE_UNAVAILABLE', { nodeId, path });
    this.name = 'SourceUnavailableError';
  }
}

/** Thrown when a layout request is malformed or names blocks of another level. */
export class LayoutValidationError extends FlowCodeError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'INVALID_LAYOUT', context);
    this.name = 'LayoutValidationError';
  }
}

/** Thrown when local mode is started without a usable project folder. */
export class LocalModeConfigError extends FlowCodeError {
  constructor(message: string) {
    super(message, 'LOCAL_MODE_CONFIG');
    this.name = 'LocalModeConfigError';
  }
}
