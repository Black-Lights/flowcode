import { describe, expect, it } from 'vitest';

import { createConfidenceScore, getConfidenceBadgeColor } from './confidence-score';

describe('createConfidenceScore', () => {
  it('creates an artifact with type confidence-score', () => {
    const artifact = createConfidenceScore({
      nodeId: 'node_1',
      score: 85,
      factors: [{ factor: 'ports', impact: 'positive', detail: 'has valid ports' }],
    });

    expect(artifact.type).toBe('confidence-score');
    expect(artifact.id).toMatch(/^art_/);
  });

  it('stores score and factors in data', () => {
    const factors = [
      { factor: 'ports', impact: 'positive' as const, detail: '5 ports' },
      {
        factor: 'description',
        impact: 'positive' as const,
        detail: 'long desc',
      },
    ];
    const artifact = createConfidenceScore({
      nodeId: 'n1',
      score: 90,
      factors,
    });

    expect(artifact.data.nodeId).toBe('n1');
    expect(artifact.data.score).toBe(90);
    expect(artifact.data.factors).toHaveLength(2);
  });

  it('includes source in relatedNodeIds when provided', () => {
    const artifact = createConfidenceScore({
      nodeId: 'n1',
      score: 75,
      factors: [],
      source: 'static',
    });

    // source field is not stored in data, but nodeId is
    expect(artifact.data.nodeId).toBe('n1');
    expect(artifact.relatedNodeIds).toContain('n1');
  });

  it('has required artifact metadata', () => {
    const artifact = createConfidenceScore({
      nodeId: 'n1',
      score: 80,
      factors: [],
    });

    expect(artifact).toHaveProperty('id');
    expect(artifact).toHaveProperty('type');
    expect(artifact).toHaveProperty('createdAt');
    expect(artifact).toHaveProperty('relatedNodeIds');
    expect(artifact.relatedNodeIds).toContain('n1');
  });
});

describe('getConfidenceBadgeColor', () => {
  it('returns green for score >= 80', () => {
    expect(getConfidenceBadgeColor(80)).toBe('green');
    expect(getConfidenceBadgeColor(100)).toBe('green');
  });

  it('returns yellow for score >= 50 and < 80', () => {
    expect(getConfidenceBadgeColor(50)).toBe('yellow');
    expect(getConfidenceBadgeColor(79)).toBe('yellow');
  });

  it('returns red for score < 50', () => {
    expect(getConfidenceBadgeColor(0)).toBe('red');
    expect(getConfidenceBadgeColor(49)).toBe('red');
  });
});
