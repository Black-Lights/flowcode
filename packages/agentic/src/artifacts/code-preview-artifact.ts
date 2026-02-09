import type { CodePreviewArtifact } from '@flowcode/types';
import { createArtifactId } from '@flowcode/types';

export const createCodePreviewArtifact = (fields: {
  code: string;
  language: string;
  blockMappings: Array<{ nodeId: string; startLine: number; endLine: number }>;
  relatedNodeIds?: string[];
}): CodePreviewArtifact => ({
  id: createArtifactId(),
  type: 'code-preview',
  status: 'pending',
  createdAt: new Date().toISOString(),
  relatedNodeIds: fields.relatedNodeIds ?? [],
  relatedEdgeIds: [],
  data: {
    code: fields.code,
    language: fields.language,
    blockMappings: fields.blockMappings,
  },
});
