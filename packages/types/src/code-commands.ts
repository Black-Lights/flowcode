import { z } from 'zod';

import { LevelPositionSchema, LevelViewModeSchema } from './code-level';
import type { LevelPosition, LevelViewMode } from './code-level';

// ============================================================
//  Const Objects (Not Enums!)
// ============================================================

/**
 * Everything a user can do on the code canvas. The UI performs an action only by
 * dispatching one of these, so the same command can later come from an agent.
 */
export const CANVAS_COMMAND = {
  OPEN_LEVEL: 'open-level',
  SELECT_NODE: 'select-node',
  SET_POSITIONS: 'set-positions',
  RESET_LAYOUT: 'reset-layout',
  REINDEX: 'reindex',
  SET_VIEW: 'set-view',
  FILTER_LEVEL: 'filter-level',
  MARK_SEEN: 'mark-seen',
  SAVE_SOURCE: 'save-source',
  DISCARD_SOURCE: 'discard-source',
} as const;

export type CanvasCommandType = (typeof CANVAS_COMMAND)[keyof typeof CANVAS_COMMAND];

// ============================================================
//  Interfaces
// ============================================================

/** Show the children of a container node: descend, ascend or jump. */
export interface OpenLevelCommand {
  type: typeof CANVAS_COMMAND.OPEN_LEVEL;
  /** ID of the node whose children to show. */
  nodeId: string;
  /** ID of a block of that level to select once it is shown. */
  select?: string;
  /** How to show the level. When omitted: a list for a large level, the drawing otherwise. */
  view?: LevelViewMode;
}

/** Select one block of the current level, or clear the selection with null. */
export interface SelectNodeCommand {
  type: typeof CANVAS_COMMAND.SELECT_NODE;
  nodeId: string | null;
}

/** Store where blocks of a level sit. */
export interface SetPositionsCommand {
  type: typeof CANVAS_COMMAND.SET_POSITIONS;
  /** ID of the level's container node. */
  levelId: string;
  positions: Record<string, LevelPosition>;
}

/** Forget the stored positions of a level and lay it out automatically again. */
export interface ResetLayoutCommand {
  type: typeof CANVAS_COMMAND.RESET_LAYOUT;
  /** ID of the level's container node. */
  levelId: string;
}

/** Read the project folder again and rebuild the graph. */
export interface ReindexCommand {
  type: typeof CANVAS_COMMAND.REINDEX;
}

/** Show the open level another way: as a drawing, as a list, or in its virtual groups. */
export interface SetViewCommand {
  type: typeof CANVAS_COMMAND.SET_VIEW;
  view: LevelViewMode;
}

/**
 * Narrow the open level to the blocks whose name holds every word of a text. The other
 * blocks stay where they are and are dimmed. An empty text shows everything again.
 */
export interface FilterLevelCommand {
  type: typeof CANVAS_COMMAND.FILTER_LEVEL;
  text: string;
}

/**
 * Say that changes on disk were looked at, so their blocks are no longer marked: those in
 * one node or virtual group, or every change in the project with null.
 */
export interface MarkSeenCommand {
  type: typeof CANVAS_COMMAND.MARK_SEEN;
  nodeId: string | null;
}

/**
 * Write the edited file of a node. Nothing is written when the file changed on disk since
 * `baseHash` was read; the canvas then shows both versions.
 */
export interface SaveSourceCommand {
  type: typeof CANVAS_COMMAND.SAVE_SOURCE;
  /** A node of the file to write. */
  nodeId: string;
  /** The new text of the whole file. */
  text: string;
  /** Hash of the file the edit started from. */
  baseHash: string;
}

/** Drop the unsaved edit of the file in the code panel and show the file on disk. */
export interface DiscardSourceCommand {
  type: typeof CANVAS_COMMAND.DISCARD_SOURCE;
}

export type CanvasCommand =
  | OpenLevelCommand
  | SelectNodeCommand
  | SetPositionsCommand
  | ResetLayoutCommand
  | ReindexCommand
  | SetViewCommand
  | FilterLevelCommand
  | MarkSeenCommand
  | SaveSourceCommand
  | DiscardSourceCommand;

// ============================================================
//  Zod Schemas (Mirror Every Interface)
// ============================================================

export const OpenLevelCommandSchema = z.object({
  type: z.literal(CANVAS_COMMAND.OPEN_LEVEL),
  nodeId: z.string().min(1),
  select: z.string().min(1).optional(),
  view: LevelViewModeSchema.optional(),
});

export const SelectNodeCommandSchema = z.object({
  type: z.literal(CANVAS_COMMAND.SELECT_NODE),
  nodeId: z.string().min(1).nullable(),
});

export const SetPositionsCommandSchema = z.object({
  type: z.literal(CANVAS_COMMAND.SET_POSITIONS),
  levelId: z.string().min(1),
  positions: z.record(z.string().min(1), LevelPositionSchema),
});

export const ResetLayoutCommandSchema = z.object({
  type: z.literal(CANVAS_COMMAND.RESET_LAYOUT),
  levelId: z.string().min(1),
});

export const ReindexCommandSchema = z.object({
  type: z.literal(CANVAS_COMMAND.REINDEX),
});

export const SetViewCommandSchema = z.object({
  type: z.literal(CANVAS_COMMAND.SET_VIEW),
  view: LevelViewModeSchema,
});

export const FilterLevelCommandSchema = z.object({
  type: z.literal(CANVAS_COMMAND.FILTER_LEVEL),
  text: z.string().max(200),
});

export const MarkSeenCommandSchema = z.object({
  type: z.literal(CANVAS_COMMAND.MARK_SEEN),
  nodeId: z.string().min(1).nullable(),
});

export const SaveSourceCommandSchema = z.object({
  type: z.literal(CANVAS_COMMAND.SAVE_SOURCE),
  nodeId: z.string().min(1),
  text: z.string(),
  baseHash: z.string().min(1),
});

export const DiscardSourceCommandSchema = z.object({
  type: z.literal(CANVAS_COMMAND.DISCARD_SOURCE),
});

export const CanvasCommandSchema = z.discriminatedUnion('type', [
  OpenLevelCommandSchema,
  SelectNodeCommandSchema,
  SetPositionsCommandSchema,
  ResetLayoutCommandSchema,
  ReindexCommandSchema,
  SetViewCommandSchema,
  FilterLevelCommandSchema,
  MarkSeenCommandSchema,
  SaveSourceCommandSchema,
  DiscardSourceCommandSchema,
]);

// ============================================================
//  Type Guards
// ============================================================

/**
 * Checks if the given data is a valid canvas command.
 * @param data - Unknown data to validate.
 * @returns True if the data is a valid CanvasCommand.
 */
export function isCanvasCommand(data: unknown): data is CanvasCommand {
  return CanvasCommandSchema.safeParse(data).success;
}
