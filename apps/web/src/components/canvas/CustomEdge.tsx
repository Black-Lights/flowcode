import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, type EdgeProps } from '@xyflow/react';
import { useCallback, useState } from 'react';

import type { PortDataType, ValidationLevel } from '@flowcode/types';

import { useCanvasStore } from '../../stores/canvas-store';

// ============================================================
//  Port-type colour palette (shared with BlockNode)
// ============================================================

const PORT_COLOR: Record<string, string> = {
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
//  Validation styling
// ============================================================

const VALIDATION_STYLE: Record<ValidationLevel, { strokeDasharray: string; overlayColor: string }> =
  {
    ok: { strokeDasharray: '0', overlayColor: 'transparent' },
    warning: { strokeDasharray: '6 3', overlayColor: '#f59e0b' },
    error: { strokeDasharray: '6 3', overlayColor: '#ef4444' },
  };

// ============================================================
//  Edge data shape
// ============================================================

export interface CustomEdgeData {
  sourcePortType?: PortDataType;
  validationLevel?: ValidationLevel;
  validationMessage?: string;
  animated?: boolean;
  sourcePortLabel?: string;
  targetPortLabel?: string;
}

// ============================================================
//  Props
// ============================================================

type CustomEdgeProps = EdgeProps & {
  data?: CustomEdgeData;
};

// ============================================================
//  CustomEdge Component
// ============================================================

export const CustomEdge = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: CustomEdgeProps) => {
  const [hovered, setHovered] = useState(false);
  const removeEdge = useCanvasStore((s) => s.removeEdge);

  const sourcePortType = data?.sourcePortType ?? 'any';
  const validationLevel = data?.validationLevel ?? 'ok';
  const validationMessage = data?.validationMessage ?? '';
  const animated = data?.animated ?? false;
  const sourcePortLabel = data?.sourcePortLabel ?? '';
  const targetPortLabel = data?.targetPortLabel ?? '';

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  const strokeColor = PORT_COLOR[sourcePortType] ?? '#9ca3af';
  const validationStyles = VALIDATION_STYLE[validationLevel];

  const handleMouseEnter = useCallback(() => {
    setHovered(true);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setHovered(false);
  }, []);

  const handleDelete = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      removeEdge(id);
    },
    [removeEdge, id],
  );

  return (
    <>
      {/* Invisible hit area for hover */}
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={16}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className="cursor-pointer"
      />

      {/* Main edge path */}
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke:
            validationLevel === 'error'
              ? '#ef4444'
              : validationLevel === 'warning'
                ? '#f59e0b'
                : strokeColor,
          strokeWidth: selected ? 3 : 2,
          strokeDasharray: validationStyles.strokeDasharray,
          animation: animated ? 'flowcode-edge-dash 1s linear infinite' : undefined,
        }}
      />

      {/* Edge label renderer for delete button + tooltip */}
      <EdgeLabelRenderer>
        {/* Delete button on hover */}
        {hovered && (
          <button
            type="button"
            onClick={handleDelete}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            className="nodrag nopan absolute flex h-5 w-5 items-center justify-center rounded-full border border-default bg-surface text-xs text-secondary shadow-md hover:bg-red-100 hover:text-red-600"
            style={{
              transform: `translate(-50%, -50%) translate(${String(labelX)}px, ${String(labelY)}px)`,
              pointerEvents: 'all',
            }}
            title="Delete connection"
          >
            ×
          </button>
        )}

        {/* Tooltip on hover */}
        {hovered && (sourcePortLabel || targetPortLabel || validationMessage) && (
          <div
            className="absolute z-50 rounded-md border border-default bg-surface px-2 py-1 text-xs shadow-lg pointer-events-none"
            style={{
              transform: `translate(-50%, -100%) translate(${String(labelX)}px, ${String(labelY - 16)}px)`,
            }}
          >
            {sourcePortLabel && targetPortLabel && (
              <p className="font-medium text-primary">
                {sourcePortLabel} → {targetPortLabel}
              </p>
            )}
            <p className="text-secondary">Type: {sourcePortType}</p>
            {validationMessage && (
              <p
                className={
                  validationLevel === 'error'
                    ? 'text-red-500'
                    : validationLevel === 'warning'
                      ? 'text-amber-500'
                      : 'text-green-500'
                }
              >
                {validationMessage}
              </p>
            )}
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  );
};
