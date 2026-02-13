import { z } from 'zod';

import type { AgentContext, ModuleDefinition, Tool } from '@flowcode/types';

// ============================================================
//  Zod Schemas
// ============================================================

const inputSchema = z.object({
  query: z.string().min(1),
  category: z.string().optional(),
  limit: z.number().int().positive().default(10),
});

const outputSchema = z.object({
  results: z.array(
    z.object({
      moduleId: z.string(),
      name: z.string(),
      displayName: z.string(),
      category: z.string(),
      description: z.string(),
      score: z.number(),
    }),
  ),
});

// ============================================================
//  Scoring
// ============================================================

/**
 * Calculates a simple relevance score for a module against a query.
 * Exact name match > name contains > displayName > description > tags.
 *
 * @param mod - Module definition to score.
 * @param query - Search query string (already lowercased).
 * @returns Relevance score (0–100). Higher is better.
 */
function scoreModule(mod: ModuleDefinition, query: string): number {
  const name = mod.name.toLowerCase();
  const displayName = mod.displayName.toLowerCase();
  const description = mod.description.toLowerCase();
  const tags = mod.tags.map((t) => t.toLowerCase());

  if (name === query) return 100;
  if (name.includes(query)) return 80;
  if (displayName.includes(query)) return 70;
  if (tags.some((t) => t.includes(query))) return 60;
  if (description.includes(query)) return 40;

  return 0;
}

// ============================================================
//  Dependencies
// ============================================================

export interface SearchModulesDeps {
  /** Static module index (the 50 curated modules). */
  readonly moduleIndex: ReadonlyArray<ModuleDefinition>;
  /** Optional PyPI proxy search function. */
  readonly searchPyPI?: (query: string) => Promise<ReadonlyArray<ModuleDefinition>>;
}

// ============================================================
//  Factory
// ============================================================

/**
 * Creates the `search_modules` tool instance.
 *
 * Searches the static module index first by scoring against the query.
 * If no results are found and a PyPI searcher is available, falls through
 * to the PyPI proxy. Results are sorted by score descending.
 *
 * @param deps - Module index and optional PyPI search function.
 * @returns A Tool instance for searching modules.
 */
export const createSearchModulesTool = (deps: SearchModulesDeps): Tool => ({
  name: 'search_modules',
  description:
    'Searches the module library index by name, tags, or category. ' +
    'Falls through to PyPI proxy if no static results match.',
  inputSchema,
  outputSchema,

  async execute(input: unknown, _context: AgentContext): Promise<unknown> {
    const parsed = inputSchema.parse(input);
    const { query, category, limit } = parsed;
    const lowerQuery = query.toLowerCase();

    // 1. Filter and score static modules
    let candidates = [...deps.moduleIndex];

    // Category filter
    if (category) {
      const lowerCategory = category.toLowerCase();
      candidates = candidates.filter((m) => m.category.toLowerCase() === lowerCategory);
    }

    // Score and filter
    const scored = candidates
      .map((mod) => ({ mod, score: scoreModule(mod, lowerQuery) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score || a.mod.popularity - b.mod.popularity)
      .slice(0, limit);

    // 2. If we have results, return them
    if (scored.length > 0) {
      return {
        results: scored.map(({ mod, score }) => ({
          moduleId: mod.id,
          name: mod.name,
          displayName: mod.displayName,
          category: mod.category,
          description: mod.description,
          score,
        })),
      };
    }

    // 3. Fall through to PyPI if available and query is meaningful
    if (deps.searchPyPI && query.length >= 3) {
      const pypiResults = await deps.searchPyPI(query);
      return {
        results: pypiResults.slice(0, limit).map((mod) => ({
          moduleId: mod.id,
          name: mod.name,
          displayName: mod.displayName,
          category: mod.category,
          description: mod.description,
          score: 30, // Lower score for PyPI results
        })),
      };
    }

    // 4. No results
    return { results: [] };
  },
});

// ============================================================
//  Default Instance (empty module index — for backward compat / registry)
// ============================================================

/** Default tool instance with empty deps (no modules, no PyPI). */
export const searchModulesTool: Tool = createSearchModulesTool({
  moduleIndex: [],
});
