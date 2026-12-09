import { FlowCodeError, PIPELINE_EXISTS, SOURCE_CONFLICT } from '@flowcode/types';
import type { SourceConflict } from '@flowcode/types';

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

/**
 * Thrown when a save is refused because the file changed on disk after the edit began.
 * The context carries the file as it is now, so the user can compare and choose.
 */
export class SourceConflictError extends FlowCodeError {
  constructor(conflict: SourceConflict) {
    super(
      `${conflict.path} changed on disk since it was opened; nothing was written`,
      SOURCE_CONFLICT,
      { ...conflict },
    );
    this.name = 'SourceConflictError';
  }
}

/** Thrown when a save request is malformed or the file cannot be written. */
export class SourceWriteError extends FlowCodeError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'INVALID_SOURCE', context);
    this.name = 'SourceWriteError';
  }
}

/**
 * Thrown when saving a pipeline would replace a file of the same name whose content is
 * different: it may have been edited by hand since it was generated.
 */
export class PipelineExistsError extends FlowCodeError {
  constructor(path: string) {
    super(
      `${path} exists and differs from what would be saved; nothing was written`,
      PIPELINE_EXISTS,
      {
        path,
      },
    );
    this.name = 'PipelineExistsError';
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
