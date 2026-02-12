import type { NodeProps } from '@xyflow/react';
import { Handle, Position } from '@xyflow/react';
import { useCallback, useState } from 'react';

import type { ConfidenceScoreArtifact, FlowNodeData, Port } from '@flowcode/types';

import { PORT_COLOR, PORT_COLOR_FALLBACK } from '../../lib/port-colors';
import { useArtifactStore } from '../../stores/artifact-store';
import { useCanvasStore } from '../../stores/canvas-store';
import { BLOCK_STATUS, useExecutionStore } from '../../stores/execution-store';

import { ConfidenceBadge } from './ConfidenceBadge';

// ============================================================
//  Category header colour map
// ============================================================

const CATEGORY_BG: Record<string, string> = {
  'data-io': 'bg-blue-600',
  'data-transform': 'bg-violet-600',
  'data-clean': 'bg-emerald-600',
  'ml-model': 'bg-amber-600',
  'ml-evaluate': 'bg-rose-600',
  visualization: 'bg-pink-600',
  utility: 'bg-slate-600',
  custom: 'bg-gray-600',
};

// ============================================================
//  Small Port Handle
// ============================================================

interface PortHandleProps {
  port: Port;
  nodeId: string;
}

const PortHandle = ({ port, nodeId }: PortHandleProps) => {
  const [tooltipVisible, setTooltipVisible] = useState(false);
  const isInput = port.direction === 'input';
  const handleId = `${nodeId}-${port.direction}-${port.id}`;

  const handleMouseEnter = useCallback(() => {
    setTooltipVisible(true);
  }, []);
  const handleMouseLeave = useCallback(() => {
    setTooltipVisible(false);
  }, []);

  return (
    <div
      className={`relative flex items-center ${isInput ? '' : 'flex-row-reverse'} gap-1 py-0.5`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <Handle
        type={isInput ? 'target' : 'source'}
        position={isInput ? Position.Left : Position.Right}
        id={handleId}
        className="!h-2.5 !w-2.5 !rounded-full !border-2 !border-white"
        style={{ backgroundColor: PORT_COLOR[port.dataType] ?? PORT_COLOR_FALLBACK }}
      />
      <span className={`text-xs text-secondary ${isInput ? 'pl-3' : 'pr-3'}`}>
        {port.label}
        {port.required && <span className="text-red-400">*</span>}
      </span>

      {/* Tooltip on hover */}
      {tooltipVisible && (
        <div
          className={`absolute z-[100] w-44 rounded-md border border-gray-200 bg-white p-2 text-xs shadow-xl pointer-events-none ${
            isInput ? 'left-4' : 'right-4'
          } bottom-full mb-1`}
        >
          <p className="font-semibold text-gray-900">{port.label}</p>
          <p className="text-gray-500">Type: {port.dataType}</p>
          <p className="text-gray-500">{port.required ? 'Required' : 'Optional'}</p>
          {port.description && <p className="mt-1 text-gray-600">{port.description}</p>}
        </div>
      )}
    </div>
  );
};

// ============================================================
//  Props
// ============================================================

type BlockNodeProps = NodeProps & {
  data: FlowNodeData;
};

// ============================================================
//  BlockNode Component
// ============================================================

export const BlockNode = ({ id, data, selected }: BlockNodeProps) => {
  const [collapsed, setCollapsed] = useState(false);
  const [portsExpanded, setPortsExpanded] = useState(false);
  const cacheNode = useCanvasStore((s) => s.cacheNode);
  const getArtifactsForNode = useArtifactStore((s) => s.getArtifactsForNode);
  const blockStatus = useExecutionStore((s) => s.blockStatuses[id]);

  const confidenceArtifacts = getArtifactsForNode(id).filter(
    (a): a is ConfidenceScoreArtifact => a.type === 'confidence-score',
  );
  const latestConfidence =
    confidenceArtifacts.length > 0 ? confidenceArtifacts[confidenceArtifacts.length - 1] : null;

  const inputPorts = data.ports.filter((p) => p.direction === 'input');
  const outputPorts = data.ports.filter((p) => p.direction === 'output');

  // Port visibility: expanded shows all, normal shows required + first 3
  const filterPorts = useCallback(
    (ports: Port[]): Port[] => {
      if (portsExpanded) return ports;
      // normal: required first, then remaining, up to 3
      const required = ports.filter((p) => p.required);
      const optional = ports.filter((p) => !p.required);
      const maxVisible = 3;
      if (required.length >= maxVisible) return required.slice(0, maxVisible);
      return [...required, ...optional.slice(0, maxVisible - required.length)];
    },
    [portsExpanded],
  );

  const visibleInputs = filterPorts(inputPorts);
  const visibleOutputs = filterPorts(outputPorts);

  const hiddenCount =
    inputPorts.length - visibleInputs.length + outputPorts.length - visibleOutputs.length;

  // Would any ports be hidden in normal (non-expanded) mode?
  // Truncation is 3 per side, so check each side independently.
  const hasHiddenPorts = inputPorts.length > 3 || outputPorts.length > 3;

  // Top-right button: toggle collapsed ↔ open (preserves port expansion state)
  const handleToggleCollapse = useCallback((e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setCollapsed((prev) => !prev);
  }, []);

  // "X more ports hidden" / "Show less" button: toggle port expansion
  const handleTogglePorts = useCallback((e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setPortsExpanded((prev) => !prev);
  }, []);

  const handleCache = useCallback(
    (e: React.PointerEvent) => {
      e.stopPropagation();
      e.preventDefault();
      cacheNode(id);
    },
    [cacheNode, id],
  );

  const categoryBg = CATEGORY_BG[data.category] ?? 'bg-gray-600';

  return (
    <div
      className={`relative min-w-40 rounded-lg border-2 bg-surface shadow-md transition-all duration-150 ${
        selected
          ? 'border-accent-primary ring-2 ring-accent-primary/40 shadow-lg shadow-accent-primary/20 scale-[1.02]'
          : 'border-default'
      }`}
    >
      {/* Header */}
      <div
        className={`flex items-center justify-between rounded-t-md px-3 py-1.5 text-white ${categoryBg}`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {data.aiGenerated && (
            <span className="shrink-0 rounded-full bg-indigo-500 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
              Dynamic
            </span>
          )}
          <span className="truncate text-xs font-semibold">{data.label}</span>
        </div>
        <div className="flex items-center gap-1">
          {/* Confidence badge — powered by artifact store */}
          {latestConfidence && (
            <ConfidenceBadge
              score={latestConfidence.data.score}
              source={
                (latestConfidence.data as unknown as { source?: string }).source === 'static'
                  ? 'static'
                  : (latestConfidence.data as unknown as { source?: string }).source === 'cache'
                    ? 'cache'
                    : 'ai-generated'
              }
            />
          )}
          {/* Execution status indicator */}
          {blockStatus === BLOCK_STATUS.PENDING && (
            <span
              className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-gray-400"
              title="Pending"
            />
          )}
          {blockStatus === BLOCK_STATUS.RUNNING && (
            <svg
              className="h-3 w-3 shrink-0 animate-spin text-blue-400"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={3}
            >
              <circle cx="12" cy="12" r="10" strokeDasharray="60" strokeDashoffset="20" />
            </svg>
          )}
          {blockStatus === BLOCK_STATUS.DONE && (
            <svg
              className="h-3 w-3 shrink-0 text-green-400"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={3}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          )}
          {blockStatus === BLOCK_STATUS.ERROR && (
            <svg
              className="h-3 w-3 shrink-0 text-red-400"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={3}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          )}
          <button
            type="button"
            onPointerDown={handleCache}
            className="nodrag nopan rounded p-0.5 text-white/60 hover:text-white"
            title="Cache block"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-3 w-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          <button
            type="button"
            onPointerDown={handleToggleCollapse}
            className="nodrag nopan rounded p-0.5 text-white/60 hover:text-white"
            title={collapsed ? 'Expand block' : 'Collapse block'}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-3 w-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              {collapsed ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* Body — ports */}
      {!collapsed && (
        <div className="flex justify-between gap-4 px-1 py-2">
          {/* Input ports — left side */}
          <div className="flex flex-col">
            {visibleInputs.map((port) => (
              <PortHandle key={port.id} port={port} nodeId={id} />
            ))}
          </div>
          {/* Output ports — right side */}
          <div className="flex flex-col items-end">
            {visibleOutputs.map((port) => (
              <PortHandle key={port.id} port={port} nodeId={id} />
            ))}
          </div>
        </div>
      )}

      {/* Show more / show less toggle for ports */}
      {!collapsed && hiddenCount > 0 && !portsExpanded && (
        <button
          type="button"
          onPointerDown={handleTogglePorts}
          className="nodrag nopan w-full px-3 pb-1.5 text-center text-xs text-accent-primary hover:underline"
        >
          {String(hiddenCount)} more ports hidden
        </button>
      )}
      {!collapsed && portsExpanded && hasHiddenPorts && (
        <button
          type="button"
          onPointerDown={handleTogglePorts}
          className="nodrag nopan w-full px-3 pb-1.5 text-center text-xs text-accent-primary hover:underline"
        >
          Show less
        </button>
      )}

      {/* Collapsed hint + hidden handles to keep edges connected */}
      {collapsed && (
        <>
          <div className="px-3 py-1 text-center text-xs text-tertiary">
            {String(inputPorts.length)} in / {String(outputPorts.length)} out
          </div>
          <div className="pointer-events-none absolute inset-0 overflow-visible opacity-0">
            {inputPorts.map((port) => (
              <Handle
                key={port.id}
                type="target"
                position={Position.Left}
                id={`${id}-input-${port.id}`}
                className="!h-0 !w-0"
              />
            ))}
            {outputPorts.map((port) => (
              <Handle
                key={port.id}
                type="source"
                position={Position.Right}
                id={`${id}-output-${port.id}`}
                className="!h-0 !w-0"
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};
