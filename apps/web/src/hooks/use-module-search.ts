import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { ModuleDefinition, NodeCategory } from '@flowcode/types';

import { MODULE_INDEX } from '../data/module-index';

const DEBOUNCE_MS = 300;
const PYPI_MIN_QUERY_LENGTH = 3;

// ============================================================
//  PyPI Types
// ============================================================

export interface PyPIResult {
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly found: boolean;
}

// ============================================================
//  PyPI Search Helper
// ============================================================

/**
 * Searches PyPI for a package when not in the static index.
 * Uses the backend proxy: /api/v1/pypi/search/:package
 * @param query - The package name to search for.
 * @returns The PyPI result or null if not found.
 */
const searchPyPI = async (query: string): Promise<PyPIResult | null> => {
  try {
    const response = await fetch(`/api/v1/pypi/search/${encodeURIComponent(query)}`);
    if (!response.ok) return null;

    const data = (await response.json()) as {
      success: boolean;
      data: { info: { name: string; version: string; summary: string } };
    };

    if (!data.success) return null;

    return {
      name: data.data.info.name,
      version: data.data.info.version,
      description: data.data.info.summary,
      found: true,
    };
  } catch {
    return null;
  }
};

// ============================================================
//  Hook
// ============================================================

/**
 * Hook for searching / filtering the module library index.
 * Falls back to PyPI search when no static match is found and query length >= 3.
 * Returns filtered + sorted results and filter controls.
 */
export const useModuleSearch = () => {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<NodeCategory | null>(null);
  const [pypiResult, setPypiResult] = useState<PyPIResult | null>(null);
  const [pypiLoading, setPypiLoading] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pypiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  // ---- PyPI fallback search ----
  useEffect(() => {
    // Clear previous PyPI timer
    if (pypiTimerRef.current) clearTimeout(pypiTimerRef.current);

    // Reset PyPI state when query changes
    setPypiResult(null);
    setPypiLoading(false);

    // Only search PyPI when no static results and query is long enough
    const lowerQuery = debouncedQuery.toLowerCase().trim();
    if (results.length > 0 || lowerQuery.length < PYPI_MIN_QUERY_LENGTH) {
      return;
    }

    setPypiLoading(true);

    pypiTimerRef.current = setTimeout(() => {
      searchPyPI(lowerQuery)
        .then((result) => {
          setPypiResult(result);
          setPypiLoading(false);
        })
        .catch(() => {
          setPypiLoading(false);
        });
    }, DEBOUNCE_MS);

    return () => {
      if (pypiTimerRef.current) clearTimeout(pypiTimerRef.current);
    };
  }, [debouncedQuery, results.length]);

  return {
    query,
    debouncedQuery,
    activeCategory,
    results,
    resultCount: results.length,
    pypiResult,
    pypiLoading,
    handleQueryChange,
    handleCategoryChange,
  } as const;
};
