import type { PlanArtifact, PlanStep } from '@flowcode/types';
import { createArtifactId } from '@flowcode/types';

export const createPlanArtifact = (fields: {
  steps: PlanStep[];
  reasoning: string;
  estimatedBlocks: number;
  estimatedConnections: number;
  relatedNodeIds?: string[];
}): PlanArtifact => ({
  id: createArtifactId(),
  type: 'plan',
  status: 'pending',
  createdAt: new Date().toISOString(),
  relatedNodeIds: fields.relatedNodeIds ?? [],
  relatedEdgeIds: [],
  data: {
    steps: fields.steps,
    reasoning: fields.reasoning,
    estimatedBlocks: fields.estimatedBlocks,
    estimatedConnections: fields.estimatedConnections,
  },
});
