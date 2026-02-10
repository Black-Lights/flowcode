import { beforeEach, describe, expect, it } from 'vitest';

import type { FlowNode } from '@flowcode/types';

import { useCanvasStore } from './canvas-store';

const makeNode = (id: string): FlowNode => ({
  id,
  type: 'block',
  position: { x: 0, y: 0 },
  data: {
    moduleName: 'test',
    label: 'Test',
    description: 'a test node',
    category: 'data-io',
    ports: [],
    parameters: [],
    aiGenerated: false,
    cached: false,
  },
});

describe('canvas-store', () => {
  beforeEach(() => {
    useCanvasStore.getState().resetGraph();
  });

  it('addNode adds a node', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    expect(useCanvasStore.getState().nodes).toHaveLength(1);
    expect(useCanvasStore.getState().nodes[0]?.id).toBe('n1');
  });

  it('cacheNode moves node from nodes to cachedNodes', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().addNode(makeNode('n2'));
    expect(useCanvasStore.getState().nodes).toHaveLength(2);
    expect(useCanvasStore.getState().cachedNodes).toHaveLength(0);

    useCanvasStore.getState().cacheNode('n1');

    expect(useCanvasStore.getState().nodes).toHaveLength(1);
    expect(useCanvasStore.getState().nodes[0]?.id).toBe('n2');
    expect(useCanvasStore.getState().cachedNodes).toHaveLength(1);
    expect(useCanvasStore.getState().cachedNodes[0]?.id).toBe('n1');
    expect(useCanvasStore.getState().cachedNodes[0]?.data.cached).toBe(true);
  });

  it('restoreNode moves node from cachedNodes back to nodes', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().cacheNode('n1');
    expect(useCanvasStore.getState().nodes).toHaveLength(0);
    expect(useCanvasStore.getState().cachedNodes).toHaveLength(1);

    useCanvasStore.getState().restoreNode('n1');

    expect(useCanvasStore.getState().nodes).toHaveLength(1);
    expect(useCanvasStore.getState().nodes[0]?.id).toBe('n1');
    expect(useCanvasStore.getState().nodes[0]?.data.cached).toBe(false);
    expect(useCanvasStore.getState().cachedNodes).toHaveLength(0);
  });

  it('cacheNode removes connected edges', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().addNode(makeNode('n2'));
    useCanvasStore.getState().addEdge({
      id: 'e1',
      source: 'n1',
      sourceHandle: 'n1-output-out',
      target: 'n2',
      targetHandle: 'n2-input-in',
      validated: false,
      validationLevel: 'ok',
    });
    expect(useCanvasStore.getState().edges).toHaveLength(1);

    useCanvasStore.getState().cacheNode('n1');

    expect(useCanvasStore.getState().edges).toHaveLength(0);
  });

  it('cacheNode with non-existent id does nothing', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().cacheNode('non-existent');

    expect(useCanvasStore.getState().nodes).toHaveLength(1);
    expect(useCanvasStore.getState().cachedNodes).toHaveLength(0);
  });

  // ---- updateNodeData ----

  it('updateNodeData patches only the data portion of a node', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().updateNodeData('n1', { label: 'Updated', cached: true });

    const node = useCanvasStore.getState().nodes[0];
    expect(node?.data.label).toBe('Updated');
    expect(node?.data.cached).toBe(true);
    // Unpatched fields remain
    expect(node?.data.moduleName).toBe('test');
  });

  it('updateNodeData with non-existent id does nothing', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().updateNodeData('non-existent', { label: 'Nope' });

    expect(useCanvasStore.getState().nodes[0]?.data.label).toBe('Test');
  });

  // ---- updateEdge ----

  it('updateEdge patches edge properties', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().addNode(makeNode('n2'));
    useCanvasStore.getState().addEdge({
      id: 'e1',
      source: 'n1',
      sourceHandle: 'n1-output-out',
      target: 'n2',
      targetHandle: 'n2-input-in',
      validated: false,
      validationLevel: 'ok',
    });

    useCanvasStore.getState().updateEdge('e1', { validated: true, validationLevel: 'warning' });

    const edge = useCanvasStore.getState().edges[0];
    expect(edge?.validated).toBe(true);
    expect(edge?.validationLevel).toBe('warning');
    // Unpatched fields remain
    expect(edge?.source).toBe('n1');
  });

  it('updateEdge with non-existent id does nothing', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().addNode(makeNode('n2'));
    useCanvasStore.getState().addEdge({
      id: 'e1',
      source: 'n1',
      sourceHandle: 'n1-output-out',
      target: 'n2',
      targetHandle: 'n2-input-in',
      validated: false,
      validationLevel: 'ok',
    });

    useCanvasStore.getState().updateEdge('non-existent', { validated: true });

    expect(useCanvasStore.getState().edges[0]?.validated).toBe(false);
  });

  // ---- clearCache ----

  it('clearCache empties cachedNodes without affecting graph nodes', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().addNode(makeNode('n2'));
    useCanvasStore.getState().cacheNode('n1');
    expect(useCanvasStore.getState().cachedNodes).toHaveLength(1);
    expect(useCanvasStore.getState().nodes).toHaveLength(1);

    useCanvasStore.getState().clearCache();

    expect(useCanvasStore.getState().cachedNodes).toHaveLength(0);
    expect(useCanvasStore.getState().nodes).toHaveLength(1);
    expect(useCanvasStore.getState().nodes[0]?.id).toBe('n2');
  });

  it('clearCache on already empty cache is a no-op', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().clearCache();

    expect(useCanvasStore.getState().cachedNodes).toHaveLength(0);
    expect(useCanvasStore.getState().nodes).toHaveLength(1);
  });
});
