import { afterEach, describe, expect, it } from 'vitest';

import type {
  AnyArtifact,
  ConfidenceScoreArtifact,
  ValidationReportArtifact,
} from '@flowcode/types';

import { useArtifactStore } from '../../stores/artifact-store';

// ============================================================
//  Helpers
// ============================================================

const makeValidationArtifact = (
  id: string,
  level: 'ok' | 'warning' | 'error' = 'ok',
): ValidationReportArtifact => ({
  id,
  type: 'validation-report',
  createdAt: '2024-01-01T00:00:00Z',
  relatedNodeIds: ['n1', 'n2'],
  relatedEdgeIds: ['e1'],
  status: 'completed',
  data: {
    edgeId: 'e1',
    level,
    message: `Validation ${level}`,
    reasoning: 'Test reasoning',
    suggestedFix: level === 'error' ? 'Add a converter block' : undefined,
  },
});

const makeConfidenceArtifact = (id: string, score: number): ConfidenceScoreArtifact => ({
  id,
  type: 'confidence-score',
  createdAt: '2024-01-01T00:00:00Z',
  relatedNodeIds: ['n1'],
  relatedEdgeIds: [],
  status: 'completed',
  data: {
    nodeId: 'n1',
    score,
    factors: [
      { factor: 'docs', impact: 'positive', detail: 'Well documented module' },
      { factor: 'community', impact: 'negative', detail: 'Low usage count' },
    ],
  },
});

afterEach(() => {
  useArtifactStore.getState().clearArtifacts();
});

// ============================================================
//  Tests
// ============================================================

describe('Artifact Panel data flow', () => {
  it('should store validation report artifacts', () => {
    const artifact = makeValidationArtifact('art_val001', 'ok');
    useArtifactStore.getState().createArtifact(artifact);

    const stored = useArtifactStore.getState().artifacts.get('art_val001');
    expect(stored).toBeDefined();
    expect(stored?.type).toBe('validation-report');
  });

  it('should store confidence score artifacts', () => {
    const artifact = makeConfidenceArtifact('art_conf001', 85);
    useArtifactStore.getState().createArtifact(artifact);

    const stored = useArtifactStore.getState().artifacts.get('art_conf001');
    expect(stored).toBeDefined();
    expect(stored?.type).toBe('confidence-score');
  });

  it('should retrieve artifacts by type (validation-report)', () => {
    useArtifactStore.getState().createArtifact(makeValidationArtifact('art_v1', 'ok'));
    useArtifactStore.getState().createArtifact(makeConfidenceArtifact('art_c1', 90));
    useArtifactStore.getState().createArtifact(makeValidationArtifact('art_v2', 'error'));

    const reports = useArtifactStore.getState().getArtifactsByType('validation-report');
    expect(reports).toHaveLength(2);
  });

  it('should retrieve artifacts by type (confidence-score)', () => {
    useArtifactStore.getState().createArtifact(makeValidationArtifact('art_v1', 'ok'));
    useArtifactStore.getState().createArtifact(makeConfidenceArtifact('art_c1', 90));

    const scores = useArtifactStore.getState().getArtifactsByType('confidence-score');
    expect(scores).toHaveLength(1);
  });

  it('should select and deselect artifacts', () => {
    useArtifactStore.getState().createArtifact(makeValidationArtifact('art_v1'));
    useArtifactStore.getState().selectArtifact('art_v1');

    expect(useArtifactStore.getState().selectedArtifactId).toBe('art_v1');

    useArtifactStore.getState().selectArtifact(null);
    expect(useArtifactStore.getState().selectedArtifactId).toBeNull();
  });

  it('should return all artifacts as array for panel rendering', () => {
    useArtifactStore.getState().createArtifact(makeValidationArtifact('art_v1'));
    useArtifactStore.getState().createArtifact(makeConfidenceArtifact('art_c1', 75));
    useArtifactStore.getState().createArtifact(makeValidationArtifact('art_v2', 'warning'));

    const allArtifacts: AnyArtifact[] = Array.from(useArtifactStore.getState().artifacts.values());

    expect(allArtifacts).toHaveLength(3);
    expect(allArtifacts.map((a) => a.type)).toContain('validation-report');
    expect(allArtifacts.map((a) => a.type)).toContain('confidence-score');
  });

  it('should retrieve artifacts for a specific edge', () => {
    useArtifactStore.getState().createArtifact(makeValidationArtifact('art_v1'));

    const edgeArtifacts = useArtifactStore.getState().getArtifactsForEdge('e1');
    expect(edgeArtifacts).toHaveLength(1);
  });

  it('should return empty array for edge with no artifacts', () => {
    const edgeArtifacts = useArtifactStore.getState().getArtifactsForEdge('nonexistent');
    expect(edgeArtifacts).toHaveLength(0);
  });

  it('should retrieve artifacts for a specific node', () => {
    useArtifactStore.getState().createArtifact(makeConfidenceArtifact('art_c1', 90));
    useArtifactStore.getState().createArtifact(makeValidationArtifact('art_v1'));

    const nodeArtifacts = useArtifactStore.getState().getArtifactsForNode('n1');
    expect(nodeArtifacts).toHaveLength(2);
  });

  it('should have validation-report data with correct shape', () => {
    const artifact = makeValidationArtifact('art_v1', 'error');
    useArtifactStore.getState().createArtifact(artifact);

    const stored = useArtifactStore.getState().artifacts.get('art_v1') as ValidationReportArtifact;
    expect(stored.data.level).toBe('error');
    expect(stored.data.message).toBe('Validation error');
    expect(stored.data.suggestedFix).toBe('Add a converter block');
    expect(stored.data.reasoning).toBe('Test reasoning');
  });

  it('should have confidence-score data with factors', () => {
    const artifact = makeConfidenceArtifact('art_c1', 85);
    useArtifactStore.getState().createArtifact(artifact);

    const stored = useArtifactStore.getState().artifacts.get('art_c1') as ConfidenceScoreArtifact;
    expect(stored.data.score).toBe(85);
    expect(stored.data.factors).toHaveLength(2);
    expect(stored.data.factors[0]?.impact).toBe('positive');
    expect(stored.data.factors[1]?.impact).toBe('negative');
  });
});
