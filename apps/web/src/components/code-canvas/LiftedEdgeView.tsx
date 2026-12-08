import { BaseEdge, EdgeLabelRenderer, getBezierPath } from '@xyflow/react';
import type { EdgeProps } from '@xyflow/react';
import { memo } from 'react';

import type { LiftedFlowEdge } from '../../lib/level-to-flow';

/** Dash pattern of an edge that is only a name match. */
const HEURISTIC_DASH = '7 5';

/** How far below its line the label of a right-to-left edge sits, in canvas units. */
const BACK_EDGE_LABEL_SHIFT = 20;

/**
 * One lifted edge: every graph edge from inside one block to inside another. It is solid
 * when at least one of them is exact and dashed when all are name matches. Width follows
 * the count and colour the most common kind.
 */
export const LiftedEdgeView = memo(
  ({
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    markerEnd,
    data,
  }: EdgeProps<LiftedFlowEdge>) => {
    const [path, labelX, labelY] = getBezierPath({
      sourceX,
      sourceY,
      targetX,
      targetY,
      sourcePosition,
      targetPosition,
    });
    if (!data) return <BaseEdge id={id} path={path} />;
    // An edge that runs right to left is the return half of a pair or a cycle. Its label
    // goes below the line, so it does not cover the label of the forward edge.
    const labelShift = sourceX > targetX ? BACK_EDGE_LABEL_SHIFT : 0;

    return (
      <>
        <BaseEdge
          id={id}
          path={path}
          {...(markerEnd === undefined ? {} : { markerEnd })}
          style={{
            stroke: data.color,
            strokeWidth: data.strokeWidth,
            opacity: data.heuristic ? 0.7 : 0.9,
            ...(data.heuristic ? { strokeDasharray: HEURISTIC_DASH } : {}),
          }}
        />
        {data.label !== '' && (
          <EdgeLabelRenderer>
            <div
              title={data.title}
              style={{
                transform: `translate(-50%, -50%) translate(${String(labelX)}px, ${String(labelY + labelShift)}px)`,
                borderColor: data.color,
              }}
              className={`nodrag nopan pointer-events-auto absolute rounded border bg-surface px-1 py-px text-[10px] leading-tight text-secondary ${
                data.heuristic ? 'border-dashed' : ''
              }`}
            >
              {data.label}
            </div>
          </EdgeLabelRenderer>
        )}
      </>
    );
  },
);
LiftedEdgeView.displayName = 'LiftedEdgeView';
