import Editor, { DiffEditor } from '@monaco-editor/react';
import type { BeforeMount, OnMount } from '@monaco-editor/react';
import type { editor as MonacoEditor } from 'monaco-editor';
import { useCallback, useEffect, useRef } from 'react';

import type { NodeSource } from '@flowcode/types';

import type { ResolvedTheme } from '../../lib/code-theme';
import {
  CODE_THEME_NAME,
  SAVE_KEYBINDING,
  defineCodeTheme,
  readCodeFont,
} from '../../lib/monaco-local';
import {
  dispatchCanvas,
  getCodeCanvasStore,
  useCodeCanvas,
} from '../../stores/code-canvas-runtime';
import type { ConflictState, DraftState } from '../../stores/code-canvas-store';

import { BUTTON } from './controls';

// ============================================================
//  Props
// ============================================================

interface CodePanelProps {
  /** The file of the node in focus, with the node's range. */
  readonly source: NodeSource;
  readonly theme: ResolvedTheme;
}

const IS_APPLE = /Mac|iPhone|iPad/.test(navigator.userAgent);
const SAVE_KEYS = IS_APPLE ? 'Cmd S' : 'Ctrl S';

/** Options the editor and the comparison share, so the two look like one tool. */
const SHARED_OPTIONS = {
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  fontSize: 14,
  renderLineHighlight: 'none',
  wordWrap: 'off',
  automaticLayout: true,
  contextmenu: false,
  guides: { indentation: false },
} as const;

// ============================================================
//  Component
// ============================================================

/**
 * The file that defines the node in focus, in an editor. The whole file is shown, scrolled
 * to the node, with the node's lines marked. Typing makes an unsaved edit; Save writes the
 * real file, and the canvas follows.
 *
 * A save never overwrites a file that changed on disk in the meantime. The panel then
 * shows the file on disk beside the edit and asks which one to keep.
 */
export const CodePanel = ({ source, theme }: CodePanelProps) => {
  const draft = useCodeCanvas((state) => state.draft);
  const conflict = useCodeCanvas((state) => state.conflict);
  const saving = useCodeCanvas((state) => state.saving);
  const saveError = useCodeCanvas((state) => state.saveError);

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
    defineCodeTheme(theme);
  }, [theme]);
  useEffect(() => {
    defineCodeTheme(theme);
  }, [theme]);

  const handleMount: OnMount = useCallback(
    (editor) => {
      editorRef.current = editor;
      decorationsRef.current = editor.createDecorationsCollection([]);
      showRange(editor);
      // The save key reads the newest edit from the store, not the one of this render.
      editor.addCommand(SAVE_KEYBINDING, () => {
        save(getCodeCanvasStore().getState().draft);
      });
    },
    [showRange],
  );

  // The editor keeps its model when only the node changes, so move the mark. It is not
  // moved while the user types: the mark follows the edited lines by itself.
  useEffect(() => {
    if (editorRef.current) showRange(editorRef.current);
  }, [showRange, source.nodeId, source.hash]);

  // An edit of another file is still open. Reading on would lose it, so it is settled first.
  if (draft && draft.path !== source.path) {
    return <OtherFileEdited draft={draft} wanted={source.path} saving={saving} />;
  }
  if (conflict && draft) {
    return <Conflict conflict={conflict} draft={draft} source={source} theme={theme} />;
  }

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="code-panel">
      {draft && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-cc-rule px-3 py-1.5">
          <p role="status" className="text-cc-ink">
            <span className="font-semibold">Edited, not saved.</span>{' '}
            {saveError !== null && (
              <span className="font-semibold text-cc-redline">Could not save: {saveError}</span>
            )}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              className={BUTTON}
              disabled={saving}
              onClick={() => {
                dispatchCanvas({ type: 'discard-source' });
              }}
            >
              Discard the edit
            </button>
            <button
              type="button"
              className={`${BUTTON} flex items-center gap-2 font-semibold`}
              disabled={saving}
              title={`Write ${source.path}`}
              onClick={() => {
                save(draft);
              }}
            >
              {saving ? 'Saving' : 'Save'}
              <kbd className="font-cc-ui font-normal text-cc-ink-2">{SAVE_KEYS}</kbd>
            </button>
          </div>
        </div>
      )}
      {source.stale && !draft && (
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
          value={draft ? draft.text : source.text}
          theme={CODE_THEME_NAME[theme]}
          beforeMount={handleBeforeMount}
          onMount={handleMount}
          onChange={(value) => {
            getCodeCanvasStore()
              .getState()
              .setDraft(value ?? null);
          }}
          loading={<span className="text-cc-ink-2">Loading the code view</span>}
          options={{
            ...SHARED_OPTIONS,
            fontFamily: readCodeFont(),
            lineNumbers: 'on',
            folding: true,
          }}
        />
      </div>
    </div>
  );
};

function save(draft: DraftState | null): void {
  if (!draft) return;
  dispatchCanvas({
    type: 'save-source',
    nodeId: draft.nodeId,
    text: draft.text,
    baseHash: draft.baseHash,
  });
}

// ============================================================
//  Parts
// ============================================================

/**
 * The file changed on disk under an unsaved edit. Both versions are shown side by side,
 * and nothing is written until the user picks one.
 */
const Conflict = ({
  conflict,
  draft,
  source,
  theme,
}: {
  readonly conflict: ConflictState;
  readonly draft: DraftState;
  readonly source: NodeSource;
  readonly theme: ResolvedTheme;
}) => (
  <div className="flex h-full min-h-0 flex-col" data-testid="code-conflict">
    <div role="alert" className="border-b border-cc-redline px-3 py-2">
      <p className="text-cc-ink">
        <span className="font-semibold text-cc-redline">
          This file changed on disk while you were editing it.
        </span>{' '}
        Nothing was written. Below, <span className="font-cc-code">{conflict.path}</span> as it is
        on disk now is compared with your edit: lines only the file has are marked as removed, lines
        only your edit has as added.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          className={BUTTON}
          title="Drop your edit and show the file on disk"
          onClick={() => {
            dispatchCanvas({ type: 'discard-source' });
          }}
        >
          Take the file on disk
        </button>
        <button
          type="button"
          className={BUTTON}
          title="Write your edit over the file on disk"
          onClick={() => {
            dispatchCanvas({
              type: 'save-source',
              nodeId: draft.nodeId,
              text: draft.text,
              baseHash: conflict.diskHash,
            });
          }}
        >
          Keep my edit and overwrite the file
        </button>
      </div>
    </div>
    <div className="min-h-0 flex-1">
      <DiffEditor
        height="100%"
        language={source.language}
        original={conflict.diskText}
        modified={draft.text}
        theme={CODE_THEME_NAME[theme]}
        beforeMount={() => {
          defineCodeTheme(theme);
        }}
        loading={<span className="text-cc-ink-2">Loading the comparison</span>}
        options={{
          ...SHARED_OPTIONS,
          fontFamily: readCodeFont(),
          readOnly: true,
          renderSideBySide: true,
        }}
      />
    </div>
  </div>
);

/** Shown in place of another file's code while an edit is still unsaved. */
const OtherFileEdited = ({
  draft,
  wanted,
  saving,
}: {
  readonly draft: DraftState;
  readonly wanted: string;
  readonly saving: boolean;
}) => (
  <div className="max-w-prose p-4">
    <p className="text-cc-ink">
      <span className="font-semibold">
        <span className="font-cc-code">{draft.path}</span> has an edit that is not saved.
      </span>{' '}
      Save it or discard it to read <span className="font-cc-code">{wanted}</span> here.
    </p>
    <div className="mt-3 flex flex-wrap gap-2">
      <button
        type="button"
        className={BUTTON}
        disabled={saving}
        onClick={() => {
          dispatchCanvas({ type: 'discard-source' });
        }}
      >
        Discard the edit
      </button>
      <button
        type="button"
        className={`${BUTTON} font-semibold`}
        disabled={saving}
        onClick={() => {
          save(draft);
        }}
      >
        {saving ? 'Saving' : `Save ${draft.path}`}
      </button>
    </div>
  </div>
);
