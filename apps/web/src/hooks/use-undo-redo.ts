import { useCallback } from 'react';

import { useCanvasStore } from '../stores/canvas-store';
import { useHistoryStore } from '../stores/history-store';

/**
 * Returns a wrapper that pushes a snapshot before executing an action,
 * enabling undo/redo for any canvas mutation.
 */
export const useUndoableAction = () => {
  const pushSnapshot = useHistoryStore((s) => s.pushSnapshot);

  return useCallback(
    (action: () => void) => {
      const { nodes, edges, cachedNodes } = useCanvasStore.getState();
      pushSnapshot({
        nodes: structuredClone(nodes),
        edges: structuredClone(edges),
        cachedNodes: structuredClone(cachedNodes),
        timestamp: Date.now(),
      });
      action();
    },
    [pushSnapshot],
  );
};

/**
 * Provides undo/redo callbacks that swap canvas state with history entries.
 */
export const useUndoRedo = () => {
  const undo = useHistoryStore((s) => s.undo);
  const redo = useHistoryStore((s) => s.redo);

  const handleUndo = useCallback(() => {
    const state = useCanvasStore.getState();
    const current = {
      nodes: structuredClone(state.nodes),
      edges: structuredClone(state.edges),
      cachedNodes: structuredClone(state.cachedNodes),
      timestamp: Date.now(),
    };

    const previous = undo(current);
    if (!previous) return;

    // Apply snapshot directly to canvas store
    useCanvasStore.setState({
      nodes: previous.nodes,
      edges: previous.edges,
      cachedNodes: previous.cachedNodes,
    });
  }, [undo]);

  const handleRedo = useCallback(() => {
    const state = useCanvasStore.getState();
    const current = {
      nodes: structuredClone(state.nodes),
      edges: structuredClone(state.edges),
      cachedNodes: structuredClone(state.cachedNodes),
      timestamp: Date.now(),
    };

    const next = redo(current);
    if (!next) return;

    useCanvasStore.setState({
      nodes: next.nodes,
      edges: next.edges,
      cachedNodes: next.cachedNodes,
    });
  }, [redo]);

  return { handleUndo, handleRedo };
};
