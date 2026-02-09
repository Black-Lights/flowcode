import type { EdgeTypes } from '@xyflow/react';

import { CustomEdge } from './CustomEdge';

/**
 * React Flow edge type registry.
 * Maps the `type` field of edges to the rendering component.
 */
export const edgeTypes: EdgeTypes = {
  custom: CustomEdge,
};
