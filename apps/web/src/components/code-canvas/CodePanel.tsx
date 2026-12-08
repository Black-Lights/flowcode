import Editor from '@monaco-editor/react';
import type { BeforeMount, OnMount } from '@monaco-editor/react';
import type { editor as MonacoEditor } from 'monaco-editor';
import { useCallback, useEffect, useRef } from 'react';

import type { NodeSource } from '@flowcode/types';

import type { ResolvedTheme } from '../../lib/code-theme';
import { CODE_THEME_NAME, defineCodeThemes, readCodeFont } from '../../lib/monaco-local';
import { dispatchCanvas } from '../../stores/code-canvas-runtime';

import { BUTTON } from './controls';

// ============================================================
//  Props
// ============================================================

interface CodePanelProps {
  /** The file of the node in focus, with the node's range. */
  readonly source: NodeSource;
  readonly theme: ResolvedTheme;
}

// ============================================================
//  Component
// ============================================================

/**
 * Read-only view of the file that defines a node. The whole file is shown, scrolled to
 * the node, with the node's lines marked. Editing arrives in a later build step.
 */
export const CodePanel = ({ source, theme }: CodePanelProps) => {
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

  // The themes are built from the canvas tokens, so they are defined before the editor
  // is created and again when the theme changes.
  const handleBeforeMount: BeforeMount = useCallback(() => {
    defineCodeThemes();
  }, []);

  const handleMount: OnMount = useCallback(
    (editor) => {
      editorRef.current = editor;
      decorationsRef.current = editor.createDecorationsCollection([]);
      showRange(editor);
    },
    [showRange],
  );

  // The editor keeps its model when only the node changes, so move the mark.
  useEffect(() => {
    if (editorRef.current) showRange(editorRef.current);
  }, [showRange, source.text]);

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="code-panel">
      {source.stale && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 border-b border-cc-redline px-3 py-1.5 text-cc-ink"
        >
          <span>
            <span className="font-semibold text-cc-redline">Changed since indexing. </span>
            The marked lines may be off.
          </span>
          <button
            type="button"
            className={`${BUTTON} shrink-0`}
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
          theme={CODE_THEME_NAME[theme]}
          beforeMount={handleBeforeMount}
          onMount={handleMount}
          loading={<span className="text-cc-ink-2">Loading the code view</span>}
          options={{
            readOnly: true,
            domReadOnly: true,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            fontFamily: readCodeFont(),
            fontSize: 14,
            lineNumbers: 'on',
            renderLineHighlight: 'none',
            wordWrap: 'off',
            folding: true,
            automaticLayout: true,
            contextmenu: false,
            guides: { indentation: false },
          }}
        />
      </div>
    </div>
  );
};
