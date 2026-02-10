import { useEffect } from 'react';

import { useCanvasStore } from '../stores/canvas-store';
import { useProjectStore } from '../stores/project-store';

/**
 * Auto-saves graph to localStorage after `delayMs` of inactivity.
 * Also listens for the `flowcode:force-save` custom event (Ctrl+S).
 */
export const useAutoSave = (delayMs = 5000): void => {
  const isDirty = useProjectStore((s) => s.isDirty);
  const autoSaveEnabled = useProjectStore((s) => s.autoSaveEnabled);
  const saveToLocal = useProjectStore((s) => s.saveToLocal);
  const markDirty = useProjectStore((s) => s.markDirty);

  // Track canvas changes → mark project dirty
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);

  useEffect(() => {
    // Skip the initial render
    markDirty();
  }, [nodes, edges, markDirty]);

  // Debounced auto-save
  useEffect(() => {
    if (!isDirty || !autoSaveEnabled) return;

    const timer = setTimeout(() => {
      saveToLocal();
    }, delayMs);

    return () => {
      clearTimeout(timer);
    };
  }, [isDirty, autoSaveEnabled, saveToLocal, delayMs]);

  // Force save on Ctrl+S (dispatched from keyboard shortcuts hook)
  useEffect(() => {
    const handleForceSave = () => {
      saveToLocal();
    };

    window.addEventListener('flowcode:force-save', handleForceSave);
    return () => {
      window.removeEventListener('flowcode:force-save', handleForceSave);
    };
  }, [saveToLocal]);
};
