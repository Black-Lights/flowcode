import { describe, expect, it, vi } from 'vitest';

import type { AgentContext, ModuleDefinition } from '@flowcode/types';
import { createTestGraph } from '@flowcode/types';

import { createSearchModulesTool, searchModulesTool } from './search-modules';

// ============================================================
//  Helpers
// ============================================================

const makeContext = (): AgentContext => ({
  graph: createTestGraph(),
  artifacts: [],
  userId: 'u1',
  sessionId: 's1',
});

const makeModule = (overrides: Partial<ModuleDefinition>): ModuleDefinition => ({
  id: 'mod-test',
  name: 'test.module',
  displayName: 'Test Module',
  packageName: 'test',
  category: 'data-io',
  description: 'A test module for unit tests',
  defaultPorts: [],
  tags: ['test'],
  popularity: 50,
  ...overrides,
});

const SAMPLE_MODULES: ModuleDefinition[] = [
  makeModule({
    id: 'pandas-read-csv',
    name: 'pandas.read_csv',
    displayName: 'Read CSV',
    packageName: 'pandas',
    category: 'data-io',
    description: 'Load a CSV file into a DataFrame',
    tags: ['pandas', 'csv', 'data-loading'],
    popularity: 1,
  }),
  makeModule({
    id: 'pandas-dataframe-head',
    name: 'pandas.DataFrame.head',
    displayName: 'Head',
    packageName: 'pandas',
    category: 'data-transform',
    description: 'Get the first N rows of a DataFrame',
    tags: ['pandas', 'preview'],
    popularity: 10,
  }),
  makeModule({
    id: 'sklearn-train-test-split',
    name: 'sklearn.model_selection.train_test_split',
    displayName: 'Train/Test Split',
    packageName: 'scikit-learn',
    category: 'ml-model',
    description: 'Split arrays or matrices into random train and test subsets',
    tags: ['sklearn', 'split', 'train', 'test'],
    popularity: 5,
  }),
  makeModule({
    id: 'matplotlib-plot',
    name: 'matplotlib.pyplot.plot',
    displayName: 'Line Plot',
    packageName: 'matplotlib',
    category: 'visualization',
    description: 'Create a line plot visualization',
    tags: ['matplotlib', 'plot', 'chart'],
    popularity: 8,
  }),
];

// ============================================================
//  Tests
// ============================================================

describe('searchModulesTool (default instance)', () => {
  it('should have correct name and description', () => {
    expect(searchModulesTool.name).toBe('search_modules');
    expect(searchModulesTool.description).toContain('module library');
  });

  it('should return empty results with default (empty) module index', async () => {
    const result = (await searchModulesTool.execute({ query: 'pandas' }, makeContext())) as {
      results: unknown[];
    };

    expect(result.results).toHaveLength(0);
  });
});

describe('createSearchModulesTool', () => {
  it('should find modules by exact name match', async () => {
    const tool = createSearchModulesTool({ moduleIndex: SAMPLE_MODULES });
    const result = (await tool.execute({ query: 'pandas.read_csv' }, makeContext())) as {
      results: Array<{ name: string; score: number }>;
    };

    expect(result.results.length).toBeGreaterThan(0);
    expect(result.results[0]?.name).toBe('pandas.read_csv');
    expect(result.results[0]?.score).toBe(100);
  });

  it('should find modules by partial name match', async () => {
    const tool = createSearchModulesTool({ moduleIndex: SAMPLE_MODULES });
    const result = (await tool.execute({ query: 'pandas' }, makeContext())) as {
      results: Array<{ name: string; score: number }>;
    };

    expect(result.results.length).toBeGreaterThan(0);
    // Both pandas modules should be found
    const names = result.results.map((r) => r.name);
    expect(names).toContain('pandas.read_csv');
    expect(names).toContain('pandas.DataFrame.head');
  });

  it('should find modules by tag', async () => {
    const tool = createSearchModulesTool({ moduleIndex: SAMPLE_MODULES });
    const result = (await tool.execute({ query: 'chart' }, makeContext())) as {
      results: Array<{ name: string }>;
    };

    expect(result.results.length).toBeGreaterThan(0);
    expect(result.results[0]?.name).toBe('matplotlib.pyplot.plot');
  });

  it('should find modules by description', async () => {
    const tool = createSearchModulesTool({ moduleIndex: SAMPLE_MODULES });
    const result = (await tool.execute({ query: 'random train' }, makeContext())) as {
      results: Array<{ name: string }>;
    };

    expect(result.results.length).toBeGreaterThan(0);
  });

  it('should filter by category', async () => {
    const tool = createSearchModulesTool({ moduleIndex: SAMPLE_MODULES });
    const result = (await tool.execute(
      { query: 'pandas', category: 'data-io' },
      makeContext(),
    )) as { results: Array<{ name: string; category: string }> };

    expect(result.results.length).toBe(1);
    expect(result.results[0]?.category).toBe('data-io');
  });

  it('should respect limit parameter', async () => {
    const tool = createSearchModulesTool({ moduleIndex: SAMPLE_MODULES });
    const result = (await tool.execute({ query: 'pandas', limit: 1 }, makeContext())) as {
      results: unknown[];
    };

    expect(result.results).toHaveLength(1);
  });

  it('should return empty results for unmatched query', async () => {
    const tool = createSearchModulesTool({ moduleIndex: SAMPLE_MODULES });
    const result = (await tool.execute({ query: 'nonexistent_xyz' }, makeContext())) as {
      results: unknown[];
    };

    expect(result.results).toHaveLength(0);
  });

  it('should fall through to PyPI when no static results and searcher available', async () => {
    const pypiModule = makeModule({
      id: 'pypi-result',
      name: 'some_pypi_package',
      displayName: 'Some PyPI Package',
      category: 'custom',
    });
    const searchPyPI = vi.fn().mockResolvedValue([pypiModule]);

    const tool = createSearchModulesTool({
      moduleIndex: SAMPLE_MODULES,
      searchPyPI,
    });

    const result = (await tool.execute({ query: 'some_pypi_package' }, makeContext())) as {
      results: Array<{ name: string; score: number }>;
    };

    expect(searchPyPI).toHaveBeenCalledWith('some_pypi_package');
    expect(result.results.length).toBeGreaterThan(0);
    expect(result.results[0]?.name).toBe('some_pypi_package');
    expect(result.results[0]?.score).toBe(30); // Lower score for PyPI
  });

  it('should not call PyPI when static results exist', async () => {
    const searchPyPI = vi.fn().mockResolvedValue([]);

    const tool = createSearchModulesTool({
      moduleIndex: SAMPLE_MODULES,
      searchPyPI,
    });

    await tool.execute({ query: 'pandas' }, makeContext());

    expect(searchPyPI).not.toHaveBeenCalled();
  });

  it('should not call PyPI when query is too short', async () => {
    const searchPyPI = vi.fn().mockResolvedValue([]);

    const tool = createSearchModulesTool({
      moduleIndex: [],
      searchPyPI,
    });

    const result = (await tool.execute({ query: 'pd' }, makeContext())) as { results: unknown[] };

    expect(searchPyPI).not.toHaveBeenCalled();
    expect(result.results).toHaveLength(0);
  });

  it('should sort results by score descending, then by popularity', async () => {
    const tool = createSearchModulesTool({ moduleIndex: SAMPLE_MODULES });
    const result = (await tool.execute({ query: 'pandas' }, makeContext())) as {
      results: Array<{ name: string; score: number }>;
    };

    // Both should be name-includes matches (score 80)
    // pandas.read_csv has popularity 1 (higher rank, lower number) so comes first
    expect(result.results[0]?.name).toBe('pandas.read_csv');
  });
});
