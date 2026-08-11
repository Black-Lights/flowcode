import { nanoid } from 'nanoid';

export interface KnowledgeEntry {
  readonly id: string;
  readonly patternType: string;
  readonly data: unknown;
  readonly createdAt: string;
}

/**
 * Cloud: PostgreSQL. Desktop: SQLite.
 * Concrete adapter injected at runtime.
 */
export interface KnowledgeStore {
  get(id: string): Promise<KnowledgeEntry | undefined>;
  list(patternType?: string): Promise<readonly KnowledgeEntry[]>;
  upsert(entry: KnowledgeEntry): Promise<void>;
  remove(id: string): Promise<void>;
}

// ============================================================
//  Pattern Type Constants
// ============================================================

export const KNOWLEDGE_PATTERN_TYPE = {
  MODULE_PREFERENCE: 'module-preference',
  PIPELINE_STRUCTURE: 'pipeline-structure',
  PARAMETER_DEFAULT: 'parameter-default',
  FILE_TYPE_HABIT: 'file-type-habit',
  MODULE_OUTPUT: 'module-output',
  PIPELINE_TIMING: 'pipeline-timing',
  PARAM_COMBO: 'param-combo',
} as const;

export type KnowledgePatternType =
  (typeof KNOWLEDGE_PATTERN_TYPE)[keyof typeof KNOWLEDGE_PATTERN_TYPE];

// ============================================================
//  Default Factory — In-Memory Store
// ============================================================

/**
 * Creates an in-memory knowledge store. This is the default when
 * no database adapter is provided (e.g. local dev, desktop app).
 *
 * For cloud environments, inject a Prisma-backed store instead.
 */
export const createKnowledgeStore = (): KnowledgeStore => {
  const entries = new Map<string, KnowledgeEntry>();

  return {
    get(id: string): Promise<KnowledgeEntry | undefined> {
      return Promise.resolve(entries.get(id));
    },

    list(patternType?: string): Promise<readonly KnowledgeEntry[]> {
      const all = [...entries.values()];
      if (!patternType) return Promise.resolve(all);
      return Promise.resolve(all.filter((e) => e.patternType === patternType));
    },

    upsert(entry: KnowledgeEntry): Promise<void> {
      entries.set(entry.id, entry);
      return Promise.resolve();
    },

    remove(id: string): Promise<void> {
      entries.delete(id);
      return Promise.resolve();
    },
  };
};

// ============================================================
//  Helper — Create Knowledge Entry
// ============================================================

/** Convenience factory for building a knowledge entry with auto-generated ID. */
export const createKnowledgeEntry = (
  patternType: KnowledgePatternType,
  data: unknown,
): KnowledgeEntry => ({
  id: `kb_${nanoid(10)}`,
  patternType,
  data,
  createdAt: new Date().toISOString(),
});
