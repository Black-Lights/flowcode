import { useCallback, useMemo, useRef, useState } from 'react';

import type { ModuleDefinition, NodeCategory } from '@flowcode/types';

import { MODULE_INDEX } from '../data/module-index';

const DEBOUNCE_MS = 300;

/**
 * Hook for searching / filtering the module library index.
 * Returns filtered + sorted results and filter controls.
 */
export const useModuleSearch = () => {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<NodeCategory | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ---- debounced query setter ----
  const handleQueryChange = useCallback((value: string) => {
    setQuery(value);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setDebouncedQuery(value);
    }, DEBOUNCE_MS);
  }, []);

  // ---- category filter toggle ----
  const handleCategoryChange = useCallback((category: NodeCategory | null) => {
    setActiveCategory(category);
  }, []);

  // ---- filter + sort ----
  const results: ModuleDefinition[] = useMemo(() => {
    const lowerQuery = debouncedQuery.toLowerCase().trim();

    return MODULE_INDEX.filter((mod) => {
      // category filter
      if (activeCategory && mod.category !== activeCategory) return false;

      // text search (against name, displayName, tags, description)
      if (lowerQuery.length === 0) return true;

      return (
        mod.name.toLowerCase().includes(lowerQuery) ||
        mod.displayName.toLowerCase().includes(lowerQuery) ||
        mod.description.toLowerCase().includes(lowerQuery) ||
        mod.tags.some((tag) => tag.toLowerCase().includes(lowerQuery))
      );
    }).sort((a, b) => {
      // Sort: lower popularity number = higher rank
      if (a.popularity !== b.popularity) return a.popularity - b.popularity;
      return a.displayName.localeCompare(b.displayName);
    });
  }, [debouncedQuery, activeCategory]);

  return {
    query,
    debouncedQuery,
    activeCategory,
    results,
    resultCount: results.length,
    handleQueryChange,
    handleCategoryChange,
  } as const;
};
