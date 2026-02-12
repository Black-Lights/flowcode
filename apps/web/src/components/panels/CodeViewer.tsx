import Editor, { type OnMount } from '@monaco-editor/react';
import type { editor as MonacoEditor } from 'monaco-editor';
import { useCallback, useEffect, useRef } from 'react';

import { useCanvasStore } from '../../stores/canvas-store';

// ============================================================
//  Types
// ============================================================

interface BlockMappingEntry {
  readonly nodeId: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly variableName: string;
}

interface CodeViewerProps {
  readonly code: string;
  readonly blockMappings: readonly BlockMappingEntry[];
  readonly isLoading: boolean;
}

// ============================================================
//  Component
// ============================================================

/**
 * Read-only Monaco Editor panel that displays generated Python code.
 *
 * Features:
 *   - Python syntax highlighting (vs-dark theme)
 *   - Block → code sync: selecting a block highlights its code lines
 *   - Code → block sync: clicking a line selects the corresponding block
 *   - Line decorations for block boundaries
 */
export const CodeViewer = ({ code, blockMappings, isLoading }: CodeViewerProps) => {
  const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);
  const decorationsRef = useRef<MonacoEditor.IEditorDecorationsCollection | null>(null);
  const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
  const selectNodes = useCanvasStore((s) => s.selectNodes);

  // Store the ref when mounted, wire click → block selection
  const handleEditorMount: OnMount = useCallback(
    (editor) => {
      editorRef.current = editor;
      decorationsRef.current = editor.createDecorationsCollection([]);

      // Code → block sync: clicking a line selects the corresponding block
      editor.onMouseDown((e) => {
        if (!e.target.position) return;
        const clickedLine = e.target.position.lineNumber;

        const mapping = blockMappings.find(
          (m) => clickedLine >= m.startLine && clickedLine <= m.endLine,
        );

        if (mapping) {
          selectNodes([mapping.nodeId]);
        }
      });
    },
    [blockMappings, selectNodes],
  );

  // Block → code sync: when selected nodes change, highlight code
  useEffect(() => {
    const editor = editorRef.current;
    const collection = decorationsRef.current;
    if (!editor || !collection) return;

    if (selectedNodeIds.length === 0) {
      collection.set([]);
      return;
    }

    const selectedMapping = blockMappings.find((m) => selectedNodeIds.includes(m.nodeId));
    if (!selectedMapping) return;

    collection.set([
      {
        range: {
          startLineNumber: selectedMapping.startLine,
          startColumn: 1,
          endLineNumber: selectedMapping.endLine,
          endColumn: 1,
        },
        options: {
          isWholeLine: true,
          className: 'code-viewer-highlight',
          glyphMarginClassName: 'code-viewer-glyph',
        },
      },
    ]);

    editor.revealLineInCenter(selectedMapping.startLine);
  }, [selectedNodeIds, blockMappings]);

  // ---- Loading state ----
  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center text-tertiary">Generating code…</div>
    );
  }

  // ---- Empty state ----
  if (!code) {
    return (
      <div className="flex h-full items-center justify-center text-tertiary">
        Add blocks to the canvas to generate code
      </div>
    );
  }

  // ---- Editor ----
  return (
    <div className="h-full w-full" data-testid="code-viewer">
      <Editor
        height="100%"
        language="python"
        value={code}
        theme="vs-dark"
        onMount={handleEditorMount}
        options={{
          readOnly: true,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          fontSize: 13,
          lineNumbers: 'on',
          renderLineHighlight: 'all',
          wordWrap: 'on',
          folding: true,
          automaticLayout: true,
        }}
      />
    </div>
  );
};
