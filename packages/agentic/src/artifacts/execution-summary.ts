import type { ExecutionSummaryArtifact } from '@flowcode/types';
import { createArtifactId } from '@flowcode/types';

export const createExecutionSummary = (fields: {
  totalDurationMs: number;
  blocks: Array<{
    nodeId: string;
    durationMs: number;
    memoryMb: number;
    status: 'success' | 'error';
    error?: string;
  }>;
  actualDataShapes: Array<{
    edgeId: string;
    actualType: string;
    matchesPrediction: boolean;
  }>;
  relatedNodeIds?: string[];
  relatedEdgeIds?: string[];
}): ExecutionSummaryArtifact => ({
  id: createArtifactId(),
  type: 'execution-summary',
  status: fields.blocks.some((b) => b.status === 'error') ? 'failed' : 'completed',
  createdAt: new Date().toISOString(),
  relatedNodeIds: fields.relatedNodeIds ?? fields.blocks.map((b) => b.nodeId),
  relatedEdgeIds: fields.relatedEdgeIds ?? fields.actualDataShapes.map((s) => s.edgeId),
  data: {
    totalDurationMs: fields.totalDurationMs,
    blocks: fields.blocks,
    actualDataShapes: fields.actualDataShapes,
  },
});
