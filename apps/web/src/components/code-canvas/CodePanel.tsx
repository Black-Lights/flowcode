import Editor from '@monaco-editor/react';
import type { OnMount } from '@monaco-editor/react';
import type { editor as MonacoEditor } from 'monaco-editor';
import { useCallback, useEffect, useRef } from 'react';

import type { NodeSource } from '@flowcode/types';

import { configureLocalMonaco } from '../../lib/monaco-local';
import { dispatchCanvas } from '../../stores/code-canvas-runtime';

configureLocalMonaco();

// ============================================================
//  Props
// ============================================================

interface CodePanelProps {
  /** The file of the node in focus, with the node's range. */
  readonly source: NodeSource;
}

// ============================================================
//  Component
// ============================================================

/**
 * Read-only view of the file that defines a node. The whole file is shown, scrolled to
 * the node, with the node's lines highlighted. Editing arrives in a later build step.
 */
export const CodePanel = ({ source }: CodePanelProps) => {
  const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);
  const decorationsRef = useRef<MonacoEditor.IEditorDecorationsCollection | null>(null);

  const showRange = useCallback(
    (editor: MonacoEditor.IStandaloneCodeEditor) => {
      const { startLine, endLine } = source.range;
      const lineCount = editor.getModel()?.getLineCount() ?? endLine;
      // A file node covers the whole file: nothing to single out.
      const whole = startLine <= 1 && endLine >= lineCount - 1;
      decorationsRef.current?.set(
        whole
          ? []
          : [
              {
                range: {
                  startLineNumber: startLine,
                  startColumn: 1,
                  endLineNumber: Math.min(endLine, lineCount),
                  endColumn: 1,
                },
                options: {
                  isWholeLine: true,
                  className: 'code-panel-range',
                  linesDecorationsClassName: 'code-panel-range-gutter',
                },
              },
            ],
      );
      if (whole) editor.revealLine(1);
      else editor.revealLineNearTop(Math.max(1, startLine - 2));
    },
    [source.range],
  );

  const handleMount: OnMount = useCallback(
    (editor) => {
      editorRef.current = editor;
      decorationsRef.current = editor.createDecorationsCollection([]);
      showRange(editor);
    },
    [showRange],
  );

  // The editor keeps its model when only the node changes, so move the highlight.
  useEffect(() => {
    if (editorRef.current) showRange(editorRef.current);
  }, [showRange, source.text]);

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="code-panel">
      {source.stale && (
        <div className="flex items-center justify-between gap-2 border-b border-warning/40 bg-warning/10 px-3 py-1.5 text-xs text-warning">
          <span>This file changed after it was indexed. The highlighted lines may be off.</span>
          <button
            type="button"
            className="shrink-0 rounded border border-warning/50 px-2 py-0.5 hover:bg-warning/20"
            onClick={() => {
              dispatchCanvas({ type: 'reindex' });
            }}
          >
            Index again
          </button>
        </div>
      )}
      <div className="min-h-0 flex-1">
        <Editor
          height="100%"
          path={source.path}
          language={source.language}
          value={source.text}
          theme="vs-dark"
          onMount={handleMount}
          loading={<span className="text-xs text-tertiary">Loading the editor…</span>}
          options={{
            readOnly: true,
            domReadOnly: true,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            fontSize: 12.5,
            lineNumbers: 'on',
            renderLineHighlight: 'none',
            wordWrap: 'off',
            folding: true,
            automaticLayout: true,
            contextmenu: false,
          }}
        />
      </div>
    </div>
  );
};
