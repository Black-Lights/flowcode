import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  applyEdgeChanges,
  applyNodeChanges,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { FlowNodeData, ModuleDefinition } from '@flowcode/types';
import { createEdgeId, createNodeId } from '@flowcode/types';

import { useCanvasStore } from '../../stores/canvas-store';

import { nodeTypes } from './node-types';

// ============================================================
//  Helpers — convert store types ↔ React Flow types
// ============================================================

const toRfNodes = (nodes: ReturnType<typeof useCanvasStore.getState>['nodes']): Node[] =>
  nodes.map((n) => ({
    id: n.id,
    type: n.type,
    position: n.position,
    data: { ...n.data } as Record<string, unknown>,
  }));

const toRfEdges = (edges: ReturnType<typeof useCanvasStore.getState>['edges']): Edge[] =>
  edges.map((e) => ({
    id: e.id,
    source: e.source,
    sourceHandle: e.sourceHandle,
    target: e.target,
    targetHandle: e.targetHandle,
    type: 'smoothstep',
  }));

// ============================================================
//  Props
// ============================================================

interface CanvasViewProps {
  className?: string;
}

// ============================================================
//  CanvasView — wraps React Flow with store bindings
// ============================================================

export const CanvasView = ({ className = '' }: CanvasViewProps) => {
  const storeNodes = useCanvasStore((s) => s.nodes);
  const storeEdges = useCanvasStore((s) => s.edges);
  const addNode = useCanvasStore((s) => s.addNode);
  const addEdge = useCanvasStore((s) => s.addEdge);
  const updateNode = useCanvasStore((s) => s.updateNode);
  const selectNodes = useCanvasStore((s) => s.selectNodes);
  const clearSelection = useCanvasStore((s) => s.clearSelection);
  const restoreNode = useCanvasStore((s) => s.restoreNode);
  const { screenToFlowPosition } = useReactFlow();

  // ---- Local RF state — React Flow needs mutable control ----
  const [rfNodes, setRfNodes] = useState<Node[]>(() => toRfNodes(storeNodes));
  const [rfEdges, setRfEdges] = useState<Edge[]>(() => toRfEdges(storeEdges));

  // Track whether the latest store change was caused by us (drag-stop sync)
  // to avoid a redundant rfNodes rebuild.
  const skipNextNodeSync = useRef(false);
  const skipNextEdgeSync = useRef(false);

  // ---- Sync store → RF when store changes externally ----
  // (add/remove node, cache, restore, resetGraph, etc.)
  useEffect(() => {
    if (skipNextNodeSync.current) {
      skipNextNodeSync.current = false;
      return;
    }
    setRfNodes(toRfNodes(storeNodes));
  }, [storeNodes]);

  useEffect(() => {
    if (skipNextEdgeSync.current) {
      skipNextEdgeSync.current = false;
      return;
    }
    setRfEdges(toRfEdges(storeEdges));
  }, [storeEdges]);

  // ---- RF change handlers ----
  const handleNodesChange = useCallback((changes: NodeChange[]) => {
    setRfNodes((nds) => applyNodeChanges(changes, nds));
  }, []);

  const handleEdgesChange = useCallback((changes: EdgeChange[]) => {
    setRfEdges((eds) => applyEdgeChanges(changes, eds));
  }, []);

  // ---- Sync drag-end position back to store ----
  const handleNodeDragStop = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      skipNextNodeSync.current = true;
      updateNode(node.id, { position: node.position });
    },
    [updateNode],
  );

  // ---- Drop handler: module from sidebar or restore from cache ----
  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();

      // --- Restore from cache tray ---
      const restoreId = event.dataTransfer.getData('application/flowcode-restore');
      if (restoreId) {
        restoreNode(restoreId);
        return;
      }

      // --- New module from sidebar ---
      const moduleData = event.dataTransfer.getData('application/flowcode-module');
      if (!moduleData) return;

      const parsed: unknown = JSON.parse(moduleData);
      const mod = parsed as ModuleDefinition;

      // Convert screen coordinates to flow coordinates (accounts for pan & zoom)
      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      const nodeId = createNodeId();

      const data: FlowNodeData = {
        moduleName: mod.name,
        label: mod.displayName,
        description: mod.description,
        category: mod.category,
        ports: mod.defaultPorts,
        parameters: [],
        aiGenerated: false,
        cached: false,
      };

      addNode({ id: nodeId, type: 'block', position, data });
    },
    [addNode, restoreNode, screenToFlowPosition],
  );

  const handleDragOver = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  // ---- Connection handler ----
  const handleConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      if (!connection.sourceHandle || !connection.targetHandle) return;

      const edgeId = createEdgeId(
        connection.source,
        connection.sourceHandle,
        connection.target,
        connection.targetHandle,
      );

      addEdge({
        id: edgeId,
        source: connection.source,
        sourceHandle: connection.sourceHandle,
        target: connection.target,
        targetHandle: connection.targetHandle,
        validated: false,
        validationLevel: 'ok',
      });
    },
    [addEdge],
  );

  // ---- Selection handling ----
  const handleSelectionChange = useCallback(
    ({ nodes: selectedNodes }: { nodes: Node[] }) => {
      if (selectedNodes.length > 0) {
        selectNodes(selectedNodes.map((n) => n.id));
      } else {
        clearSelection();
      }
    },
    [selectNodes, clearSelection],
  );

  return (
    <div className={`h-full w-full ${className}`} onDrop={handleDrop} onDragOver={handleDragOver}>
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onNodeDragStop={handleNodeDragStop}
        onConnect={handleConnect}
        onSelectionChange={handleSelectionChange}
        fitView
        snapToGrid
        snapGrid={[16, 16]}
      >
        <Background gap={16} size={1} />
        <Controls />
        <MiniMap />
      </ReactFlow>
    </div>
  );
};
