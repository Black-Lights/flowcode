import type { ConfidenceScoreArtifact } from '@flowcode/types';
import { createArtifactId } from '@flowcode/types';

export const createConfidenceScore = (fields: {
  nodeId: string;
  score: number;
  factors: Array<{ factor: string; impact: 'positive' | 'negative'; detail: string }>;
  relatedNodeIds?: string[];
}): ConfidenceScoreArtifact => ({
  id: createArtifactId(),
  type: 'confidence-score',
  status: fields.score >= 0.7 ? 'completed' : 'pending',
  createdAt: new Date().toISOString(),
  relatedNodeIds: fields.relatedNodeIds ?? [fields.nodeId],
  relatedEdgeIds: [],
  data: {
    nodeId: fields.nodeId,
    score: fields.score,
    factors: fields.factors,
  },
});
