import {
  Background,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  SelectionMode,
  applyEdgeChanges,
  applyNodeChanges,
  useReactFlow,
  useViewport,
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

import { apiPost } from '../../lib/api-client';
import { useCanvasStore } from '../../stores/canvas-store';
import { useHistoryStore } from '../../stores/history-store';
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
 * a nudged position that resolves all collisions.
 *
 * Strategy: for each overlapping node, generate 4 candidate positions
 * (push right / left / below / above that node).  Sort by distance from
 * the original drop point and pick the nearest candidate that is free of
 * ALL overlaps.  Falls back to below every node if no candidate works.
 * Snaps result to the 16 px grid.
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
  const startX = draggedNode.position.x;
  const startY = draggedNode.position.y;

  /** Returns true if a rectangle at (x, y) overlaps any other node. */
  const hasOverlap = (x: number, y: number): boolean =>
    allNodes.some((other) => {
      if (other.id === draggedNode.id) return false;
      const ow = other.measured?.width ?? 200;
      const oh = other.measured?.height ?? 100;
      return (
        x < other.position.x + ow + padding &&
        x + dw + padding > other.position.x &&
        y < other.position.y + oh + padding &&
        y + dh + padding > other.position.y
      );
    });

  // No collision — nothing to do
  if (!hasOverlap(startX, startY)) return null;

  // Build candidate positions: for every overlapping node, try 4 directions
  const candidates: Array<{ x: number; y: number; dist: number }> = [];

  for (const other of allNodes) {
    if (other.id === draggedNode.id) continue;

    const ow = other.measured?.width ?? 200;
    const oh = other.measured?.height ?? 100;
    const ox = other.position.x;
    const oy = other.position.y;

    // Skip nodes that don't overlap
    if (
      startX >= ox + ow + padding ||
      startX + dw + padding <= ox ||
      startY >= oy + oh + padding ||
      startY + dh + padding <= oy
    ) {
      continue;
    }

    const rightX = ox + ow + padding;
    const leftX = ox - dw - padding;
    const belowY = oy + oh + padding;
    const aboveY = oy - dh - padding;

    candidates.push(
      { x: rightX, y: startY, dist: Math.abs(rightX - startX) },
      { x: leftX, y: startY, dist: Math.abs(leftX - startX) },
      { x: startX, y: belowY, dist: Math.abs(belowY - startY) },
      { x: startX, y: aboveY, dist: Math.abs(aboveY - startY) },
    );
  }

  // Nearest candidate first
  candidates.sort((a, b) => a.dist - b.dist);

  for (const c of candidates) {
    if (!hasOverlap(c.x, c.y)) {
      return { x: Math.round(c.x / 16) * 16, y: Math.round(c.y / 16) * 16 };
    }
  }

  // Fallback: place below all nodes
  let maxBottom = startY;
  for (const other of allNodes) {
    if (other.id === draggedNode.id) continue;
    const oh = other.measured?.height ?? 100;
    const bottom = other.position.y + oh + padding;
    if (bottom > maxBottom) maxBottom = bottom;
  }
  return { x: Math.round(startX / 16) * 16, y: Math.round(maxBottom / 16) * 16 };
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
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);
  const selectNodes = useCanvasStore((s) => s.selectNodes);
  const clearSelection = useCanvasStore((s) => s.clearSelection);
  const restoreNode = useCanvasStore((s) => s.restoreNode);
  const addToast = useUiStore((s) => s.addToast);
  const canvasLocked = useUiStore((s) => s.canvasLocked);
  const toggleCanvasLock = useUiStore((s) => s.toggleCanvasLock);
  const pushSnapshot = useHistoryStore((s) => s.pushSnapshot);
  const { screenToFlowPosition, getNodes } = useReactFlow();
  const { zoom } = useViewport();

  /** Capture current canvas state as a history snapshot (call before mutations). */
  const snapshot = useCallback(() => {
    const { nodes, edges, cachedNodes } = useCanvasStore.getState();
    pushSnapshot({
      nodes: structuredClone(nodes),
      edges: structuredClone(edges),
      cachedNodes: structuredClone(cachedNodes),
      timestamp: Date.now(),
    });
  }, [pushSnapshot]);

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
    // Preserve React Flow's `selected` state so that property edits
    // (which update store nodes) don't accidentally deselect the node.
    setRfNodes((prev) => {
      const selectedSet = new Set(prev.filter((n) => n.selected).map((n) => n.id));
      return toRfNodes(storeNodes).map((n) => ({
        ...n,
        selected: selectedSet.has(n.id),
      }));
    });
  }, [storeNodes]);

  useEffect(() => {
    setRfEdges(toRfEdges(storeEdges, storeNodes));
  }, [storeEdges, storeNodes]);

  // ---- AI enrichment for dynamic PyPI blocks ----
  const enrichNodeWithAI = useCallback(
    async (nodeId: string, moduleName: string, moduleVersion: string) => {
      try {
        const result = await apiPost<{
          ports?: FlowNodeData['ports'];
          description?: string;
          confidence?: number;
        }>('/api/v1/ai/generate-block', {
          moduleName,
          moduleVersion,
        });

        // Only update if AI returned valid ports
        if (!Array.isArray(result.ports) || result.ports.length === 0) {
          throw new Error('AI returned no ports');
        }

        updateNodeData(nodeId, {
          ports: result.ports,
          description: result.description ?? moduleName,
          aiGenerated: true,
        });

        const confidencePct = String(Math.round((result.confidence ?? 0) * 100));
        addToast({
          type: 'success',
          message: `AI generated ports for ${moduleName} (${confidencePct}% confidence)`,
          durationMs: 4000,
        });
      } catch {
        // Graceful fallback — keep generic stub, notify user
        addToast({
          type: 'info',
          message: `AI unavailable — ${moduleName} placed with generic ports. Configure an AI provider for auto-generated ports.`,
          durationMs: 5000,
        });
      }
    },
    [updateNodeData, addToast],
  );

  // ---- Connection-in-progress state for snap-to-valid-ports ----
  const [connectingFrom, setConnectingFrom] = useState<{
    nodeId: string;
    portId: string;
    portType: PortDataType;
    direction: PortDirection;
  } | null>(null);

  // ---- RF change handlers ----
  const handleNodesChange = useCallback(
    (changes: NodeChange[]) => {
      setRfNodes((nds) => {
        const updated = applyNodeChanges(changes, nds);

        // Sync RF selection changes (Shift+Click, drag-select) back to the store
        const hasSelectionChange = changes.some((c) => c.type === 'select');
        if (hasSelectionChange) {
          const selectedIds = updated.filter((n) => n.selected).map((n) => n.id);
          selectNodes(selectedIds);
        }

        return updated;
      });
    },
    [selectNodes],
  );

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

  // ---- Capture positions before drag starts (for undo) ----
  const handleNodeDragStart = useCallback(() => {
    snapshot();
  }, [snapshot]);

  // ---- Sync drag-end position back to store ----
  const handleNodeDragStop = useCallback(
    (_event: React.MouseEvent, _node: Node, nodes: Node[]) => {
      const allCurrentNodes = getNodes();

      // Sync ALL dragged nodes (supports multi-select drag)
      for (const draggedNode of nodes) {
        const nudgedPosition = resolveNodeOverlap(draggedNode, allCurrentNodes);
        const finalPosition = nudgedPosition ?? draggedNode.position;

        if (nudgedPosition) {
          setRfNodes((nds) =>
            nds.map((n) => (n.id === draggedNode.id ? { ...n, position: finalPosition } : n)),
          );
        }

        skipNextNodeSync.current = true;
        updateNode(draggedNode.id, { position: finalPosition });
      }
    },
    [updateNode, getNodes, snapshot],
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

      // Resolve overlap with existing nodes before placing
      const existingNodes = getNodes();
      const candidateNode = {
        id: nodeId,
        position,
        measured: { width: 200, height: 120 },
      } as Node;
      const nudgedPosition = resolveNodeOverlap(candidateNode, existingNodes);

      snapshot();
      addNode({ id: nodeId, type: 'block', position: nudgedPosition ?? position, data });

      // --- AI enrichment for dynamic PyPI modules ---
      const pypiMeta = event.dataTransfer.getData('application/flowcode-pypi');
      if (pypiMeta) {
        const { name, version } = JSON.parse(pypiMeta) as { name: string; version: string };
        void enrichNodeWithAI(nodeId, name, version);
      }
    },
    [addNode, restoreNode, screenToFlowPosition, getNodes, snapshot, enrichNodeWithAI],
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

        snapshot();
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
    [addEdge, addToast, storeNodes, storeEdges, snapshot],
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
        onNodeDragStart={handleNodeDragStart}
        onNodeDragStop={handleNodeDragStop}
        onConnect={handleConnect}
        onConnectStart={handleConnectStart}
        onConnectEnd={handleConnectEnd}
        onSelectionChange={handleSelectionChange}
        nodesDraggable={!canvasLocked}
        nodesConnectable={!canvasLocked}
        elementsSelectable={!canvasLocked}
        multiSelectionKeyCode="Shift"
        selectionOnDrag={false}
        selectionMode={SelectionMode.Partial}
        deleteKeyCode="Delete"
        fitView
        snapToGrid
        snapGrid={[16, 16]}
      >
        <Background gap={16} size={1} />
        <Controls />
        <MiniMap />
        <Panel position="bottom-center">
          <div className="flex items-center gap-2 rounded-md border border-default bg-surface px-2 py-1 shadow-sm">
            <span className="text-xs text-secondary">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={toggleCanvasLock}
              className={`rounded px-1.5 py-0.5 text-xs ${
                canvasLocked
                  ? 'bg-warning/20 text-warning'
                  : 'bg-surface-secondary text-tertiary hover:text-secondary'
              }`}
              title={canvasLocked ? 'Unlock canvas' : 'Lock canvas'}
            >
              {canvasLocked ? '🔒' : '🔓'}
            </button>
          </div>
        </Panel>
      </ReactFlow>
    </div>
  );
};
