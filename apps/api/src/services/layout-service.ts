import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import {
  LAYOUT_SIDECAR_PATH,
  LAYOUT_SIDECAR_VERSION,
  LayoutSidecarSchema,
  createGroupId,
  parseGroupId,
} from '@flowcode/types';
import type { LayoutSidecar, LevelPosition, NodeMove } from '@flowcode/types';

// ============================================================
//  Types
// ============================================================

export interface LayoutServiceOptions {
  /** The project folder. The sidecar is `.flowcode/layout.json` inside it. */
  root: string;
  /** Reports a sidecar that cannot be used. */
  warn?: (message: string) => void;
}

/**
 * Reads and writes the layout sidecar: where the user put each block. It is the only
 * thing FlowCode stores beside the code, keyed by node ID.
 */
export interface LayoutService {
  /** Absolute path of the sidecar file. */
  readonly path: string;
  /** The stored positions of the given nodes. Nodes with no stored position are left out. */
  getPositions(nodeIds: readonly string[]): Record<string, LevelPosition>;
  /**
   * Stores positions, replacing those already stored for the same nodes.
   * @returns The number of positions written.
   */
  setPositions(positions: Record<string, LevelPosition>): number;
  /**
   * Forgets the positions of the given nodes.
   * @returns The number of positions removed.
   */
  clearPositions(nodeIds: readonly string[]): number;
  /**
   * Gives stored positions the new IDs of nodes that moved, so a renamed file keeps its
   * place. A key is a block ID, a group ID, or a group ID and a block ID joined by `|`;
   * each part is renamed where it names a moved node or a group of one.
   * @returns The number of positions that were renamed.
   */
  rekey(moves: readonly NodeMove[]): number;
}

interface Loaded {
  positions: Map<string, LevelPosition>;
  /** Size and modification time of the file these positions were read from. */
  stamp: string | null;
  /** True when the file on disk exists but could not be used. */
  invalid: boolean;
}

// ============================================================
//  Service
// ============================================================

/**
 * Creates the layout service for a project folder. The file is read again whenever it
 * changes on disk, so an edit or a `git checkout` of the sidecar is picked up.
 * @param options - The project folder.
 * @returns The service.
 */
export function createLayoutService(options: LayoutServiceOptions): LayoutService {
  const path = resolve(options.root, LAYOUT_SIDECAR_PATH);
  const warn =
    options.warn ??
    ((message: string) => {
      console.warn(message);
    });
  let loaded: Loaded | null = null;

  const load = (): Loaded => {
    const stamp = stampOf(path);
    if (loaded && loaded.stamp === stamp) return loaded;

    const next: Loaded = { positions: new Map(), stamp, invalid: false };
    if (stamp !== null) {
      const parsed = readSidecar(path);
      if (parsed) {
        for (const [id, position] of Object.entries(parsed.positions)) {
          next.positions.set(id, position);
        }
      } else {
        next.invalid = true;
        warn(`Ignoring ${path}: it is not a FlowCode layout file`);
      }
    }
    loaded = next;
    return next;
  };

  const save = (current: Loaded): void => {
    mkdirSync(dirname(path), { recursive: true });
    if (current.invalid) {
      // Keep whatever the unreadable file held instead of writing over it.
      renameSync(path, `${path}.invalid`);
      current.invalid = false;
    }
    const sidecar: LayoutSidecar = {
      version: LAYOUT_SIDECAR_VERSION,
      positions: Object.fromEntries(
        [...current.positions.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
      ),
    };
    // Write beside the file and rename, so a crash never leaves half a file.
    const temporary = `${path}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(sidecar, null, 2)}\n`, 'utf8');
    renameSync(temporary, path);
    current.stamp = stampOf(path);
  };

  return {
    path,

    getPositions(nodeIds: readonly string[]): Record<string, LevelPosition> {
      const { positions } = load();
      const found: Record<string, LevelPosition> = {};
      for (const id of nodeIds) {
        const position = positions.get(id);
        if (position) found[id] = position;
      }
      return found;
    },

    setPositions(positions: Record<string, LevelPosition>): number {
      const entries = Object.entries(positions);
      if (entries.length === 0) return 0;
      const current = load();
      for (const [id, position] of entries) {
        current.positions.set(id, { x: round(position.x), y: round(position.y) });
      }
      save(current);
      return entries.length;
    },

    rekey(moves: readonly NodeMove[]): number {
      if (moves.length === 0) return 0;
      const target = new Map(moves.map((move) => [move.from, move.to]));
      const renamePart = (part: string): string => {
        const direct = target.get(part);
        if (direct !== undefined) return direct;
        const group = parseGroupId(part);
        const container = group ? target.get(group.containerId) : undefined;
        return group && container !== undefined ? createGroupId(container, group.key) : part;
      };

      const current = load();
      let renamed = 0;
      for (const [key, position] of [...current.positions.entries()]) {
        const next = key.split('|').map(renamePart).join('|');
        if (next === key) continue;
        current.positions.delete(key);
        current.positions.set(next, position);
        renamed += 1;
      }
      if (renamed > 0) save(current);
      return renamed;
    },

    clearPositions(nodeIds: readonly string[]): number {
      const current = load();
      let removed = 0;
      for (const id of nodeIds) {
        if (current.positions.delete(id)) removed += 1;
      }
      if (removed > 0) save(current);
      return removed;
    },
  };
}

function readSidecar(path: string): LayoutSidecar | null {
  try {
    const parsed = LayoutSidecarSchema.safeParse(JSON.parse(readFileSync(path, 'utf8')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Identifies a version of the file on disk, or null when there is no file. */
function stampOf(path: string): string | null {
  try {
    const stats = statSync(path);
    return `${String(stats.size)}:${String(stats.mtimeMs)}`;
  } catch {
    return null;
  }
}

/** Positions are stored to a tenth of a canvas unit, which keeps the file short and diffable. */
function round(value: number): number {
  return Math.round(value * 10) / 10;
}
