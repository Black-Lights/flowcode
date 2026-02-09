import type { DataShapeArtifact } from '@flowcode/types';
import { createArtifactId } from '@flowcode/types';

export const createDataShapeArtifact = (fields: {
  edgeId: string;
  predictedType: string;
  predictedColumns?: string[];
  predictedRowCount?: number;
  confidence: number;
  relatedEdgeIds?: string[];
}): DataShapeArtifact => ({
  id: createArtifactId(),
  type: 'data-shape',
  status: 'pending',
  createdAt: new Date().toISOString(),
  relatedNodeIds: [],
  relatedEdgeIds: fields.relatedEdgeIds ?? [fields.edgeId],
  data: {
    edgeId: fields.edgeId,
    predictedType: fields.predictedType,
    predictedColumns: fields.predictedColumns,
    predictedRowCount: fields.predictedRowCount,
    confidence: fields.confidence,
  },
});
