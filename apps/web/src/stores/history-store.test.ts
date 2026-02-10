import { beforeEach, describe, expect, it } from 'vitest';

import { useHistoryStore } from './history-store';

const makeEntry = (label: string) => ({
  nodes: [
    {
      id: label,
      type: 'block' as const,
      position: { x: 0, y: 0 },
      data: {
        moduleName: 'test',
        label,
        description: '',
        category: 'data-io' as const,
        ports: [],
        parameters: [],
        aiGenerated: false,
        cached: false,
      },
    },
  ],
  edges: [],
  cachedNodes: [],
  timestamp: Date.now(),
});

describe('history-store', () => {
  beforeEach(() => {
    useHistoryStore.getState().clearHistory();
  });

  it('starts with empty past and future', () => {
    expect(useHistoryStore.getState().past).toHaveLength(0);
    expect(useHistoryStore.getState().future).toHaveLength(0);
  });

  it('canUndo returns false when past is empty', () => {
    expect(useHistoryStore.getState().canUndo()).toBe(false);
  });

  it('canRedo returns false when future is empty', () => {
    expect(useHistoryStore.getState().canRedo()).toBe(false);
  });

  it('pushSnapshot adds entry to past', () => {
    useHistoryStore.getState().pushSnapshot(makeEntry('s1'));
    expect(useHistoryStore.getState().past).toHaveLength(1);
    expect(useHistoryStore.getState().canUndo()).toBe(true);
  });

  it('pushSnapshot clears future (new action invalidates redo)', () => {
    useHistoryStore.getState().pushSnapshot(makeEntry('s1'));
    // Simulate undo to put something in future
    useHistoryStore.getState().undo(makeEntry('current'));
    expect(useHistoryStore.getState().future).toHaveLength(1);

    // New push should clear future
    useHistoryStore.getState().pushSnapshot(makeEntry('s2'));
    expect(useHistoryStore.getState().future).toHaveLength(0);
  });

  it('pushSnapshot enforces maxHistory limit', () => {
    const store = useHistoryStore.getState();
    for (let i = 0; i < 55; i++) {
      store.pushSnapshot(makeEntry(`s${String(i)}`));
    }
    expect(useHistoryStore.getState().past.length).toBeLessThanOrEqual(50);
  });

  it('undo pops from past and pushes current to future', () => {
    useHistoryStore.getState().pushSnapshot(makeEntry('s1'));
    const result = useHistoryStore.getState().undo(makeEntry('current'));

    expect(result).toBeDefined();
    expect(result?.nodes[0]?.id).toBe('s1');
    expect(useHistoryStore.getState().past).toHaveLength(0);
    expect(useHistoryStore.getState().future).toHaveLength(1);
    expect(useHistoryStore.getState().future[0]?.nodes[0]?.id).toBe('current');
  });

  it('undo returns undefined when past is empty', () => {
    const result = useHistoryStore.getState().undo(makeEntry('current'));
    expect(result).toBeUndefined();
  });

  it('redo pops from future and pushes current to past', () => {
    useHistoryStore.getState().pushSnapshot(makeEntry('s1'));
    useHistoryStore.getState().undo(makeEntry('current'));

    const result = useHistoryStore.getState().redo(makeEntry('after-undo'));

    expect(result).toBeDefined();
    expect(result?.nodes[0]?.id).toBe('current');
    expect(useHistoryStore.getState().past).toHaveLength(1);
    expect(useHistoryStore.getState().future).toHaveLength(0);
  });

  it('redo returns undefined when future is empty', () => {
    const result = useHistoryStore.getState().redo(makeEntry('current'));
    expect(result).toBeUndefined();
  });

  it('clearHistory empties both past and future', () => {
    useHistoryStore.getState().pushSnapshot(makeEntry('s1'));
    useHistoryStore.getState().pushSnapshot(makeEntry('s2'));
    useHistoryStore.getState().undo(makeEntry('current'));

    useHistoryStore.getState().clearHistory();

    expect(useHistoryStore.getState().past).toHaveLength(0);
    expect(useHistoryStore.getState().future).toHaveLength(0);
    expect(useHistoryStore.getState().canUndo()).toBe(false);
    expect(useHistoryStore.getState().canRedo()).toBe(false);
  });

  it('multiple undo/redo cycles work correctly', () => {
    const store = useHistoryStore.getState();
    store.pushSnapshot(makeEntry('s1'));
    store.pushSnapshot(makeEntry('s2'));
    store.pushSnapshot(makeEntry('s3'));

    // Undo 3 times
    const r1 = store.undo(makeEntry('current'));
    expect(r1?.nodes[0]?.id).toBe('s3');

    const r2 = store.undo(makeEntry('s3'));
    expect(r2?.nodes[0]?.id).toBe('s2');

    // Redo once
    const r3 = store.redo(makeEntry('s2'));
    expect(r3?.nodes[0]?.id).toBe('s3');
  });
});
