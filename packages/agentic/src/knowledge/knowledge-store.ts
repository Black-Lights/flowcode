import { AIServiceError } from '@flowcode/types';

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

export const createKnowledgeStore = (): KnowledgeStore => ({
  get(_id: string): Promise<KnowledgeEntry | undefined> {
    return Promise.reject(
      new AIServiceError('Not implemented — Phase 2B', { tool: 'knowledge_store' }),
    );
  },
  list(_patternType?: string): Promise<readonly KnowledgeEntry[]> {
    return Promise.reject(
      new AIServiceError('Not implemented — Phase 2B', { tool: 'knowledge_store' }),
    );
  },
  upsert(_entry: KnowledgeEntry): Promise<void> {
    return Promise.reject(
      new AIServiceError('Not implemented — Phase 2B', { tool: 'knowledge_store' }),
    );
  },
  remove(_id: string): Promise<void> {
    return Promise.reject(
      new AIServiceError('Not implemented — Phase 2B', { tool: 'knowledge_store' }),
    );
  },
});
