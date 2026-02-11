import type { ValidationReportArtifact } from '@flowcode/types';
import { createArtifactId } from '@flowcode/types';

/**
 * Creates a validation report artifact for a connection.
 *
 * Display (from Dev Pipeline §8, task 40):
 * - Shown as tooltip on the edge
 * - Shown in the artifact panel at bottom
 */
export const createValidationReport = (fields: {
  edgeId: string;
  level: 'ok' | 'warning' | 'error';
  message: string;
  reasoning: string;
  suggestedFix?: string;
  sourceNodeId?: string;
  targetNodeId?: string;
  relatedNodeIds?: string[];
  relatedEdgeIds?: string[];
}): ValidationReportArtifact => {
  const nodeIds: string[] = fields.relatedNodeIds ?? [];
  if (fields.sourceNodeId && !nodeIds.includes(fields.sourceNodeId)) {
    nodeIds.push(fields.sourceNodeId);
  }
  if (fields.targetNodeId && !nodeIds.includes(fields.targetNodeId)) {
    nodeIds.push(fields.targetNodeId);
  }

  return {
    id: createArtifactId(),
    type: 'validation-report',
    status: fields.level === 'error' ? 'failed' : 'completed',
    createdAt: new Date().toISOString(),
    relatedNodeIds: nodeIds,
    relatedEdgeIds: fields.relatedEdgeIds ?? [fields.edgeId],
    data: {
      edgeId: fields.edgeId,
      level: fields.level,
      message: fields.message,
      reasoning: fields.reasoning,
      suggestedFix: fields.suggestedFix,
    },
  };
};
