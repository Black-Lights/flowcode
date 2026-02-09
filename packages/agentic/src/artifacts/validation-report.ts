import type { ValidationReportArtifact } from '@flowcode/types';
import { createArtifactId } from '@flowcode/types';

export const createValidationReport = (fields: {
  edgeId: string;
  level: 'ok' | 'warning' | 'error';
  message: string;
  reasoning: string;
  suggestedFix?: string;
  relatedEdgeIds?: string[];
}): ValidationReportArtifact => ({
  id: createArtifactId(),
  type: 'validation-report',
  status: fields.level === 'error' ? 'failed' : 'completed',
  createdAt: new Date().toISOString(),
  relatedNodeIds: [],
  relatedEdgeIds: fields.relatedEdgeIds ?? [fields.edgeId],
  data: {
    edgeId: fields.edgeId,
    level: fields.level,
    message: fields.message,
    reasoning: fields.reasoning,
    suggestedFix: fields.suggestedFix,
  },
});
