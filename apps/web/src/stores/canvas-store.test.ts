import { beforeEach, describe, expect, it } from 'vitest';

import type { FlowEdge, FlowNode } from '@flowcode/types';

import { useCanvasStore } from './canvas-store';
import { useHistoryStore } from './history-store';

const makeNode = (id: string, x = 0, y = 0): FlowNode => ({
  id,
  type: 'block',
  position: { x, y },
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

const makeEdge = (id: string, source: string, target: string): FlowEdge => ({
  id,
  source,
  sourceHandle: `${source}-output-out`,
  target,
  targetHandle: `${target}-input-in`,
  validated: false,
  validationLevel: 'ok',
});

describe('canvas-store', () => {
  beforeEach(() => {
    useCanvasStore.getState().resetGraph();
    useHistoryStore.getState().clearHistory();
  });

  // ---- addNode ----

  it('addNode adds a node', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    expect(useCanvasStore.getState().nodes).toHaveLength(1);
    expect(useCanvasStore.getState().nodes[0]?.id).toBe('n1');
  });

  it('addNode preserves existing nodes', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().addNode(makeNode('n2'));
    expect(useCanvasStore.getState().nodes).toHaveLength(2);
  });

  // ---- removeNode ----

  it('removeNode removes the node and its connected edges', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().addNode(makeNode('n2'));
    useCanvasStore.getState().addEdge(makeEdge('e1', 'n1', 'n2'));
    useCanvasStore.getState().removeNode('n1');

    expect(useCanvasStore.getState().nodes).toHaveLength(1);
    expect(useCanvasStore.getState().nodes[0]?.id).toBe('n2');
    expect(useCanvasStore.getState().edges).toHaveLength(0);
  });

  it('removeNode clears node from selectedNodeIds', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().selectNodes(['n1']);
    useCanvasStore.getState().removeNode('n1');

    expect(useCanvasStore.getState().selectedNodeIds).toHaveLength(0);
  });

  it('removeNode with non-existent id does nothing', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().removeNode('non-existent');

    expect(useCanvasStore.getState().nodes).toHaveLength(1);
  });

  // ---- updateNode ----

  it('updateNode patches node position', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().updateNode('n1', { position: { x: 100, y: 200 } });

    expect(useCanvasStore.getState().nodes[0]?.position).toEqual({ x: 100, y: 200 });
  });

  it('updateNode with non-existent id does nothing', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().updateNode('non-existent', { position: { x: 999, y: 999 } });

    expect(useCanvasStore.getState().nodes[0]?.position).toEqual({ x: 0, y: 0 });
  });

  // ---- cacheNode ----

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
    useCanvasStore.getState().addEdge(makeEdge('e1', 'n1', 'n2'));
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

  it('restoreNode with non-existent id does nothing', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().restoreNode('non-existent');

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

  // ---- addEdge / removeEdge / updateEdge ----

  it('addEdge adds an edge', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().addNode(makeNode('n2'));
    useCanvasStore.getState().addEdge(makeEdge('e1', 'n1', 'n2'));

    expect(useCanvasStore.getState().edges).toHaveLength(1);
    expect(useCanvasStore.getState().edges[0]?.id).toBe('e1');
  });

  it('removeEdge removes only the specified edge', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().addNode(makeNode('n2'));
    useCanvasStore.getState().addNode(makeNode('n3'));
    useCanvasStore.getState().addEdge(makeEdge('e1', 'n1', 'n2'));
    useCanvasStore.getState().addEdge(makeEdge('e2', 'n2', 'n3'));

    useCanvasStore.getState().removeEdge('e1');

    expect(useCanvasStore.getState().edges).toHaveLength(1);
    expect(useCanvasStore.getState().edges[0]?.id).toBe('e2');
  });

  it('updateEdge patches edge properties', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().addNode(makeNode('n2'));
    useCanvasStore.getState().addEdge(makeEdge('e1', 'n1', 'n2'));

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
    useCanvasStore.getState().addEdge(makeEdge('e1', 'n1', 'n2'));

    useCanvasStore.getState().updateEdge('non-existent', { validated: true });

    expect(useCanvasStore.getState().edges[0]?.validated).toBe(false);
  });

  // ---- selectNodes / clearSelection ----

  it('selectNodes updates selectedNodeIds', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().addNode(makeNode('n2'));
    useCanvasStore.getState().selectNodes(['n1', 'n2']);

    expect(useCanvasStore.getState().selectedNodeIds).toEqual(['n1', 'n2']);
  });

  it('selectNodes replaces previous selection', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().addNode(makeNode('n2'));
    useCanvasStore.getState().selectNodes(['n1']);
    useCanvasStore.getState().selectNodes(['n2']);

    expect(useCanvasStore.getState().selectedNodeIds).toEqual(['n2']);
  });

  it('clearSelection empties selectedNodeIds', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().selectNodes(['n1']);
    useCanvasStore.getState().clearSelection();

    expect(useCanvasStore.getState().selectedNodeIds).toHaveLength(0);
  });

  // ---- duplicateNode ----

  it('duplicateNode creates a new node with a different id', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().duplicateNode('n1');

    const nodes = useCanvasStore.getState().nodes;
    expect(nodes).toHaveLength(2);
    expect(nodes[1]?.id).not.toBe('n1');
    expect(nodes[1]?.id).toMatch(/^node_/);
  });

  it('duplicateNode offsets position by (50, 50)', () => {
    useCanvasStore.getState().addNode(makeNode('n1', 100, 200));
    useCanvasStore.getState().duplicateNode('n1');

    const dup = useCanvasStore.getState().nodes[1];
    expect(dup?.position).toEqual({ x: 150, y: 250 });
  });

  it('duplicateNode copies data but not edges', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().addNode(makeNode('n2'));
    useCanvasStore.getState().addEdge(makeEdge('e1', 'n1', 'n2'));

    useCanvasStore.getState().duplicateNode('n1');

    // Edge count stays the same — duplicated node has no edges
    expect(useCanvasStore.getState().edges).toHaveLength(1);
    // Data is cloned
    const dup = useCanvasStore.getState().nodes[2];
    expect(dup?.data.moduleName).toBe('test');
    expect(dup?.data.cached).toBe(false);
  });

  it('duplicateNode selects the new node', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().duplicateNode('n1');

    const nodes = useCanvasStore.getState().nodes;
    const selected = useCanvasStore.getState().selectedNodeIds;
    expect(selected).toHaveLength(1);
    expect(selected[0]).toBe(nodes[1]?.id);
  });

  it('duplicateNode with non-existent id does nothing', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().duplicateNode('non-existent');

    expect(useCanvasStore.getState().nodes).toHaveLength(1);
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

  // ---- resetGraph ----

  it('resetGraph clears all state', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));
    useCanvasStore.getState().addNode(makeNode('n2'));
    useCanvasStore.getState().addEdge(makeEdge('e1', 'n1', 'n2'));
    useCanvasStore.getState().selectNodes(['n1']);
    useCanvasStore.getState().cacheNode('n2');

    useCanvasStore.getState().resetGraph();

    const state = useCanvasStore.getState();
    expect(state.nodes).toHaveLength(0);
    expect(state.edges).toHaveLength(0);
    expect(state.selectedNodeIds).toHaveLength(0);
    expect(state.cachedNodes).toHaveLength(0);
  });

  // ---- History store integration ----

  it('pushSnapshot + undo restores previous canvas state', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));

    // Snapshot before mutation
    const { nodes, edges, cachedNodes } = useCanvasStore.getState();
    useHistoryStore.getState().pushSnapshot({
      nodes: structuredClone(nodes),
      edges: structuredClone(edges),
      cachedNodes: structuredClone(cachedNodes),
      timestamp: Date.now(),
    });

    // Mutate
    useCanvasStore.getState().addNode(makeNode('n2'));
    expect(useCanvasStore.getState().nodes).toHaveLength(2);

    // Undo
    const currentState = useCanvasStore.getState();
    const previous = useHistoryStore.getState().undo({
      nodes: structuredClone(currentState.nodes),
      edges: structuredClone(currentState.edges),
      cachedNodes: structuredClone(currentState.cachedNodes),
      timestamp: Date.now(),
    });

    expect(previous).toBeDefined();
    if (previous) {
      useCanvasStore.setState({
        nodes: previous.nodes,
        edges: previous.edges,
        cachedNodes: previous.cachedNodes,
      });
    }

    expect(useCanvasStore.getState().nodes).toHaveLength(1);
    expect(useCanvasStore.getState().nodes[0]?.id).toBe('n1');
  });

  it('redo after undo restores the mutated state', () => {
    useCanvasStore.getState().addNode(makeNode('n1'));

    // Snapshot, then add n2
    const snap1 = useCanvasStore.getState();
    useHistoryStore.getState().pushSnapshot({
      nodes: structuredClone(snap1.nodes),
      edges: structuredClone(snap1.edges),
      cachedNodes: structuredClone(snap1.cachedNodes),
      timestamp: Date.now(),
    });
    useCanvasStore.getState().addNode(makeNode('n2'));

    // Undo
    const snap2 = useCanvasStore.getState();
    const prev = useHistoryStore.getState().undo({
      nodes: structuredClone(snap2.nodes),
      edges: structuredClone(snap2.edges),
      cachedNodes: structuredClone(snap2.cachedNodes),
      timestamp: Date.now(),
    });
    if (prev) {
      useCanvasStore.setState({
        nodes: prev.nodes,
        edges: prev.edges,
        cachedNodes: prev.cachedNodes,
      });
    }
    expect(useCanvasStore.getState().nodes).toHaveLength(1);

    // Redo
    const snap3 = useCanvasStore.getState();
    const next = useHistoryStore.getState().redo({
      nodes: structuredClone(snap3.nodes),
      edges: structuredClone(snap3.edges),
      cachedNodes: structuredClone(snap3.cachedNodes),
      timestamp: Date.now(),
    });
    if (next) {
      useCanvasStore.setState({
        nodes: next.nodes,
        edges: next.edges,
        cachedNodes: next.cachedNodes,
      });
    }
    expect(useCanvasStore.getState().nodes).toHaveLength(2);
  });
});
