// ────────────────────────────────────────────────────────────
//  Response Cache — LRU with TTL
// ────────────────────────────────────────────────────────────

interface CacheEntry<T> {
  readonly data: T;
  readonly createdAt: number;
  readonly accessedAt: number;
  readonly key: string;
}

interface CacheConfig {
  /** Maximum number of entries. Default: 500 */
  readonly maxSize: number;
  /** Time-to-live in milliseconds. Default: 30 minutes */
  readonly ttlMs: number;
}

const DEFAULT_CACHE_CONFIG: CacheConfig = {
  maxSize: 500,
  ttlMs: 30 * 60 * 1_000, // 30 minutes
} as const;

/**
 * LRU cache with TTL for AI responses.
 *
 * Caching rules (from ai-service.instructions.md):
 * - Block generation: cached by moduleName+version — YES
 * - Connection validation: cached by port type pair — YES
 * - NL pipeline generation: NEVER cached (context-dependent)
 *
 * Key format examples:
 * - Block gen: "block:pandas.read_csv:1.5.3"
 * - Validation: "validate:dataframe→number"
 */
export const createResponseCache = <T>(config: Partial<CacheConfig> = {}) => {
  const fullConfig: CacheConfig = { ...DEFAULT_CACHE_CONFIG, ...config };
  const cache = new Map<string, CacheEntry<T>>();

  const isExpired = (entry: CacheEntry<T>): boolean => {
    return Date.now() - entry.createdAt > fullConfig.ttlMs;
  };

  /** Evict least-recently-accessed entry when at capacity */
  const evictLRU = (): void => {
    if (cache.size < fullConfig.maxSize) return;

    let oldestKey: string | null = null;
    let oldestAccess = Infinity;

    for (const [key, entry] of cache) {
      if (entry.accessedAt < oldestAccess) {
        oldestAccess = entry.accessedAt;
        oldestKey = key;
      }
    }

    if (oldestKey) cache.delete(oldestKey);
  };

  return {
    get(key: string): T | null {
      const entry = cache.get(key);
      if (!entry) return null;

      if (isExpired(entry)) {
        cache.delete(key);
        return null;
      }

      // Update access time for LRU
      cache.set(key, { ...entry, accessedAt: Date.now() });
      return entry.data;
    },

    set(key: string, data: T): void {
      evictLRU();
      cache.set(key, {
        data,
        createdAt: Date.now(),
        accessedAt: Date.now(),
        key,
      });
    },

    has(key: string): boolean {
      const entry = cache.get(key);
      if (!entry) return false;
      if (isExpired(entry)) {
        cache.delete(key);
        return false;
      }
      return true;
    },

    invalidate(key: string): boolean {
      return cache.delete(key);
    },

    clear(): void {
      cache.clear();
    },

    get size(): number {
      // Clean expired entries on size check
      for (const [key, entry] of cache) {
        if (isExpired(entry)) cache.delete(key);
      }
      return cache.size;
    },

    /** Generate cache key for block generation */
    blockKey(moduleName: string, version?: string): string {
      return `block:${moduleName}:${version ?? 'latest'}`;
    },

    /** Generate cache key for connection validation */
    validationKey(sourceType: string, targetType: string): string {
      return `validate:${sourceType}→${targetType}`;
    },
  };
};
