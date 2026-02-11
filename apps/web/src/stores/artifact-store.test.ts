import { afterEach, describe, expect, it } from 'vitest';

import type { AnyArtifact } from '@flowcode/types';

import { useArtifactStore } from './artifact-store';

// ============================================================
//  Helpers
// ============================================================

const makeArtifact = (overrides?: Partial<AnyArtifact>): AnyArtifact =>
  ({
    id: 'art_test0001',
    type: 'confidence-score',
    createdAt: '2024-01-01T00:00:00Z',
    relatedNodeIds: ['n1'],
    relatedEdgeIds: [],
    status: 'completed',
    data: {
      nodeId: 'n1',
      score: 85,
      factors: [],
    },
    ...overrides,
  }) as AnyArtifact;

// ============================================================
//  Reset store between tests
// ============================================================

afterEach(() => {
  useArtifactStore.getState().clearArtifacts();
});

// ============================================================
//  Tests
// ============================================================

describe('useArtifactStore', () => {
  it('starts with an empty artifact map', () => {
    const { artifacts } = useArtifactStore.getState();
    expect(artifacts.size).toBe(0);
  });

  it('creates and stores an artifact', () => {
    const artifact = makeArtifact();
    useArtifactStore.getState().createArtifact(artifact);

    const { artifacts } = useArtifactStore.getState();
    expect(artifacts.size).toBe(1);
    expect(artifacts.get('art_test0001')).toBe(artifact);
  });

  it('removes an artifact by id', () => {
    useArtifactStore.getState().createArtifact(makeArtifact());
    useArtifactStore.getState().removeArtifact('art_test0001');

    expect(useArtifactStore.getState().artifacts.size).toBe(0);
  });

  it('clears all artifacts', () => {
    useArtifactStore.getState().createArtifact(makeArtifact());
    useArtifactStore.getState().createArtifact(makeArtifact({ id: 'art_test0002' }));
    useArtifactStore.getState().clearArtifacts();

    expect(useArtifactStore.getState().artifacts.size).toBe(0);
  });

  it('selects an artifact', () => {
    useArtifactStore.getState().selectArtifact('art_abc');
    expect(useArtifactStore.getState().selectedArtifactId).toBe('art_abc');
  });

  it('deselects when passing null', () => {
    useArtifactStore.getState().selectArtifact('art_abc');
    useArtifactStore.getState().selectArtifact(null);
    expect(useArtifactStore.getState().selectedArtifactId).toBeNull();
  });

  it('clears selection when removing the selected artifact', () => {
    const artifact = makeArtifact();
    useArtifactStore.getState().createArtifact(artifact);
    useArtifactStore.getState().selectArtifact('art_test0001');
    useArtifactStore.getState().removeArtifact('art_test0001');

    expect(useArtifactStore.getState().selectedArtifactId).toBeNull();
  });

  it('getArtifactsForNode filters by nodeId', () => {
    useArtifactStore.getState().createArtifact(makeArtifact());
    useArtifactStore
      .getState()
      .createArtifact(makeArtifact({ id: 'art_other', relatedNodeIds: ['n2'] }));

    const results = useArtifactStore.getState().getArtifactsForNode('n1');
    expect(results).toHaveLength(1);
    expect(results[0]?.id).toBe('art_test0001');
  });

  it('getArtifactsForEdge filters by edgeId', () => {
    useArtifactStore
      .getState()
      .createArtifact(makeArtifact({ id: 'art_edge', relatedEdgeIds: ['e1'] }));
    useArtifactStore.getState().createArtifact(makeArtifact());

    const results = useArtifactStore.getState().getArtifactsForEdge('e1');
    expect(results).toHaveLength(1);
    expect(results[0]?.id).toBe('art_edge');
  });

  it('getArtifactsByType filters by type', () => {
    useArtifactStore.getState().createArtifact(makeArtifact());
    useArtifactStore.getState().createArtifact(
      makeArtifact({
        id: 'art_plan',
        type: 'plan',
      }),
    );

    const scores = useArtifactStore.getState().getArtifactsByType('confidence-score');
    expect(scores).toHaveLength(1);
    expect(scores[0]?.id).toBe('art_test0001');
  });
});
