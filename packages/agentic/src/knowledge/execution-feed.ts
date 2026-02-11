import { nanoid } from 'nanoid';

import type { KnowledgeEntry, KnowledgeStore } from './knowledge-store';

// ============================================================
//  In-memory knowledge store (local dev / desktop fallback)
// ============================================================

/**
 * Creates an in-memory knowledge store that persists only for
 * the lifetime of the process. Used as the Phase 1C default
 * before PostgreSQL (cloud) or SQLite (desktop) are wired.
 */
export const createInMemoryKnowledgeStore = (): KnowledgeStore => {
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
//  Execution pattern types
// ============================================================

const PATTERN_TYPE = {
  MODULE_OUTPUT: 'module-output',
  PIPELINE_TIMING: 'pipeline-timing',
  PARAM_COMBO: 'param-combo',
} as const;

export type ExecutionPatternType = (typeof PATTERN_TYPE)[keyof typeof PATTERN_TYPE];

// ============================================================
//  Feed execution results into knowledge base
// ============================================================

interface ExecutionFeedInput {
  readonly moduleOutputs: ReadonlyArray<{
    moduleName: string;
    outputType: string;
  }>;
  readonly pipelinePattern: {
    moduleNames: readonly string[];
    durationMs: number;
  };
  readonly paramCombos: ReadonlyArray<{
    moduleName: string;
    params: Record<string, unknown>;
  }>;
}

/**
 * Stores execution results as knowledge entries for future
 * `predict_data_shape` calls and pipeline suggestions.
 *
 * @param store - The knowledge store to write to.
 * @param input - Execution results to store.
 */
export const feedExecutionResults = async (
  store: KnowledgeStore,
  input: ExecutionFeedInput,
): Promise<void> => {
  const promises: Promise<void>[] = [];

  // Module → output type mappings
  for (const mo of input.moduleOutputs) {
    promises.push(
      store.upsert({
        id: `kb_${nanoid(10)}`,
        patternType: PATTERN_TYPE.MODULE_OUTPUT,
        data: { moduleName: mo.moduleName, outputType: mo.outputType },
        createdAt: new Date().toISOString(),
      }),
    );
  }

  // Pipeline pattern → timing
  if (input.pipelinePattern.moduleNames.length > 0) {
    promises.push(
      store.upsert({
        id: `kb_${nanoid(10)}`,
        patternType: PATTERN_TYPE.PIPELINE_TIMING,
        data: {
          modules: input.pipelinePattern.moduleNames,
          durationMs: input.pipelinePattern.durationMs,
        },
        createdAt: new Date().toISOString(),
      }),
    );
  }

  // Param combos
  for (const pc of input.paramCombos) {
    promises.push(
      store.upsert({
        id: `kb_${nanoid(10)}`,
        patternType: PATTERN_TYPE.PARAM_COMBO,
        data: { moduleName: pc.moduleName, params: pc.params },
        createdAt: new Date().toISOString(),
      }),
    );
  }

  await Promise.all(promises);
};
