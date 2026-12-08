import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';

import {
  CANVAS_COMMAND,
  CanvasCommandSchema,
  GROUP_KIND,
  INDEX_STATE,
  LEVEL_VIEW_MODE,
  SOURCE_CONFLICT,
  SourceConflictSchema,
  WATCH_MESSAGE,
  createGroupId,
  defaultLevelViewMode,
  parseGroupId,
} from '@flowcode/types';
import type {
  CanvasCommand,
  GraphDiff,
  IndexStatus,
  LevelPosition,
  LevelView,
  LevelViewMode,
  NodeDetails,
  NodeSource,
  WatchMessage,
} from '@flowcode/types';

import type { CodeApi } from '../lib/code-api';
import { CodeApiError } from '../lib/code-api';
import { LAYOUT_MODE } from '../lib/level-layout';
import type { LayoutMode, LevelLayout } from '../lib/level-layout';
import { WATCH_STATE } from '../lib/watch-socket';
import type { WatchState } from '../lib/watch-socket';

// ============================================================
//  Types
// ============================================================

export const LOAD_STATE = {
  IDLE: 'idle',
  LOADING: 'loading',
  READY: 'ready',
  ERROR: 'error',
} as const;

export type LoadState = (typeof LOAD_STATE)[keyof typeof LOAD_STATE];

/** What the store needs from outside. Tests pass fakes. */
export interface CodeCanvasDeps {
  api: CodeApi;
  /** Places the blocks of a level. */
  layout: (view: LevelView) => Promise<LevelLayout>;
  /** Waits between two polls of the index state. */
  sleep: (ms: number) => Promise<void>;
}

/** The node the side panel describes: the selected block, or the level's own node. */
export interface FocusState {
  nodeId: string;
  load: LoadState;
  details: NodeDetails | null;
  /** Null for a node with no text (project, folder) or while loading. */
  source: NodeSource | null;
  error: string | null;
}

/** An edit of the file in the code panel that is not saved yet. */
export interface DraftState {
  /** The node whose file is being edited. */
  nodeId: string;
  /** POSIX path of that file. */
  path: string;
  /** The edited text of the whole file. */
  text: string;
  /** Hash of the file the edit started from. */
  baseHash: string;
}

/** The file changed on disk under an unsaved edit: both versions wait for a choice. */
export interface ConflictState {
  path: string;
  /** The file on disk now. */
  diskText: string;
  diskHash: string;
}

export interface CodeCanvasState {
  /** State of the server's index, or null before the first answer. */
  index: IndexStatus | null;
  /** Why the index could not be read, or null. */
  indexError: string | null;

  /** ID of the level asked for. The loaded `level` may lag behind it while loading. */
  levelId: string | null;
  level: LevelView | null;
  levelLoad: LoadState;
  levelError: string | null;
  /** Where each block of the loaded level is drawn. */
  positions: Record<string, LevelPosition>;
  /** Corner points of the edges the layout routed, by lifted edge ID. */
  routes: Record<string, LevelPosition[]>;
  layoutMode: LayoutMode | null;
  /**
   * How the loaded level is shown. In the groups view `level` holds the level's virtual
   * groups as its blocks; in the other two it holds every block.
   */
  viewMode: LevelViewMode;
  /** The text of the level's filter box. Empty when nothing is filtered. */
  filter: string;

  /** ID of the selected block of the loaded level, or null. */
  selectedId: string | null;
  focus: FocusState | null;

  /** The last command that failed, for a message to the user. */
  commandError: string | null;

  /** The unsaved edit of the file in the code panel, or null. */
  draft: DraftState | null;
  /** Set when the edited file changed on disk; cleared by saving over it or discarding. */
  conflict: ConflictState | null;
  saving: boolean;
  /** Why the last save failed, when it was not a conflict. */
  saveError: string | null;

  /** State of the connection that brings changes of the files on disk. */
  watch: WatchState;
  /** What the last change on disk did to the graph, for the status bar. Null before any. */
  lastChange: { diff: GraphDiff; paths: string[]; tookMs: number; at: number } | null;
}

export interface CodeCanvasActions {
  /**
   * Performs a canvas command. This is the only way the UI changes the canvas, so every
   * action a user can take is a typed command.
   * @param command - The command. It is validated, so it may come from outside the UI.
   */
  dispatch: (command: CanvasCommand) => Promise<void>;
  /**
   * Waits for the server's index, then opens a level.
   * @param initialNodeId - The level to open; the project when omitted or unknown.
   * @param initialSelectId - A block of that level to select.
   * @param initialView - How to show that level.
   */
  boot: (
    initialNodeId?: string,
    initialSelectId?: string,
    initialView?: LevelViewMode,
  ) => Promise<void>;
  /**
   * Takes a message of the server's change stream. After a change on disk the open level
   * is read again; the selection, the view and the filter stay.
   */
  receive: (message: WatchMessage) => Promise<void>;
  /** Records the state of the connection to the change stream. */
  setWatch: (state: WatchState) => void;
  /**
   * Records what the code panel holds while the user types. It is not a command: nothing
   * is done until `save-source` or `discard-source`.
   * @param text - The edited text of the file in focus, or null when it equals the file.
   */
  setDraft: (text: string | null) => void;
}

export type CodeCanvasStore = StoreApi<CodeCanvasState & CodeCanvasActions>;

const POLL_MS = 500;

const INITIAL: CodeCanvasState = {
  index: null,
  indexError: null,
  levelId: null,
  level: null,
  levelLoad: LOAD_STATE.IDLE,
  levelError: null,
  positions: {},
  routes: {},
  layoutMode: null,
  viewMode: LEVEL_VIEW_MODE.DRAWING,
  filter: '',
  selectedId: null,
  focus: null,
  commandError: null,
  draft: null,
  conflict: null,
  saving: false,
  saveError: null,
  watch: WATCH_STATE.CONNECTING,
  lastChange: null,
};

// ============================================================
//  Store
// ============================================================

/**
 * Creates the code canvas store.
 * @param deps - The API client, the layout function and the poll timer.
 * @returns A vanilla Zustand store; bind it to React with `useStore`.
 */
export function createCodeCanvasStore(deps: CodeCanvasDeps): CodeCanvasStore {
  // A newer request makes the answers of older ones irrelevant.
  let levelRequest = 0;
  let focusRequest = 0;

  return createStore<CodeCanvasState & CodeCanvasActions>()((set, get) => {
    const waitForIndex = async (): Promise<IndexStatus | null> => {
      for (;;) {
        let status: IndexStatus;
        try {
          status = await deps.api.getIndex();
        } catch (error) {
          set({ indexError: messageOf(error) });
          return null;
        }
        set({ index: status, indexError: null });
        if (status.status !== INDEX_STATE.INDEXING) return status;
        await deps.sleep(POLL_MS);
      }
    };

    const loadFocus = async (): Promise<void> => {
      const { level, selectedId } = get();
      if (!level) {
        set({ focus: null });
        return;
      }
      const node =
        selectedId === null
          ? level.container
          : (level.blocks.find((block) => block.node.id === selectedId)?.node ?? level.container);
      const request = ++focusRequest;
      set({
        focus: {
          nodeId: node.id,
          load: LOAD_STATE.LOADING,
          details: null,
          source: null,
          error: null,
        },
      });

      try {
        const [details, source] = await Promise.all([
          deps.api.getNode(node.id),
          // The project and folders have no text of their own.
          node.range === null ? Promise.resolve(null) : deps.api.getSource(node.id),
        ]);
        if (request !== focusRequest) return;
        set({ focus: { nodeId: node.id, load: LOAD_STATE.READY, details, source, error: null } });
        // The file was read again while an edit of it is open: if it is no longer the file
        // the edit started from, someone else wrote it. Keep both and let the user choose.
        const { draft, conflict } = get();
        if (
          draft &&
          source &&
          conflict === null &&
          draft.path === source.path &&
          draft.baseHash !== source.hash
        ) {
          set({ conflict: { path: source.path, diskText: source.text, diskHash: source.hash } });
        }
        await markViewed(node.id, source !== null);
      } catch (error) {
        if (request !== focusRequest) return;
        set({
          focus: {
            nodeId: node.id,
            load: LOAD_STATE.ERROR,
            details: null,
            source: null,
            error: messageOf(error),
          },
        });
      }
    };

    /**
     * A change counts as looked at once its code is on screen in the side panel: the
     * selected block's, or the open node's own when it holds no blocks. Opening a file
     * does not count, because the reader has yet to see which of its blocks changed.
     */
    const markViewed = async (nodeId: string, hasCode: boolean): Promise<void> => {
      const { level, selectedId, index } = get();
      if (!level || !hasCode || (index?.unseenChanges ?? 0) === 0) return;
      const block = level.blocks.find((entry) => entry.node.id === nodeId);
      const selectedWithChanges = selectedId === nodeId && (block?.changes ?? 0) > 0;
      const leafLevel = level.container.id === nodeId && level.blocks.length === 0;
      if (!selectedWithChanges && !leafLevel) return;
      try {
        await markSeen(nodeId);
      } catch {
        // The mark stays; the next look at the block tries again.
      }
    };

    /** Tells the server changes were looked at and takes the marks off the open level. */
    const markSeen = async (nodeId: string | null): Promise<void> => {
      const { unseenChanges } = await deps.api.markSeen(nodeId);
      const { level, index } = get();
      set({
        ...(index ? { index: { ...index, unseenChanges } } : {}),
        ...(level
          ? {
              level: {
                ...level,
                blocks: level.blocks.map((block) => {
                  if (block.changes === undefined) return block;
                  if (nodeId !== null && block.node.id !== nodeId) return block;
                  const { changes: _seen, ...rest } = block;
                  return rest;
                }),
              },
            }
          : {}),
      });
    };

    const saveSource = async (nodeId: string, text: string, baseHash: string): Promise<void> => {
      set({ saving: true, saveError: null });
      try {
        const saved = await deps.api.saveSource(nodeId, text, baseHash);
        const { focus } = get();
        set({
          saving: false,
          draft: null,
          conflict: null,
          // Until the changed graph arrives the panel shows what was just written.
          ...(focus?.source && focus.source.path === saved.path
            ? { focus: { ...focus, source: { ...focus.source, text, hash: saved.hash } } }
            : {}),
        });
      } catch (error) {
        const conflict =
          error instanceof CodeApiError && error.code === SOURCE_CONFLICT
            ? SourceConflictSchema.safeParse(error.details)
            : null;
        if (!conflict?.success) {
          set({ saving: false, saveError: messageOf(error) });
          return;
        }
        // Nothing was written. The edit is kept beside the file as it is on disk now.
        set({
          saving: false,
          draft: { nodeId, path: conflict.data.path, text, baseHash },
          conflict: {
            path: conflict.data.path,
            diskText: conflict.data.text,
            diskHash: conflict.data.hash,
          },
        });
      }
    };

    const openLevel = async (
      nodeId: string,
      select?: string,
      view?: LevelViewMode,
    ): Promise<void> => {
      const request = ++levelRequest;
      const sameLevel = get().level?.container.id === nodeId;
      set({ levelId: nodeId, levelLoad: LOAD_STATE.LOADING, levelError: null });
      try {
        const level = await deps.api.getLevel(nodeId, view === LEVEL_VIEW_MODE.GROUPS);
        if (request !== levelRequest) return;
        const layout = await deps.layout(level);
        if (request !== levelRequest) return;
        const selectedId =
          select !== undefined && level.blocks.some((block) => block.node.id === select)
            ? select
            : null;
        set({
          level,
          positions: layout.positions,
          routes: layout.routes,
          layoutMode: layout.mode,
          levelLoad: LOAD_STATE.READY,
          viewMode: resolveViewMode(level, view),
          // A filter belongs to the level it was typed for.
          filter: sameLevel ? get().filter : '',
          selectedId,
        });
        await loadFocus();
      } catch (error) {
        if (request !== levelRequest) return;
        set({ levelLoad: LOAD_STATE.ERROR, levelError: messageOf(error) });
      }
    };

    const setPositions = async (
      levelId: string,
      positions: Record<string, LevelPosition>,
    ): Promise<void> => {
      const { level } = get();
      if (level?.container.id === levelId) {
        const merged = { ...get().positions, ...positions };
        const saved = { ...level.positions, ...positions };
        const pinned = level.blocks.every((block) => saved[block.node.id] !== undefined);
        set({
          positions: merged,
          // A route is only right for the positions it was computed with.
          routes: {},
          level: { ...level, positions: saved },
          layoutMode: pinned ? LAYOUT_MODE.SAVED : get().layoutMode,
        });
      }
      await deps.api.saveLayout(levelId, positions);
    };

    const setView = async (view: LevelViewMode): Promise<void> => {
      const { level, viewMode, selectedId } = get();
      if (!level || view === viewMode) return;
      const toGroups = view === LEVEL_VIEW_MODE.GROUPS;
      if (toGroups && !level.grouping) {
        set({ commandError: `${level.container.label} is not divided into groups` });
        return;
      }
      // The drawing and the list show the same blocks. The groups view shows other
      // blocks, so going to it or leaving it reads the level again.
      if (toGroups || viewMode === LEVEL_VIEW_MODE.GROUPS) {
        await openLevel(level.container.id, toGroups ? undefined : (selectedId ?? undefined), view);
      } else {
        set({ viewMode: view });
      }
    };

    const resetLayout = async (levelId: string): Promise<void> => {
      await deps.api.resetLayout(levelId, get().viewMode === LEVEL_VIEW_MODE.GROUPS);
      const { level } = get();
      if (level?.container.id !== levelId) return;
      const cleared: LevelView = { ...level, positions: {} };
      const layout = await deps.layout(cleared);
      if (get().level?.container.id !== levelId) return;
      set({
        level: cleared,
        positions: layout.positions,
        routes: layout.routes,
        layoutMode: layout.mode,
      });
    };

    const reindex = async (): Promise<void> => {
      set({ index: await deps.api.reindex(), indexError: null });
      const status = await waitForIndex();
      const { levelId, selectedId, viewMode } = get();
      if (status?.summary === null || status === null || levelId === null) return;

      await openLevel(levelId, selectedId ?? undefined, viewMode);
      // The open level may be gone: its file was deleted, or the symbol renamed.
      if (get().levelLoad === LOAD_STATE.ERROR && levelId !== status.rootId) {
        await openLevel(status.rootId);
      }
    };

    return {
      ...INITIAL,

      dispatch: async (input) => {
        const parsed = CanvasCommandSchema.safeParse(input);
        if (!parsed.success) {
          set({ commandError: `Invalid command: ${parsed.error.issues[0]?.message ?? ''}` });
          return;
        }
        const command = parsed.data;
        set({ commandError: null });
        try {
          switch (command.type) {
            case CANVAS_COMMAND.OPEN_LEVEL:
              await openLevel(command.nodeId, command.select, command.view);
              break;
            case CANVAS_COMMAND.SET_VIEW:
              await setView(command.view);
              break;
            case CANVAS_COMMAND.FILTER_LEVEL:
              set({ filter: command.text });
              break;
            case CANVAS_COMMAND.MARK_SEEN:
              await markSeen(command.nodeId);
              break;
            case CANVAS_COMMAND.SAVE_SOURCE:
              await saveSource(command.nodeId, command.text, command.baseHash);
              break;
            case CANVAS_COMMAND.DISCARD_SOURCE:
              set({ draft: null, conflict: null, saveError: null });
              await loadFocus();
              break;
            case CANVAS_COMMAND.SELECT_NODE: {
              const { level } = get();
              const known =
                command.nodeId === null ||
                (level?.blocks.some((block) => block.node.id === command.nodeId) ?? false);
              if (!known) {
                set({ commandError: `${String(command.nodeId)} is not a block of this level` });
                break;
              }
              if (get().selectedId === command.nodeId) break;
              set({ selectedId: command.nodeId });
              await loadFocus();
              break;
            }
            case CANVAS_COMMAND.SET_POSITIONS:
              await setPositions(command.levelId, command.positions);
              break;
            case CANVAS_COMMAND.RESET_LAYOUT:
              await resetLayout(command.levelId);
              break;
            case CANVAS_COMMAND.REINDEX:
              await reindex();
              break;
          }
        } catch (error) {
          set({ commandError: messageOf(error) });
        }
      },

      setWatch: (state) => {
        set({ watch: state });
      },

      setDraft: (text) => {
        const { focus, draft, conflict } = get();
        const source = focus?.source;
        if (!focus || !source) return;
        // An edit of another file is still open: the panel does not edit this one.
        if (draft && draft.path !== source.path) return;
        if (text === null || (text === source.text && conflict === null)) {
          if (draft) set({ draft: null, saveError: null });
          return;
        }
        set({
          draft: {
            nodeId: focus.nodeId,
            path: source.path,
            text,
            baseHash: draft?.baseHash ?? source.hash,
          },
        });
      },

      receive: async (message) => {
        set({ index: message.status, indexError: null });
        if (message.type !== WATCH_MESSAGE.GRAPH_CHANGED) return;
        set({
          lastChange: {
            diff: message.diff,
            paths: message.paths,
            tookMs: message.tookMs,
            at: Date.now(),
          },
        });

        const { levelId, selectedId, viewMode } = get();
        if (levelId === null) return;
        // The open level, or the selected block, may have a new ID: its file was renamed.
        const renamed = new Map(message.diff.moved.map((move) => [move.from, move.to]));
        const follow = (id: string): string => {
          const direct = renamed.get(id);
          if (direct !== undefined) return direct;
          const group = parseGroupId(id);
          const container = group ? renamed.get(group.containerId) : undefined;
          return group && container !== undefined ? createGroupId(container, group.key) : id;
        };
        await openLevel(
          follow(levelId),
          selectedId === null ? undefined : follow(selectedId),
          viewMode,
        );
        // The open level may be gone: its file was deleted, or the symbol renamed.
        if (get().levelLoad === LOAD_STATE.ERROR && levelId !== message.status.rootId) {
          await openLevel(message.status.rootId);
        }
      },

      boot: async (initialNodeId, initialSelectId, initialView) => {
        const status = await waitForIndex();
        if (!status || status.summary === null) return;
        await openLevel(initialNodeId ?? status.rootId, initialSelectId, initialView);
        // A link to a node that no longer exists falls back to the project.
        if (
          get().levelLoad === LOAD_STATE.ERROR &&
          initialNodeId !== undefined &&
          initialNodeId !== status.rootId
        ) {
          await openLevel(status.rootId);
        }
      },
    };
  });
}

/**
 * The view a loaded level is shown in. The groups view holds only when the level came
 * back as groups: a level that is not large has none, and is shown as it opens by itself.
 */
function resolveViewMode(level: LevelView, asked: LevelViewMode | undefined): LevelViewMode {
  const showsGroups = level.blocks.some((block) => block.node.kind === GROUP_KIND);
  if (showsGroups) return LEVEL_VIEW_MODE.GROUPS;
  if (asked === undefined || asked === LEVEL_VIEW_MODE.GROUPS) {
    return defaultLevelViewMode(level.blocks.length);
  }
  return asked;
}

/**
 * Tells whether a level is shown the way it opens when no view is asked for. The URL
 * leaves the view out then.
 */
export function isDefaultViewMode(level: LevelView, viewMode: LevelViewMode): boolean {
  return (
    viewMode !== LEVEL_VIEW_MODE.GROUPS && viewMode === defaultLevelViewMode(level.blocks.length)
  );
}

function messageOf(error: unknown): string {
  if (error instanceof CodeApiError) return error.message;
  return error instanceof Error ? error.message : String(error);
}
