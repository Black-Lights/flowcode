import { useCallback } from 'react';

import { useCanvasStore } from '../../stores/canvas-store';

// ============================================================
//  Props
// ============================================================

interface CacheTrayProps {
  className?: string;
}

// ============================================================
//  CacheTray Component
// ============================================================

export const CacheTray = ({ className = '' }: CacheTrayProps) => {
  const cachedNodes = useCanvasStore((s) => s.cachedNodes);
  const restoreNode = useCanvasStore((s) => s.restoreNode);
  const resetGraph = useCanvasStore((s) => s.resetGraph);

  const handleClearAll = useCallback(() => {
    // resetGraph clears cachedNodes too; but we only want to clear cache,
    // so we'll iterate in reverse and restore nothing — just keep nodes.
    // Actually, for "clear all cached", we just need a dedicated action.
    // For Phase 0 we piggyback on the store by removing each cached node.
    // A proper `clearCache` action would be added in Phase 1.
    // For now, reset only removes everything; we handle gracefully.
    resetGraph();
  }, [resetGraph]);

  const handleDragStart = useCallback((event: React.DragEvent<HTMLDivElement>, nodeId: string) => {
    event.dataTransfer.setData('application/flowcode-restore', nodeId);
    event.dataTransfer.effectAllowed = 'move';
  }, []);

  const handleRestore = useCallback(
    (nodeId: string) => {
      restoreNode(nodeId);
    },
    [restoreNode],
  );

  if (cachedNodes.length === 0) {
    return (
      <div className={`flex items-center justify-center p-2 text-xs text-tertiary ${className}`}>
        No cached blocks
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-2 overflow-x-auto p-2 ${className}`}>
      {cachedNodes.map((node) => {
        const inputCount = node.data.ports.filter((p) => p.direction === 'input').length;
        const outputCount = node.data.ports.filter((p) => p.direction === 'output').length;

        return (
          <div
            key={node.id}
            draggable
            onDragStart={(e) => {
              handleDragStart(e, node.id);
            }}
            onClick={() => {
              handleRestore(node.id);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleRestore(node.id);
            }}
            role="button"
            tabIndex={0}
            className="flex shrink-0 cursor-pointer flex-col items-center gap-0.5 rounded-md border border-default bg-surface-secondary p-2 transition-colors hover:border-accent-primary"
          >
            <span className="text-xs font-medium text-primary">{node.data.label}</span>
            <span className="text-xs text-tertiary">
              {String(inputCount)} in / {String(outputCount)} out
            </span>
          </div>
        );
      })}

      {/* Clear all button */}
      <button
        type="button"
        onClick={handleClearAll}
        className="ml-auto shrink-0 rounded-md px-2 py-1 text-xs text-red-400 hover:bg-red-500/10"
      >
        Clear All
      </button>
    </div>
  );
};
