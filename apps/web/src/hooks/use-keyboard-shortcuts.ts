import { useReactFlow } from '@xyflow/react';
import { useEffect } from 'react';

import { useCanvasStore } from '../stores/canvas-store';
import { useUiStore } from '../stores/ui-store';

import { useUndoRedo, useUndoableAction } from './use-undo-redo';

/**
 * Registers global keyboard shortcuts when the canvas is active.
 * Skips events originating from input/textarea elements.
 */
export const useKeyboardShortcuts = (): void => {
  const { handleUndo, handleRedo } = useUndoRedo();
  const undoable = useUndoableAction();
  const { fitView, setNodes } = useReactFlow();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't capture when user is typing in an input/textarea/contenteditable
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
        return;
      }

      const ctrl = e.ctrlKey || e.metaKey;

      // ---- Undo: Ctrl+Z ----
      if (ctrl && !e.shiftKey && e.key === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }

      // ---- Redo: Ctrl+Shift+Z or Ctrl+Y ----
      if ((ctrl && e.shiftKey && e.key === 'z') || (ctrl && e.key === 'y')) {
        e.preventDefault();
        handleRedo();
        return;
      }

      // ---- Delete selected: Delete / Backspace ----
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const { selectedNodeIds, removeNode } = useCanvasStore.getState();
        if (selectedNodeIds.length === 0) return;
        e.preventDefault();
        undoable(() => {
          // Remove all selected nodes (copy IDs first since array mutates)
          const ids = [...selectedNodeIds];
          for (const id of ids) {
            removeNode(id);
          }
        });
        return;
      }

      // ---- Select All: Ctrl+A ----
      if (ctrl && e.key === 'a') {
        e.preventDefault();
        const { nodes, selectNodes } = useCanvasStore.getState();
        selectNodes(nodes.map((n) => n.id));
        // Also update React Flow's internal selection so nodes render as selected
        // and multi-drag works
        setNodes((nds) => nds.map((n) => ({ ...n, selected: true })));
        return;
      }

      // ---- Escape: Clear selection ----
      if (e.key === 'Escape') {
        useCanvasStore.getState().clearSelection();
        setNodes((nds) => nds.map((n) => ({ ...n, selected: false })));
        return;
      }

      // ---- Duplicate: Ctrl+D ----
      if (ctrl && e.key === 'd') {
        e.preventDefault();
        const { selectedNodeIds, duplicateNode } = useCanvasStore.getState();
        if (selectedNodeIds.length === 0) return;
        undoable(() => {
          // Duplicate first selected node
          duplicateNode(selectedNodeIds[0] as string);
        });
        return;
      }

      // ---- Save: Ctrl+S ----
      if (ctrl && e.key === 's') {
        e.preventDefault();
        // Dispatch a custom event that the auto-save hook listens for
        window.dispatchEvent(new CustomEvent('flowcode:force-save'));
        return;
      }

      // ---- Fit View: F ----
      if (e.key === 'f' && !ctrl) {
        e.preventDefault();
        void fitView({ padding: 0.2, duration: 300 });
        return;
      }

      // ---- Command bar: Ctrl+K ----
      if (ctrl && e.key === 'k') {
        e.preventDefault();
        useUiStore.getState().toggleCommandBar();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleUndo, handleRedo, undoable, fitView, setNodes]);
};
