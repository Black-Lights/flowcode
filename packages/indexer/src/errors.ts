import { FlowCodeError } from '@flowcode/types';
import type { CodeNode } from '@flowcode/types';

/** Thrown when indexing a project fails. */
export class IndexerError extends FlowCodeError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'INDEXER_ERROR', context);
    this.name = 'IndexerError';
  }
}

/** Thrown when a node reference matches no node in the graph. */
export class NodeNotFoundError extends FlowCodeError {
  constructor(public readonly ref: string) {
    super(`No node matches "${ref}"`, 'CODE_NODE_NOT_FOUND', { ref });
    this.name = 'NodeNotFoundError';
  }
}

/** Thrown when a node reference matches more than one node. */
export class AmbiguousNodeError extends FlowCodeError {
  constructor(
    public readonly ref: string,
    public readonly candidates: CodeNode[],
  ) {
    super(
      `"${ref}" matches ${String(candidates.length)} nodes; use a full node ID`,
      'CODE_NODE_AMBIGUOUS',
      { ref, candidates: candidates.map((candidate) => candidate.id) },
    );
    this.name = 'AmbiguousNodeError';
  }
}
