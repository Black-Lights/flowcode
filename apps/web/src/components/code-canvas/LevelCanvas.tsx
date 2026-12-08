import {
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  useNodesState,
  useReactFlow,
  useStore,
} from '@xyflow/react';
import type { EdgeTypes, NodeChange, NodeTypes } from '@xyflow/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import '@xyflow/react/dist/style.css';

import type { LevelPosition } from '@flowcode/types';

import { usePersistentState } from '../../hooks/use-persistent-state';
import { filterLevel } from '../../lib/block-filter';
import {
  CODE_BLOCK_NODE_TYPE,
  LIFTED_EDGE_TYPE,
  toFlowEdges,
  toFlowNodes,
} from '../../lib/level-to-flow';
import type { CodeBlockFlowNode } from '../../lib/level-to-flow';
import { dispatchCanvas, useCodeCanvas } from '../../stores/code-canvas-runtime';
import { LOAD_STATE } from '../../stores/code-canvas-store';

import { CanvasLegend } from './CanvasLegend';
import { CodeBlockNode } from './CodeBlockNode';
import { LiftedEdgeView } from './LiftedEdgeView';
import { WireHeads } from './WireHeads';

const nodeTypes: NodeTypes = { [CODE_BLOCK_NODE_TYPE]: CodeBlockNode };
const edgeTypes: EdgeTypes = { [LIFTED_EDGE_TYPE]: LiftedEdgeView };

/** Zoom limits: far enough out to see a level of several hundred blocks. */
const MIN_ZOOM = 0.03;
const MAX_ZOOM = 2;

/** Below this zoom the counts on wires are too small to read and are not drawn. */
const FAR_ZOOM = 0.45;

/**
 * How long the view takes to glide to a newly opened level. The movement shows where the
 * new level sits; it is skipped for people who ask for reduced motion.
 */
const GLIDE_MS = 220;

/** Room kept free around a fitted level, and under it while the legend is open. */
const FIT_MARGIN = '28px';
const FIT_BOTTOM_WITH_LEGEND = '176px';

/**
 * When fitting a whole level would shrink it below this zoom, a block picked from
 * elsewhere (the search box, a link) could not be read or even found: the view goes to
 * that block instead, at a zoom that shows it with its neighbours.
 */
const READABLE_ZOOM = 0.4;
const SELECTED_ZOOM = 0.8;

/** A level this small is all on screen after a fit, so an overview of it adds nothing. */
const OVERVIEW_FROM_BLOCKS = 30;

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

/**
 * The canvas for one level: the children of the open container as blocks, with the lifted
 * edges between them. Double-click descends, dragging saves the level's layout, and a
 * click selects a block for the side panel.
 */
export const LevelCanvas = () => {
  const level = useCodeCanvas((state) => state.level);
  const positions = useCodeCanvas((state) => state.positions);
  const routes = useCodeCanvas((state) => state.routes);
  const selectedId = useCodeCanvas((state) => state.selectedId);
  const levelLoad = useCodeCanvas((state) => state.levelLoad);
  const levelError = useCodeCanvas((state) => state.levelError);
  const filter = useCodeCanvas((state) => state.filter);

  const [legendOpen, setLegendOpen] = usePersistentState('flowcode.legend', false, isBoolean);

  // A route is right only while every block is where the layout put it. Once a drag
  // starts the wires run from block to block until the next layout.
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    setDragging(false);
  }, [routes]);

  const found = useMemo(() => (level ? filterLevel(level, filter) : null), [level, filter]);
  const derived = useMemo(
    () => (level ? toFlowNodes(level, positions, selectedId, found) : []),
    [level, positions, selectedId, found],
  );
  const edges = useMemo(
    () => (level ? toFlowEdges(level, dragging ? {} : routes, found) : []),
    [level, routes, dragging, found],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState<CodeBlockFlowNode>([]);
  const { fitView, getNodesBounds } = useReactFlow();
  const fitted = useRef<string | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const levelId = level?.container.id ?? null;
  const firstBlockId = level?.blocks[0]?.node.id ?? null;
  useEffect(() => {
    setNodes(derived);
  }, [derived, setNodes]);
  // Fit the view once per level. React Flow fits whatever blocks it holds when asked, so
  // the request waits until the blocks it was given are the new level's: this effect runs
  // after React Flow has taken the `nodes` of this render.
  useEffect(() => {
    if (levelId === null || fitted.current === levelId) return;
    if (nodes.length === 0 || nodes[0]?.id !== firstBlockId) return;
    fitted.current = levelId;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bounds = getNodesBounds(nodes);
    const fitZoom = Math.min(
      (frame.current?.clientWidth ?? 0) / Math.max(1, bounds.width),
      (frame.current?.clientHeight ?? 0) / Math.max(1, bounds.height),
    );
    if (selectedId !== null && fitZoom < READABLE_ZOOM) {
      void fitView({
        nodes: [{ id: selectedId }],
        minZoom: SELECTED_ZOOM,
        maxZoom: SELECTED_ZOOM,
        duration: reduced ? 0 : GLIDE_MS,
      });
      return;
    }
    void fitView({
      padding: {
        top: FIT_MARGIN,
        right: FIT_MARGIN,
        left: FIT_MARGIN,
        // An open legend takes the bottom strip, so a fitted level stays clear of it.
        bottom: legendOpen ? FIT_BOTTOM_WITH_LEGEND : FIT_MARGIN,
      },
      maxZoom: 1,
      duration: reduced ? 0 : GLIDE_MS,
    });
    // `selectedId` is read when the level is first shown and left out of the list below:
    // a later click on a block must not move the view.
  }, [nodes, levelId, firstBlockId, fitView, getNodesBounds, legendOpen]);
  // React Flow drops a pending fit when it unmounts, which React's StrictMode does once
  // on purpose in development. Forget the level then, so the next mount asks again.
  useEffect(
    () => () => {
      fitted.current = null;
    },
    [],
  );

  // Selection belongs to the store. React Flow's own selection changes are turned into
  // the select command (this is how Enter on a focused block selects it) and not applied.
  const handleNodesChange = useCallback(
    (changes: NodeChange<CodeBlockFlowNode>[]) => {
      for (const change of changes) {
        if (change.type === 'select' && change.selected) {
          dispatchCanvas({ type: 'select-node', nodeId: change.id });
        }
      }
      onNodesChange(changes.filter((change) => change.type !== 'select'));
    },
    [onNodesChange],
  );

  // Keyboard: Tab moves between blocks, Enter selects the focused one, and Enter on the
  // selected block opens it, which is what a double-click does with a mouse.
  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key !== 'Enter' || !(event.target instanceof HTMLElement)) return;
      const focused = event.target.closest('.react-flow__node')?.getAttribute('data-id');
      if (focused != null && focused === selectedId) {
        event.stopPropagation();
        dispatchCanvas({ type: 'open-level', nodeId: focused });
      }
    },
    [selectedId],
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
      else setDragging(false);
    },
    [levelId, nodes, positions],
  );

  // Re-renders only when the zoom crosses the threshold, not on every zoom step.
  const far = useStore((state) => state.transform[2] < FAR_ZOOM);

  const empty = level !== null && level.blocks.length === 0;

  return (
    <div
      ref={frame}
      className="cc-canvas relative h-full w-full bg-cc-paper"
      data-far={far}
      onKeyDownCapture={handleKeyDown}
    >
      <WireHeads />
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
        onNodeDragStart={() => {
          setDragging(true);
        }}
        onNodeDragStop={handleDragStop}
        nodesConnectable={false}
        edgesFocusable={false}
        zoomOnDoubleClick={false}
        deleteKeyCode={null}
        // React Flow would take the space key on the whole page for "hold space to pan",
        // and the code editor beside the canvas would never see a space. Dragging the
        // paper pans without it.
        panActivationKeyCode={null}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        onlyRenderVisibleElements
        proOptions={{ hideAttribution: true }}
      >
        <Controls showInteractive={false} />
        {nodes.length >= OVERVIEW_FROM_BLOCKS && (
          <MiniMap pannable zoomable ariaLabel="Overview of this level" />
        )}
        {/* Bottom left, beside the zoom controls: a fitted level is centred, so the
            corners are the part of the canvas it leaves free. */}
        <Panel position="bottom-left" className="!left-12">
          <CanvasLegend open={legendOpen} onToggle={setLegendOpen} />
        </Panel>
      </ReactFlow>

      {empty && levelLoad !== LOAD_STATE.LOADING && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <p className="text-cc-ink">
            Nothing is defined inside <span className="font-cc-code">{level.container.label}</span>.
          </p>
          <p className="mt-1 text-cc-ink-2">Its code is in the side panel.</p>
        </div>
      )}
      {levelLoad === LOAD_STATE.LOADING && (
        <p
          role="status"
          className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-[2px] border border-cc-rule bg-cc-sheet px-3 py-1 text-cc-ink-2"
        >
          Loading the level
        </p>
      )}
      {levelLoad === LOAD_STATE.ERROR && (
        <p
          role="alert"
          className="absolute left-1/2 top-3 max-w-xl -translate-x-1/2 rounded-[2px] border border-cc-redline bg-cc-sheet px-3 py-1.5 text-cc-ink"
        >
          <span className="font-semibold text-cc-redline">This level could not be opened. </span>
          {levelError ?? ''} The level shown is the last one that loaded.
        </p>
      )}
    </div>
  );
};
