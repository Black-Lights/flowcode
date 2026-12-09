import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { memo } from 'react';

import { PIN_SIDE } from '@flowcode/types';

import { NODE_KIND_WORD, formatCount } from '../../lib/code-node-style';
import { PIN } from '../../lib/level-pins';
import type { BoundaryPinFlowNode } from '../../lib/level-to-flow';

// React Flow needs a handle to attach a wire; wires draw their own ends.
const HANDLE_CLASS = '!h-px !w-px !min-w-0 !border-0 !bg-transparent !opacity-0';

/** How far the pointed end of a pin reaches, in the pin's own units. */
const POINT = 16;

/**
 * The outline of a pin: a box with one pointed end, the port of a sub-circuit on a
 * schematic sheet. The point shows the way the edges run, which is left to right on both
 * sides of the drawing: into the level on its left, out of it on its right.
 */
const OUTLINE =
  `M 1 1 H ${String(PIN.WIDTH - POINT)} L ${String(PIN.WIDTH - 1)} ${String(PIN.HEIGHT / 2)} ` +
  `L ${String(PIN.WIDTH - POINT)} ${String(PIN.HEIGHT - 1)} H 1 Z`;

/**
 * One boundary pin of a level: a block outside the level that the level's blocks have
 * edges with. Double-clicking it goes to that block, on the level where it is drawn.
 *
 * The name is first, as on a block. Under it, what kind of block it is and how many
 * edges it stands for.
 */
export const BoundaryPinNode = memo(({ data }: NodeProps<BoundaryPinFlowNode>) => {
  const { pin, reach, drawn } = data;
  const incoming = pin.side === PIN_SIDE.IN;
  const edges = `${formatCount(pin.count)} ${pin.count === 1 ? 'edge' : 'edges'}`;
  const blocks = `${formatCount(reach)} ${reach === 1 ? 'block' : 'blocks'}`;
  const title =
    `${pin.node.id}\n` +
    (incoming
      ? `Uses ${blocks} of this level through ${edges}.`
      : `Used by ${blocks} of this level through ${edges}.`) +
    (drawn < reach ? ` The ${formatCount(drawn)} heaviest wires are drawn.` : '') +
    '\nDouble-click to go there.';

  return (
    <div className="cc-pin relative" title={title} style={{ width: PIN.WIDTH, height: PIN.HEIGHT }}>
      <svg
        aria-hidden
        className="absolute inset-0 h-full w-full"
        viewBox={`0 0 ${String(PIN.WIDTH)} ${String(PIN.HEIGHT)}`}
      >
        <path className="cc-pin-outline" d={OUTLINE} />
      </svg>
      {!incoming && (
        <Handle
          type="target"
          position={Position.Left}
          isConnectable={false}
          className={HANDLE_CLASS}
        />
      )}
      <div
        className="absolute inset-y-0 left-0 flex flex-col justify-center pl-[12px] pr-[22px]"
        style={{ width: PIN.WIDTH }}
      >
        <div className="truncate font-cc-code text-[14px] leading-[20px] text-cc-ink">
          {pin.node.label}
        </div>
        <div className="truncate text-[14px] leading-[19px] text-cc-ink-2">
          {NODE_KIND_WORD[pin.node.kind]}, {incoming ? 'uses' : 'used by'} {blocks}
        </div>
      </div>
      {incoming && (
        <Handle
          type="source"
          position={Position.Right}
          isConnectable={false}
          className={HANDLE_CLASS}
        />
      )}
    </div>
  );
});
BoundaryPinNode.displayName = 'BoundaryPinNode';
