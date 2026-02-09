import type { NodeTypes } from '@xyflow/react';

import { BlockNode } from './BlockNode';

/**
 * React Flow node type registry.
 * Maps the `type` field of FlowNode to the rendering component.
 */
export const nodeTypes: NodeTypes = {
  block: BlockNode,
  // `group` and `note` types will be added in Phase 1
};
