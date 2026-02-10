import { useCallback, useMemo } from 'react';

import type { FlowNode } from '@flowcode/types';

import { useCanvasStore } from '../../stores/canvas-store';

import { ParameterField } from './ParameterField';

// ============================================================
//  Port-type colour dot (small inline badge)
// ============================================================

const PORT_DOT_COLOR: Record<string, string> = {
  dataframe: '#3b82f6',
  series: '#8b5cf6',
  string: '#10b981',
  number: '#f59e0b',
  boolean: '#ef4444',
  image: '#ec4899',
  model: '#6366f1',
  array: '#06b6d4',
  file: '#78716c',
  dict: '#14b8a6',
  any: '#9ca3af',
};

// ============================================================
//  Category badge colour
// ============================================================

const CATEGORY_BADGE: Record<string, string> = {
  'data-io': 'bg-blue-100 text-blue-700',
  'data-transform': 'bg-violet-100 text-violet-700',
  'data-clean': 'bg-emerald-100 text-emerald-700',
  'ml-model': 'bg-amber-100 text-amber-700',
  'ml-evaluate': 'bg-rose-100 text-rose-700',
  visualization: 'bg-pink-100 text-pink-700',
  utility: 'bg-slate-100 text-slate-700',
  custom: 'bg-gray-100 text-gray-700',
};

// ============================================================
//  Props
// ============================================================

interface PropertyEditorProps {
  className?: string;
}

// ============================================================
//  PropertyEditor — right sidebar detail panel
// ============================================================

export const PropertyEditor = ({ className = '' }: PropertyEditorProps) => {
  const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);

  // Find the selected node
  const selectedNode: FlowNode | undefined = useMemo(() => {
    if (selectedNodeIds.length !== 1) return undefined;
    return nodes.find((n) => n.id === selectedNodeIds[0]);
  }, [selectedNodeIds, nodes]);

  // Build connected edges list for the selected node
  const connectedEdges = useMemo(() => {
    if (!selectedNode) return [];
    return edges.filter((e) => e.source === selectedNode.id || e.target === selectedNode.id);
  }, [edges, selectedNode]);

  // Parameter change handler
  const handleParameterChange = useCallback(
    (paramId: string, value: unknown) => {
      if (!selectedNode) return;
      const updatedParams = selectedNode.data.parameters.map((p) =>
        p.id === paramId ? { ...p, value } : p,
      );
      updateNodeData(selectedNode.id, { parameters: updatedParams });
    },
    [selectedNode, updateNodeData],
  );

  // ---- Empty state ----
  if (selectedNodeIds.length === 0) {
    return (
      <div className={`flex flex-1 items-center justify-center p-4 ${className}`}>
        <p className="text-center text-xs text-tertiary">Select a block to edit its properties.</p>
      </div>
    );
  }

  // ---- Multi-select state ----
  if (selectedNodeIds.length > 1) {
    return (
      <div className={`flex flex-1 items-center justify-center p-4 ${className}`}>
        <p className="text-center text-xs text-tertiary">
          {String(selectedNodeIds.length)} nodes selected.
          <br />
          Select a single node to edit properties.
        </p>
      </div>
    );
  }

  // ---- Node not found (edge case) ----
  if (!selectedNode) {
    return (
      <div className={`flex flex-1 items-center justify-center p-4 ${className}`}>
        <p className="text-center text-xs text-tertiary">Node not found.</p>
      </div>
    );
  }

  const { data } = selectedNode;
  const categoryBadge = CATEGORY_BADGE[data.category] ?? 'bg-gray-100 text-gray-700';
  const inputPorts = data.ports.filter((p) => p.direction === 'input');
  const outputPorts = data.ports.filter((p) => p.direction === 'output');

  return (
    <div className={`flex flex-col gap-0 overflow-y-auto ${className}`}>
      {/* ---- Block Info Header ---- */}
      <section className="border-b border-default p-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-primary">{data.label}</h3>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${categoryBadge}`}>
            {data.category}
          </span>
        </div>
        <p className="mt-1 text-xs text-secondary">{data.moduleName}</p>
        {data.description && <p className="mt-1 text-xs text-tertiary">{data.description}</p>}
      </section>

      {/* ---- Ports Summary ---- */}
      <section className="border-b border-default p-3">
        <h4 className="mb-2 text-xs font-semibold text-secondary uppercase tracking-wide">Ports</h4>

        {inputPorts.length > 0 && (
          <div className="mb-2">
            <p className="mb-1 text-xs font-medium text-tertiary">Inputs</p>
            <div className="flex flex-col gap-1">
              {inputPorts.map((port) => (
                <div key={port.id} className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: PORT_DOT_COLOR[port.dataType] ?? '#9ca3af' }}
                  />
                  <span className="text-xs text-primary">{port.label}</span>
                  <span className="text-xs text-tertiary">({port.dataType})</span>
                  {port.required && <span className="text-xs text-red-400">*</span>}
                </div>
              ))}
            </div>
          </div>
        )}

        {outputPorts.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-medium text-tertiary">Outputs</p>
            <div className="flex flex-col gap-1">
              {outputPorts.map((port) => (
                <div key={port.id} className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: PORT_DOT_COLOR[port.dataType] ?? '#9ca3af' }}
                  />
                  <span className="text-xs text-primary">{port.label}</span>
                  <span className="text-xs text-tertiary">({port.dataType})</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ---- Parameters ---- */}
      <section className="border-b border-default p-3">
        <h4 className="mb-2 text-xs font-semibold text-secondary uppercase tracking-wide">
          Parameters
        </h4>

        {data.parameters.length === 0 ? (
          <p className="text-xs text-tertiary italic">No configurable parameters.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {data.parameters.map((param) => (
              <ParameterField
                key={param.id}
                parameter={param}
                onChange={(value) => {
                  handleParameterChange(param.id, value);
                }}
              />
            ))}
          </div>
        )}
      </section>

      {/* ---- Connections ---- */}
      <section className="p-3">
        <h4 className="mb-2 text-xs font-semibold text-secondary uppercase tracking-wide">
          Connections
        </h4>

        {connectedEdges.length === 0 ? (
          <p className="text-xs text-tertiary italic">No connections.</p>
        ) : (
          <div className="flex flex-col gap-1">
            {connectedEdges.map((edge) => {
              const isOutgoing = edge.source === selectedNode.id;
              const otherNodeId = isOutgoing ? edge.target : edge.source;
              const otherNode = nodes.find((n) => n.id === otherNodeId);
              const otherLabel = otherNode?.data.label ?? 'Unknown';

              return (
                <div key={edge.id} className="flex items-center gap-1 text-xs">
                  <span className={isOutgoing ? 'text-blue-500' : 'text-green-500'}>
                    {isOutgoing ? '→' : '←'}
                  </span>
                  <span className="text-primary">{otherLabel}</span>
                  <span
                    className={`rounded-full px-1.5 py-0 text-xs ${
                      edge.validationLevel === 'ok'
                        ? 'bg-green-100 text-green-700'
                        : edge.validationLevel === 'warning'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {edge.validationLevel}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
