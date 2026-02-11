import type { ConfidenceScoreArtifact } from '@flowcode/types';
import { createArtifactId } from '@flowcode/types';

/**
 * Creates a confidence score artifact for an AI-generated block.
 *
 * Display rules (from Dev Pipeline §8, task 35):
 * - ≥80%: Green badge — high confidence
 * - ≥50%: Yellow badge — medium confidence
 * - <50%: Red badge — low confidence, prompt user to verify
 */
export const createConfidenceScore = (fields: {
  nodeId: string;
  score: number;
  factors: Array<{
    factor: string;
    impact: 'positive' | 'negative';
    detail: string;
  }>;
  source?: 'static' | 'cache' | 'ai-generated';
  relatedNodeIds?: string[];
}): ConfidenceScoreArtifact => ({
  id: createArtifactId(),
  type: 'confidence-score',
  status: fields.score >= 70 ? 'completed' : 'pending',
  createdAt: new Date().toISOString(),
  relatedNodeIds: fields.relatedNodeIds ?? [fields.nodeId],
  relatedEdgeIds: [],
  data: {
    nodeId: fields.nodeId,
    score: fields.score,
    factors: fields.factors,
  },
});

/**
 * Returns the badge color for a confidence score.
 *
 * - ≥80 → green (high)
 * - ≥50 → yellow (medium)
 * - <50 → red (low — prompt user to verify)
 */
export const getConfidenceBadgeColor = (score: number): 'green' | 'yellow' | 'red' => {
  if (score >= 80) return 'green';
  if (score >= 50) return 'yellow';
  return 'red';
};
