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
import type {
  FlowEdge,
  FlowNode,
  FlowNodeData,
  ModuleDefinition,
  PortDataType,
  PortDirection,
} from '@flowcode/types';
import { createEdgeId, createNodeId } from '@flowcode/types';

import { useCanvasStore } from '../../stores/canvas-store';
import { useUiStore } from '../../stores/ui-store';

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

const toRfEdges = (edges: FlowEdge[], nodes: FlowNode[]): Edge[] =>
  edges.map((e) => {
    const sourceInfo = findPortByHandle(e.sourceHandle, nodes);
    const targetInfo = findPortByHandle(e.targetHandle, nodes);
    return {
      id: e.id,
      source: e.source,
      sourceHandle: e.sourceHandle,
      target: e.target,
      targetHandle: e.targetHandle,
      type: 'custom',
      data: {
        sourcePortType: sourceInfo?.port.dataType ?? 'any',
        validationLevel: e.validationLevel,
        sourcePortLabel: sourceInfo?.port.label,
        targetPortLabel: targetInfo?.port.label,
      },
    };
  });

// ============================================================
//  Overlap Resolution
// ============================================================

/**
 * Checks whether the dragged node overlaps any other node and returns
 * a nudged position that resolves the collision via minimum-displacement
 * push.  Snaps the final position to the 16 px grid.
 *
 * @returns A new {x,y} if overlap was detected, or null if the node is clear.
 */
const resolveNodeOverlap = (
  draggedNode: Node,
  allNodes: Node[],
  padding = 16,
): { x: number; y: number } | null => {
  const dw = draggedNode.measured?.width ?? 200;
  const dh = draggedNode.measured?.height ?? 100;
  let dx = draggedNode.position.x;
  let dy = draggedNode.position.y;
  let moved = false;

  for (let iter = 0; iter < 5; iter++) {
    let overlapping = false;

    for (const other of allNodes) {
      if (other.id === draggedNode.id) continue;

      const ow = other.measured?.width ?? 200;
      const oh = other.measured?.height ?? 100;
      const ox = other.position.x;
      const oy = other.position.y;

      // AABB overlap test
      if (dx < ox + ow && dx + dw > ox && dy < oy + oh && dy + dh > oy) {
        overlapping = true;
        moved = true;

        const pushRight = ox + ow + padding - dx;
        const pushLeft = dx + dw + padding - ox;
        const pushDown = oy + oh + padding - dy;
        const pushUp = dy + dh + padding - oy;

        const min = Math.min(pushRight, pushLeft, pushDown, pushUp);

        if (min === pushRight) dx += pushRight;
        else if (min === pushLeft) dx -= pushLeft;
        else if (min === pushDown) dy += pushDown;
        else dy -= pushUp;

        break; // restart overlap check after nudging
      }
    }

    if (!overlapping) break;
  }

  if (moved) {
    return { x: Math.round(dx / 16) * 16, y: Math.round(dy / 16) * 16 };
  }
  return null;
};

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
  const removeEdge = useCanvasStore((s) => s.removeEdge);
  const updateNode = useCanvasStore((s) => s.updateNode);
  const selectNodes = useCanvasStore((s) => s.selectNodes);
  const clearSelection = useCanvasStore((s) => s.clearSelection);
  const restoreNode = useCanvasStore((s) => s.restoreNode);
  const addToast = useUiStore((s) => s.addToast);
  const { screenToFlowPosition, getNodes } = useReactFlow();

  // ---- Local RF state — React Flow needs mutable control ----
  const [rfNodes, setRfNodes] = useState<Node[]>(() => toRfNodes(storeNodes));
  const [rfEdges, setRfEdges] = useState<Edge[]>(() => toRfEdges(storeEdges, storeNodes));

  // Track whether the latest store change was caused by us (drag-stop sync)
  // to avoid a redundant rfNodes rebuild.
  const skipNextNodeSync = useRef(false);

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
    setRfEdges(toRfEdges(storeEdges, storeNodes));
  }, [storeEdges, storeNodes]);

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

  const handleEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      // Sync removals (keyboard Delete, etc.) back to the Zustand store
      for (const change of changes) {
        if (change.type === 'remove') {
          removeEdge(change.id);
        }
      }
      setRfEdges((eds) => applyEdgeChanges(changes, eds));
    },
    [removeEdge],
  );

  // ---- Sync drag-end position back to store ----
  const handleNodeDragStop = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      const allNodes = getNodes();
      const nudgedPosition = resolveNodeOverlap(node, allNodes);
      const finalPosition = nudgedPosition ?? node.position;

      if (nudgedPosition) {
        // Snap the local RF state to the nudged position immediately
        setRfNodes((nds) =>
          nds.map((n) => (n.id === node.id ? { ...n, position: finalPosition } : n)),
        );
      }

      skipNextNodeSync.current = true;
      updateNode(node.id, { position: finalPosition });
    },
    [updateNode, getNodes],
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
        parameters: mod.defaultParameters ?? [],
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
          addToast({ type: 'error', message: result.message, durationMs: 4000 });
          return;
        }

        const edgeId = createEdgeId(
          connection.source,
          result.sourcePort.id,
          connection.target,
          result.targetPort.id,
        );

        addEdge({
          id: edgeId,
          source: connection.source,
          sourceHandle: connection.sourceHandle,
          target: connection.target,
          targetHandle: connection.targetHandle,
          validated: true,
          validationLevel: result.level,
        });

        // Show warning toast for non-ok connections
        if (result.level === 'warning') {
          addToast({ type: 'warning', message: result.message, durationMs: 3000 });
        }
      } catch {
        addToast({ type: 'error', message: 'Failed to validate connection', durationMs: 4000 });
      }
    },
    [addEdge, addToast, storeNodes, storeEdges],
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
        deleteKeyCode="Delete"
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
