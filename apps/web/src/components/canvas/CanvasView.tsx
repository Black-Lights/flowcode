import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  type Connection,
  type Node,
  type Edge,
} from '@xyflow/react';
import { useCallback } from 'react';
import '@xyflow/react/dist/style.css';

import type { FlowNodeData, ModuleDefinition } from '@flowcode/types';
import { createNodeId, createEdgeId } from '@flowcode/types';

import { useCanvasStore } from '../../stores/canvas-store';

import { nodeTypes } from './node-types';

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
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const addNode = useCanvasStore((s) => s.addNode);
  const addEdge = useCanvasStore((s) => s.addEdge);
  const selectNodes = useCanvasStore((s) => s.selectNodes);
  const clearSelection = useCanvasStore((s) => s.clearSelection);
  const restoreNode = useCanvasStore((s) => s.restoreNode);

  // ---- React Flow needs plain objects, not our branded types ----
  const rfNodes = nodes.map((n) => ({
    id: n.id,
    type: n.type,
    position: n.position,
    data: { ...n.data } as Record<string, unknown>,
    selected: false,
  }));

  const rfEdges: Edge[] = edges.map((e) => ({
    id: e.id,
    source: e.source,
    sourceHandle: e.sourceHandle,
    target: e.target,
    targetHandle: e.targetHandle,
    type: 'smoothstep',
  }));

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

      // Calculate canvas-relative position
      const bounds = (event.currentTarget as HTMLDivElement).getBoundingClientRect();
      const position = {
        x: event.clientX - bounds.left,
        y: event.clientY - bounds.top,
      };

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
    [addNode, restoreNode],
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
