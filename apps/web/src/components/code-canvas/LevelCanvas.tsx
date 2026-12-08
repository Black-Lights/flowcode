import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  useNodesState,
  useReactFlow,
} from '@xyflow/react';
import type { EdgeTypes, NodeChange, NodeTypes } from '@xyflow/react';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import '@xyflow/react/dist/style.css';

import type { LevelPosition } from '@flowcode/types';

import { NODE_KIND_STYLE } from '../../lib/code-node-style';
import {
  CODE_BLOCK_NODE_TYPE,
  LIFTED_EDGE_TYPE,
  toFlowEdges,
  toFlowNodes,
} from '../../lib/level-to-flow';
import type { CodeBlockFlowNode } from '../../lib/level-to-flow';
import { dispatchCanvas, useCodeCanvas } from '../../stores/code-canvas-runtime';
import { LOAD_STATE } from '../../stores/code-canvas-store';

import { CodeBlockNode } from './CodeBlockNode';
import { EdgeLegend } from './EdgeLegend';
import { LiftedEdgeView } from './LiftedEdgeView';

const nodeTypes: NodeTypes = { [CODE_BLOCK_NODE_TYPE]: CodeBlockNode };
const edgeTypes: EdgeTypes = { [LIFTED_EDGE_TYPE]: LiftedEdgeView };

/** Zoom limits: far enough out to see a level of several hundred blocks. */
const MIN_ZOOM = 0.03;
const MAX_ZOOM = 2;

/**
 * The canvas for one level: the children of the open container as blocks, with the lifted
 * edges between them. Double-click descends, dragging saves the level's layout, and a
 * click selects a block for the side panel.
 */
export const LevelCanvas = () => {
  const level = useCodeCanvas((state) => state.level);
  const positions = useCodeCanvas((state) => state.positions);
  const selectedId = useCodeCanvas((state) => state.selectedId);
  const levelLoad = useCodeCanvas((state) => state.levelLoad);
  const levelError = useCodeCanvas((state) => state.levelError);

  const derived = useMemo(
    () => (level ? toFlowNodes(level, positions, selectedId) : []),
    [level, positions, selectedId],
  );
  const edges = useMemo(() => (level ? toFlowEdges(level) : []), [level]);

  const [nodes, setNodes, onNodesChange] = useNodesState<CodeBlockFlowNode>([]);
  const { fitView } = useReactFlow();
  const fitted = useRef<string | null>(null);
  const levelId = level?.container.id ?? null;
  useEffect(() => {
    setNodes(derived);
    // Fit the view once per level. React Flow holds the request until the new blocks
    // are in place, so it can be asked for together with them.
    if (levelId !== null && fitted.current !== levelId && derived.length > 0) {
      fitted.current = levelId;
      void fitView({ padding: 0.15, maxZoom: 1.1, duration: 150 });
    }
  }, [derived, setNodes, levelId, fitView]);
  // React Flow drops a pending fit when it unmounts, which React's StrictMode does once
  // on purpose in development. Forget the level then, so the next mount asks again.
  useEffect(
    () => () => {
      fitted.current = null;
    },
    [],
  );

  // Selection belongs to the store, so React Flow's own selection changes are dropped.
  const handleNodesChange = useCallback(
    (changes: NodeChange<CodeBlockFlowNode>[]) => {
      onNodesChange(changes.filter((change) => change.type !== 'select'));
    },
    [onNodesChange],
  );

  const handleDragStop = useCallback(
    (_event: unknown, _node: CodeBlockFlowNode, dragged: CodeBlockFlowNode[]) => {
      if (levelId === null) return;
      // The first drag pins the whole level: every block is saved where it is now.
      const next: Record<string, LevelPosition> = {};
      for (const node of nodes) next[node.id] = { x: node.position.x, y: node.position.y };
      for (const node of dragged) next[node.id] = { x: node.position.x, y: node.position.y };
      const moved = Object.entries(next).some(([id, position]) => {
        const before = positions[id];
        return !before || before.x !== position.x || before.y !== position.y;
      });
      if (moved) dispatchCanvas({ type: 'set-positions', levelId, positions: next });
    },
    [levelId, nodes, positions],
  );

  const empty = level !== null && level.blocks.length === 0;

  return (
    <div className="relative h-full w-full bg-canvas">
      <ReactFlow<CodeBlockFlowNode>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={handleNodesChange}
        onNodeClick={(_event, node) => {
          dispatchCanvas({ type: 'select-node', nodeId: node.id });
        }}
        onNodeDoubleClick={(_event, node) => {
          dispatchCanvas({ type: 'open-level', nodeId: node.id });
        }}
        onPaneClick={() => {
          dispatchCanvas({ type: 'select-node', nodeId: null });
        }}
        onNodeDragStop={handleDragStop}
        nodesConnectable={false}
        edgesFocusable={false}
        zoomOnDoubleClick={false}
        deleteKeyCode={null}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        onlyRenderVisibleElements
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="#45475a" />
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          zoomable
          maskColor="rgba(24, 24, 37, 0.7)"
          nodeColor={(node) =>
            NODE_KIND_STYLE[(node as CodeBlockFlowNode).data.block.node.kind].color
          }
        />
        <Panel position="top-left">
          <EdgeLegend />
        </Panel>
      </ReactFlow>

      {empty && levelLoad !== LOAD_STATE.LOADING && (
        <Overlay>
          <p className="text-secondary">
            Nothing is defined inside{' '}
            <span className="font-mono text-primary">{level.container.label}</span>.
          </p>
          <p className="mt-1 text-tertiary">Its code is in the panel on the right.</p>
        </Overlay>
      )}
      {levelLoad === LOAD_STATE.LOADING && (
        <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-md border border-default bg-surface-secondary px-3 py-1 text-xs text-secondary">
          Loading level…
        </div>
      )}
      {levelLoad === LOAD_STATE.ERROR && (
        <div className="absolute left-1/2 top-3 max-w-lg -translate-x-1/2 rounded-md border border-danger bg-surface-secondary px-3 py-1.5 text-xs text-danger">
          {levelError ?? 'The level could not be loaded'}
        </div>
      )}
    </div>
  );
};

const Overlay = ({ children }: { readonly children: React.ReactNode }) => (
  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-sm">
    {children}
  </div>
);
