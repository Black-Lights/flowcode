import { useEffect, useRef } from 'react';

import { findPortByHandle, resolveTypeCompatibility } from '@flowcode/graph-engine';

import { useCanvasStore } from '../stores/canvas-store';

/**
 * Re-validates all edges whenever nodes change (e.g. port type edits).
 * Debounced to 300 ms to avoid thrashing on rapid parameter changes.
 */
export const useEdgeValidation = (): void => {
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const updateEdge = useCanvasStore((s) => s.updateEdge);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);

    timerRef.current = setTimeout(() => {
      for (const edge of edges) {
        const sourceInfo = findPortByHandle(edge.sourceHandle, nodes);
        const targetInfo = findPortByHandle(edge.targetHandle, nodes);

        if (!sourceInfo || !targetInfo) {
          // Port no longer exists — mark edge as error
          if (edge.validationLevel !== 'error') {
            updateEdge(edge.id, { validationLevel: 'error', validated: true });
          }
          continue;
        }

        const result = resolveTypeCompatibility(sourceInfo.port.dataType, targetInfo.port.dataType);

        if (result.level !== edge.validationLevel) {
          updateEdge(edge.id, { validationLevel: result.level, validated: true });
        }
      }
    }, 300);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [nodes, edges, updateEdge]);
};
