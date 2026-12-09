import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath } from '@xyflow/react';
import type { EdgeProps } from '@xyflow/react';
import { memo } from 'react';

import type { LiftedFlowEdge } from '../../lib/level-to-flow';
import { WIRE_CORNER_RADIUS, wireLabelPoint, wirePath } from '../../lib/wire-path';

import { wireHeadId } from './WireHeads';

/**
 * One lifted edge, drawn as a wire: straight runs with right-angle corners, as on a
 * schematic. It is inked when at least one graph edge behind it is exact and pencilled,
 * with dashes, when all are name matches. Its width follows the count and its arrowhead
 * the most common kind. A wire that stands for uses only (`references`) is a chain line.
 *
 * A wire follows the route the layout computed. When there is none (a level the user
 * arranged, a grid, a guess between two blocks of one layer) it runs from block to block.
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
    data,
  }: EdgeProps<LiftedFlowEdge>) => {
    let path: string;
    let labelX: number;
    let labelY: number;
    const routed = data?.route ? wireLabelPoint(data.route, data.slot) : null;
    if (data?.route && routed) {
      path = wirePath(data.route);
      labelX = routed.x;
      labelY = routed.y;
    } else {
      [path, labelX, labelY] = getSmoothStepPath({
        sourceX,
        sourceY,
        targetX,
        targetY,
        sourcePosition,
        targetPosition,
        borderRadius: WIRE_CORNER_RADIUS,
      });
    }
    if (!data) return <BaseEdge id={id} path={path} interactionWidth={0} />;

    return (
      <>
        <path
          id={id}
          d={path}
          className="cc-wire"
          data-guessed={data.heuristic}
          data-reference={data.reference}
          data-boundary={data.boundary}
          data-dimmed={data.dimmed}
          strokeWidth={data.strokeWidth}
          markerEnd={`url(#${wireHeadId(data.head, data.heuristic)})`}
        />
        {data.label !== '' && !data.dimmed && (
          <EdgeLabelRenderer>
            <div
              title={data.title}
              style={{
                transform: `translate(-50%, -50%) translate(${String(labelX)}px, ${String(labelY)}px)`,
              }}
              className={`cc-wire-label nodrag nopan pointer-events-auto absolute whitespace-nowrap rounded-[2px] border bg-cc-paper px-1 text-[12px] leading-[16px] ${
                data.heuristic
                  ? 'border-dashed border-cc-pencil text-cc-pencil'
                  : 'border-cc-rule text-cc-ink'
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
