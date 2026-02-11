import { describe, expect, it } from 'vitest';

import { createValidationReport } from './validation-report';

describe('createValidationReport', () => {
  it('creates an artifact with type validation-report', () => {
    const artifact = createValidationReport({
      edgeId: 'edge_1',
      level: 'ok',
      message: 'All good',
      reasoning: 'types match',
    });

    expect(artifact.type).toBe('validation-report');
    expect(artifact.id).toMatch(/^art_/);
  });

  it('stores edge data correctly', () => {
    const artifact = createValidationReport({
      edgeId: 'edge_1',
      level: 'warning',
      message: 'Possible mismatch',
      reasoning: 'int vs float',
      suggestedFix: 'cast to float',
    });

    expect(artifact.data.edgeId).toBe('edge_1');
    expect(artifact.data.level).toBe('warning');
    expect(artifact.data.message).toBe('Possible mismatch');
    expect(artifact.data.reasoning).toBe('int vs float');
    expect(artifact.data.suggestedFix).toBe('cast to float');
  });

  it('includes node ids when provided', () => {
    const artifact = createValidationReport({
      edgeId: 'edge_1',
      level: 'error',
      message: 'Incompatible',
      reasoning: 'string vs int',
      sourceNodeId: 'node_src',
      targetNodeId: 'node_tgt',
    });

    expect(artifact.relatedNodeIds).toContain('node_src');
    expect(artifact.relatedNodeIds).toContain('node_tgt');
  });

  it('has required artifact metadata', () => {
    const artifact = createValidationReport({
      edgeId: 'e1',
      level: 'ok',
      message: 'ok',
      reasoning: 'ok',
    });

    expect(artifact).toHaveProperty('id');
    expect(artifact).toHaveProperty('type');
    expect(artifact).toHaveProperty('createdAt');
    expect(artifact).toHaveProperty('relatedEdgeIds');
    expect(artifact.relatedEdgeIds).toContain('e1');
  });
});
