import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  useInternalNode,
  type EdgeProps,
} from '@xyflow/react';
import { useCallback, useMemo, useState } from 'react';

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
  source,
  target,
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

  // Lookup source and target nodes for smart offset calculation
  const sourceNode = useInternalNode(source);
  const targetNode = useInternalNode(target);

  // Calculate dynamic offset to route edges around nodes
  const offset = useMemo(() => {
    if (!sourceNode || !targetNode) return 40;
    const sourceRight = sourceNode.position.x + (sourceNode.measured.width ?? 200);
    const targetLeft = targetNode.position.x;
    const gap = targetLeft - sourceRight;
    // If nodes are close or overlapping horizontally, increase offset
    if (gap < 80) return Math.max(60, 120 - gap);
    return Math.min(gap * 0.35, 80);
  }, [sourceNode, targetNode]);

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 12,
    offset,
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

  const showControls = hovered || selected;

  return (
    <>
      {/* Invisible hit area for hover — wider stroke for easy targeting */}
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={20}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        style={{ cursor: 'pointer' }}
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
        {/* Delete button on hover or selected */}
        {showControls && (
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${String(labelX)}px, ${String(labelY)}px)`,
              pointerEvents: 'all',
            }}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
          >
            <button
              type="button"
              onClick={handleDelete}
              style={{
                width: 20,
                height: 20,
                borderRadius: '50%',
                border: '1px solid #e5e7eb',
                backgroundColor: '#fff',
                color: '#6b7280',
                fontSize: 12,
                lineHeight: '18px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 1px 3px rgba(0,0,0,0.12)',
              }}
              onMouseOver={(e) => {
                e.currentTarget.style.backgroundColor = '#fee2e2';
                e.currentTarget.style.color = '#dc2626';
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.backgroundColor = '#fff';
                e.currentTarget.style.color = '#6b7280';
              }}
              title="Delete connection"
            >
              ×
            </button>
          </div>
        )}

        {/* Tooltip on hover */}
        {hovered && (sourcePortLabel || targetPortLabel || validationMessage) && (
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -100%) translate(${String(labelX)}px, ${String(labelY - 16)}px)`,
              pointerEvents: 'none',
              zIndex: 50,
              borderRadius: 6,
              border: '1px solid #e5e7eb',
              backgroundColor: '#fff',
              padding: '4px 8px',
              fontSize: 12,
              boxShadow: '0 4px 6px rgba(0,0,0,0.07)',
            }}
          >
            {sourcePortLabel && targetPortLabel && (
              <p style={{ fontWeight: 600, color: '#111827', margin: 0 }}>
                {sourcePortLabel} → {targetPortLabel}
              </p>
            )}
            <p style={{ color: '#6b7280', margin: 0 }}>Type: {sourcePortType}</p>
            {validationMessage && (
              <p
                style={{
                  color:
                    validationLevel === 'error'
                      ? '#ef4444'
                      : validationLevel === 'warning'
                        ? '#f59e0b'
                        : '#22c55e',
                  margin: 0,
                }}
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
