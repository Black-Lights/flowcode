import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { memo } from 'react';

import { NODE_KIND_STYLE, describeChildren, formatCount } from '../../lib/code-node-style';
import { BLOCK_HEIGHT, BLOCK_WIDTH } from '../../lib/level-layout';
import { describeCalls, unresolvedCalls } from '../../lib/level-to-flow';
import type { CodeBlockFlowNode } from '../../lib/level-to-flow';

const HANDLE_CLASS = '!h-1.5 !w-1.5 !min-w-0 !border-0 !bg-transparent';

/**
 * One block of a level: a folder, file, class, function or method, standing for itself
 * and everything inside it. Double-clicking it opens its own level.
 */
export const CodeBlockNode = memo(({ data, selected }: NodeProps<CodeBlockFlowNode>) => {
  const { block } = data;
  const { node } = block;
  const style = NODE_KIND_STYLE[node.kind];
  const inside = describeChildren(node.kind, node.childCount);
  const unresolved = unresolvedCalls(block);
  const { in: incoming, out: outgoing } = block.external;

  return (
    <div
      title={node.id}
      style={{ width: BLOCK_WIDTH, height: BLOCK_HEIGHT, borderLeftColor: style.color }}
      className={`flex flex-col justify-between rounded-md border border-l-4 bg-surface px-2.5 py-1.5 shadow-sm ${
        selected ? 'border-accent-primary ring-2 ring-accent-primary/40' : 'border-default'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={false}
        className={HANDLE_CLASS}
      />

      <div className="flex items-center justify-between gap-2 text-[10px] leading-none">
        <span className="font-semibold uppercase tracking-wide" style={{ color: style.color }}>
          {style.label}
        </span>
        {inside !== '' && <span className="truncate text-tertiary">{inside} ›</span>}
      </div>

      <div className="min-w-0">
        <div className="truncate font-mono text-[13px] font-semibold leading-tight text-primary">
          {node.label}
        </div>
        <div className="h-3.5 truncate font-mono text-[10px] leading-tight text-tertiary">
          {node.signature ?? ''}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 text-[10px] leading-none">
        <span
          className="text-tertiary"
          title={`Edges that leave this level: ${formatCount(incoming)} come in, ${formatCount(outgoing)} go out`}
        >
          {incoming + outgoing > 0 && `in ${formatCount(incoming)} · out ${formatCount(outgoing)}`}
        </span>
        {unresolved > 0 && (
          <span
            className="rounded bg-warning/15 px-1 py-0.5 font-semibold text-warning"
            title={describeCalls(block)}
          >
            {formatCount(unresolved)} unresolved
          </span>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        isConnectable={false}
        className={HANDLE_CLASS}
      />
    </div>
  );
});
CodeBlockNode.displayName = 'CodeBlockNode';
