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

import { findPortByHandle, validateConnectionByHandles } from '@flowcode/graph-engine';
import type { FlowNodeData, ModuleDefinition, PortDataType, PortDirection } from '@flowcode/types';
import { createEdgeId, createNodeId } from '@flowcode/types';

import { useCanvasStore } from '../../stores/canvas-store';

import { edgeTypes } from './edge-types';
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
    type: 'custom',
    data: {
      validationLevel: e.validationLevel,
    },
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

  // ---- Connection-in-progress state for snap-to-valid-ports ----
  const [connectingFrom, setConnectingFrom] = useState<{
    nodeId: string;
    portId: string;
    portType: PortDataType;
    direction: PortDirection;
  } | null>(null);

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

  // ---- Connection handler with validation ----
  const handleConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      if (!connection.sourceHandle || !connection.targetHandle) return;

      // Validate the connection using graph-engine
      try {
        const result = validateConnectionByHandles(
          connection.sourceHandle,
          connection.targetHandle,
          storeNodes,
          storeEdges,
        );

        if (!result.valid) {
          // Connection rejected — error level
          // TODO: show toast notification (Phase 1B)
          return;
        }

        const edgeId = createEdgeId(
          connection.source,
          connection.sourceHandle,
          connection.target,
          connection.targetHandle,
        );

        skipNextEdgeSync.current = true;
        addEdge({
          id: edgeId,
          source: connection.source,
          sourceHandle: connection.sourceHandle,
          target: connection.target,
          targetHandle: connection.targetHandle,
          validated: true,
          validationLevel: result.level,
        });
      } catch {
        // Handle parsing errors gracefully — reject the connection
        // TODO: show toast notification (Phase 1B)
      }
    },
    [addEdge, storeNodes, storeEdges],
  );

  // ---- Connection start/end for snap-to-valid-ports ----
  const handleConnectStart = useCallback(
    (
      _event: MouseEvent | TouchEvent,
      params: { nodeId: string | null; handleId: string | null },
    ) => {
      if (!params.nodeId || !params.handleId) return;

      const portInfo = findPortByHandle(params.handleId, storeNodes);
      if (!portInfo) return;

      setConnectingFrom({
        nodeId: params.nodeId,
        portId: portInfo.port.id,
        portType: portInfo.port.dataType,
        direction: portInfo.port.direction,
      });
    },
    [storeNodes],
  );

  const handleConnectEnd = useCallback(() => {
    setConnectingFrom(null);
  }, []);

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
    <div
      className={`h-full w-full ${className}`}
      data-connecting={connectingFrom ? 'true' : undefined}
      data-connecting-type={connectingFrom?.portType}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
    >
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onNodeDragStop={handleNodeDragStop}
        onConnect={handleConnect}
        onConnectStart={handleConnectStart}
        onConnectEnd={handleConnectEnd}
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
