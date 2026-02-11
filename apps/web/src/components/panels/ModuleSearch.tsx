import { useCallback } from 'react';

import type { ModuleDefinition, NodeCategory } from '@flowcode/types';
import { NODE_CATEGORY } from '@flowcode/types';

import type { PyPIResult } from '../../hooks/use-module-search';
import { useModuleSearch } from '../../hooks/use-module-search';

// ============================================================
//  Category labels
// ============================================================

const CATEGORY_LABELS: Record<NodeCategory, string> = {
  [NODE_CATEGORY.DATA_IO]: 'Data I/O',
  [NODE_CATEGORY.DATA_TRANSFORM]: 'Transform',
  [NODE_CATEGORY.DATA_CLEAN]: 'Clean',
  [NODE_CATEGORY.ML_MODEL]: 'ML Models',
  [NODE_CATEGORY.ML_EVALUATE]: 'Evaluate',
  [NODE_CATEGORY.VISUALIZATION]: 'Viz',
  [NODE_CATEGORY.UTILITY]: 'Utility',
  [NODE_CATEGORY.CUSTOM]: 'Custom',
};

const SIDEBAR_CATEGORIES: NodeCategory[] = [
  NODE_CATEGORY.DATA_IO,
  NODE_CATEGORY.DATA_TRANSFORM,
  NODE_CATEGORY.DATA_CLEAN,
  NODE_CATEGORY.ML_MODEL,
  NODE_CATEGORY.ML_EVALUATE,
  NODE_CATEGORY.VISUALIZATION,
];

// ============================================================
//  Sub-components (kept in same file — they are small presentational pieces)
// ============================================================

interface CategoryButtonProps {
  category: NodeCategory;
  isActive: boolean;
  onClick: (cat: NodeCategory | null) => void;
}

const CategoryButton = ({ category, isActive, onClick }: CategoryButtonProps) => {
  const handleClick = useCallback(() => {
    onClick(isActive ? null : category);
  }, [category, isActive, onClick]);

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${
        isActive
          ? 'bg-accent-primary text-on-accent'
          : 'bg-surface-secondary text-secondary hover:bg-surface-tertiary'
      }`}
    >
      {CATEGORY_LABELS[category]}
    </button>
  );
};

interface ModuleResultItemProps {
  module: ModuleDefinition;
  query: string;
}

const ModuleResultItem = ({ module, query }: ModuleResultItemProps) => {
  const handleDragStart = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.dataTransfer.setData('application/flowcode-module', JSON.stringify(module));
      event.dataTransfer.effectAllowed = 'move';
    },
    [module],
  );

  // Highlight matching text in the display name
  const highlightedName = highlightMatch(module.displayName, query);

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      className="cursor-grab rounded-md border border-default bg-surface p-2 transition-colors hover:border-accent-primary hover:bg-surface-secondary active:cursor-grabbing"
    >
      <div className="flex items-center gap-2">
        <span
          className="inline-block h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: `var(--color-${module.category})` }}
        />
        <span
          className="truncate text-sm font-medium text-primary"
          dangerouslySetInnerHTML={{ __html: highlightedName }}
        />
      </div>
      <p className="mt-0.5 truncate text-xs text-tertiary">{module.name}</p>
      <p className="mt-0.5 line-clamp-2 text-xs text-secondary">{module.description}</p>
    </div>
  );
};

// ============================================================
//  PyPI draggable result
// ============================================================

/**
 * Build a synthetic ModuleDefinition from a PyPI result so it can
 * be dropped onto the canvas with the same mechanism as static modules.
 */
const pypiToModuleDefinition = (pypi: PyPIResult): ModuleDefinition => ({
  id: `pypi-${pypi.name}`,
  name: pypi.name,
  displayName: pypi.name,
  packageName: pypi.name,
  category: NODE_CATEGORY.CUSTOM,
  description: pypi.description,
  defaultPorts: [
    {
      id: 'input-0',
      label: 'Input',
      direction: 'input',
      dataType: 'any',
      required: false,
      description: 'Generic input',
    },
    {
      id: 'output-0',
      label: 'Output',
      direction: 'output',
      dataType: 'any',
      required: false,
      description: 'Generic output',
    },
  ],
  defaultParameters: [],
  tags: ['pypi', 'dynamic'],
  popularity: 100,
});

interface PyPIResultItemProps {
  pypiResult: PyPIResult;
}

const PyPIResultItem = ({ pypiResult }: PyPIResultItemProps) => {
  const handleDragStart = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      const mod = pypiToModuleDefinition(pypiResult);
      event.dataTransfer.setData('application/flowcode-module', JSON.stringify(mod));
      // Signal to the drop handler that this is a dynamic PyPI module needing AI enrichment
      event.dataTransfer.setData(
        'application/flowcode-pypi',
        JSON.stringify({ name: pypiResult.name, version: pypiResult.version }),
      );
      event.dataTransfer.effectAllowed = 'move';
    },
    [pypiResult],
  );

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      className="cursor-grab rounded-md border border-indigo-300 bg-indigo-500/10 p-2 transition-colors hover:border-accent-primary active:cursor-grabbing"
    >
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-indigo-500 px-2 py-0.5 text-xs font-medium text-white">
          Dynamic
        </span>
        <span className="truncate text-sm font-medium text-primary">{pypiResult.name}</span>
        <span className="text-xs text-tertiary">v{pypiResult.version}</span>
      </div>
      <p className="mt-1 line-clamp-2 text-xs text-secondary">{pypiResult.description}</p>
    </div>
  );
};

// ============================================================
//  Props
// ============================================================

interface ModuleSearchProps {
  /** Optional extra CSS class. */
  className?: string;
}

// ============================================================
//  Component
// ============================================================

export const ModuleSearch = ({ className = '' }: ModuleSearchProps) => {
  const {
    query,
    activeCategory,
    results,
    resultCount,
    pypiResult,
    pypiLoading,
    handleQueryChange,
    handleCategoryChange,
  } = useModuleSearch();

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      handleQueryChange(e.target.value);
    },
    [handleQueryChange],
  );

  return (
    <div className={`flex h-full flex-col gap-3 p-3 ${className}`}>
      {/* Search input */}
      <div className="relative">
        <svg
          className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-tertiary"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={2}
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
          />
        </svg>
        <input
          id="module-search"
          name="module-search"
          type="text"
          value={query}
          onChange={handleInputChange}
          placeholder="Search modules…"
          className="w-full rounded-md border border-default bg-surface-secondary py-1.5 pl-8 pr-3 text-sm text-primary placeholder-tertiary outline-none focus:border-accent-primary"
        />
      </div>

      {/* Category filter chips */}
      <div className="flex flex-wrap gap-1">
        {SIDEBAR_CATEGORIES.map((cat) => (
          <CategoryButton
            key={cat}
            category={cat}
            isActive={activeCategory === cat}
            onClick={handleCategoryChange}
          />
        ))}
      </div>

      {/* Result count */}
      <p className="text-xs text-tertiary">
        {String(resultCount)} module{resultCount === 1 ? '' : 's'} found
      </p>

      {/* Results list */}
      <div className="flex-1 space-y-2 overflow-y-auto">
        {results.map((mod) => (
          <ModuleResultItem key={mod.id} module={mod} query={query} />
        ))}
        {resultCount === 0 && !pypiLoading && !pypiResult && (
          <p className="py-8 text-center text-sm text-tertiary">No modules match your search.</p>
        )}

        {/* PyPI loading indicator */}
        {pypiLoading && (
          <div className="py-4 text-center text-xs text-tertiary">Searching PyPI…</div>
        )}

        {/* PyPI result */}
        {pypiResult && (
          <div className="mt-2 border-t border-default pt-2">
            <p className="mb-2 text-xs font-semibold text-secondary">Found on PyPI</p>
            <PyPIResultItem pypiResult={pypiResult} />
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================
//  Helpers
// ============================================================

/** Simple substring highlight — returns HTML string. */
function highlightMatch(text: string, query: string): string {
  if (query.trim().length === 0) return escapeHtml(text);
  const escapedQuery = escapeRegExp(query.trim());
  const regex = new RegExp(`(${escapedQuery})`, 'gi');
  return escapeHtml(text).replace(
    regex,
    '<mark class="bg-accent-primary/20 text-primary">$1</mark>',
  );
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
