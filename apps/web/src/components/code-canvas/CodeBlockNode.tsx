import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { memo } from 'react';

import { NODE_KIND_WORD, describeChildren, formatCount } from '../../lib/code-node-style';
import { BLOCK_HEIGHT, BLOCK_WIDTH } from '../../lib/level-layout';
import { describeCalls, describeOutside, unresolvedCalls } from '../../lib/level-to-flow';
import type { CodeBlockFlowNode } from '../../lib/level-to-flow';

import { BlockShape, RevisionCloud, VARIABLE_BOX } from './BlockShape';

// React Flow needs a handle on each side to attach an edge; wires draw their own ends.
const HANDLE_CLASS = '!h-px !w-px !min-w-0 !border-0 !bg-transparent !opacity-0';

/**
 * One block of a level: a folder, file, class, function, method or variable, standing for itself
 * and everything inside it. Its outline says what kind it is; double-clicking it opens its
 * own level.
 *
 * The name is first. Under it, the kind in a word with what the block holds or its
 * signature. The last line carries the two counts that need the level's context: edges
 * that leave the level, and calls that got no edge.
 */
export const CodeBlockNode = memo(({ data, selected }: NodeProps<CodeBlockFlowNode>) => {
  const { block, dimmed, matchNote } = data;
  const { node } = block;
  const inside = describeChildren(node.kind, node.childCount);
  const outside = describeOutside(block);
  const unresolved = unresolvedCalls(block);
  const changes = block.changes ?? 0;
  // One note fits beside the unresolved count: what a filter found, else what changed,
  // else what leaves the level.
  let note = outside;
  if (matchNote !== '') note = matchNote;
  else if (changes > 0) note = changes === 1 ? 'changed' : `${formatCount(changes)} changes`;

  return (
    <div
      className="cc-block relative"
      data-selected={selected}
      data-dimmed={dimmed}
      title={
        `${node.id}\n${describeCalls(block)}` +
        (changes > 0 ? '\nChanged on disk since you last looked at it' : '')
      }
      style={{ width: BLOCK_WIDTH, height: BLOCK_HEIGHT }}
    >
      {changes > 0 && <RevisionCloud />}
      <BlockShape kind={node.kind} className="absolute inset-0 h-full w-full" />
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={false}
        className={HANDLE_CLASS}
      />

      {node.kind === 'variable' ? (
        // A variable is a lower block with two lines: its name, then its kind and type
        // with the one count that matters most.
        <div
          className="absolute inset-x-0 flex flex-col justify-center px-[18px]"
          style={{ top: VARIABLE_BOX.RULE, height: VARIABLE_BOX.BOTTOM - VARIABLE_BOX.RULE }}
        >
          <div className="truncate font-cc-code text-[15px] leading-[21px] text-cc-ink">
            {node.label}
          </div>
          <div className="flex items-center justify-between gap-2 text-[13px] leading-[18px]">
            <span className="truncate text-cc-ink-2">
              {NODE_KIND_WORD[node.kind]}
              {node.signature !== undefined && (
                <span className="font-cc-code"> {node.signature}</span>
              )}
            </span>
            <span
              className={`shrink-0 ${
                changes > 0 && matchNote === '' ? 'font-semibold text-cc-redline' : 'text-cc-pencil'
              }`}
            >
              {note}
            </span>
          </div>
        </div>
      ) : (
        <div
          className={`absolute inset-0 flex flex-col px-[18px] pb-[9px] ${
            node.kind === 'folder' ? 'pt-[19px]' : 'pt-[13px]'
          }`}
        >
          <div className="truncate font-cc-code text-[15px] font-semibold leading-[22px] text-cc-ink">
            {node.label}
          </div>

          <div className="mt-[7px] truncate text-[13px] leading-[18px] text-cc-ink-2">
            {NODE_KIND_WORD[node.kind]}
            {node.signature !== undefined && (
              <span className="font-cc-code"> {node.signature}</span>
            )}
            {inside !== '' && `, ${inside}`}
          </div>

          <div className="mt-auto flex items-center justify-between gap-2 text-[13px] leading-[18px]">
            <span
              className={`truncate ${
                changes > 0 && matchNote === '' ? 'font-semibold text-cc-redline' : 'text-cc-pencil'
              }`}
            >
              {note}
            </span>
            {unresolved > 0 && (
              <span className="flex shrink-0 items-center gap-1 font-semibold text-cc-redline">
                <svg aria-hidden width="11" height="10" viewBox="0 0 11 10">
                  <path d="M5.5 1 L10 9 H1 Z" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
                {formatCount(unresolved)} unresolved
              </span>
            )}
          </div>
        </div>
      )}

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
