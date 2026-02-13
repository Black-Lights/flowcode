import type { FlowNode } from '@flowcode/types';

// ============================================================
//  Types
// ============================================================

/**
 * Represents a single Python import statement.
 *
 * Two forms supported:
 *   - `import pandas as pd`         → { module: 'pandas', alias: 'pd' }
 *   - `from sklearn.metrics import accuracy_score`
 *       → { module: 'sklearn.metrics', name: 'accuracy_score' }
 */
export interface PythonImport {
  /** The module to import from (e.g., 'pandas', 'sklearn.metrics'). */
  readonly module: string;
  /** The specific name to import (e.g., 'accuracy_score'). Undefined = import whole module. */
  readonly name?: string;
  /** Optional alias (e.g., 'pd' for pandas). */
  readonly alias?: string;
}

// ============================================================
//  Constants
// ============================================================

/**
 * Well-known aliases for common data-science packages.
 * Matches community conventions (PEP 8 / common usage).
 */
const STANDARD_ALIASES: Record<string, string> = {
  pandas: 'pd',
  numpy: 'np',
  matplotlib: 'plt',
  'matplotlib.pyplot': 'plt',
  seaborn: 'sns',
  tensorflow: 'tf',
  'plotly.express': 'px',
} as const;

/**
 * Python standard library modules — used for PEP 8 import grouping.
 * These are placed before third-party imports.
 */
const STDLIB_MODULES = new Set([
  'abc',
  'builtins',
  'collections',
  'contextlib',
  'copy',
  'csv',
  'datetime',
  'functools',
  'glob',
  'hashlib',
  'io',
  'itertools',
  'json',
  'logging',
  'math',
  'operator',
  'os',
  'pathlib',
  'pickle',
  're',
  'shutil',
  'string',
  'sys',
  'tempfile',
  'time',
  'typing',
  'warnings',
]);

// ============================================================
//  Public API
// ============================================================

/**
 * Parses a single node's `moduleName` into a PythonImport object.
 *
 * Strategy:
 *   - "pandas" → `import pandas as pd`
 *   - "pandas.read_csv" → `from pandas import read_csv`
 *   - "sklearn.model_selection.train_test_split" → `from sklearn.model_selection import train_test_split`
 *   - "matplotlib.pyplot.plot" → `import matplotlib.pyplot as plt` (aliased parent)
 *
 * @param moduleName - The dotted module name from FlowNodeData.moduleName.
 */
export const parseImport = (moduleName: string): PythonImport => {
  const parts = moduleName.split('.');

  if (parts.length === 1) {
    // Top-level module: "pandas" → import pandas as pd
    const mod = parts[0] ?? moduleName;
    const alias = STANDARD_ALIASES[mod];
    return alias ? { module: mod, alias } : { module: mod };
  }

  // Instance method call: "pandas.DataFrame.merge" → just import pandas as pd
  // Detect class names (PascalCase segments like DataFrame, Series, Figure)
  const hasClassSegment = parts.some(
    (p, i) => i > 0 && i < parts.length - 1 && /^[A-Z]/.test(p),
  );
  if (hasClassSegment) {
    const topLevel = parts[0] ?? moduleName;
    const alias = STANDARD_ALIASES[topLevel];
    return alias ? { module: topLevel, alias } : { module: topLevel };
  }

  // Multi-segment: check if the parent module has a standard alias
  // e.g., "matplotlib.pyplot.plot" → parent is "matplotlib.pyplot" → alias "plt"
  const name = parts[parts.length - 1] ?? '';
  const parentModule = parts.slice(0, -1).join('.');

  if (STANDARD_ALIASES[parentModule]) {
    return {
      module: parentModule,
      alias: STANDARD_ALIASES[parentModule],
    };
  }

  // Standard from-import: from sklearn.model_selection import train_test_split
  return { module: parentModule, name };
};

/**
 * Collects all imports from an array of nodes.
 */
export const collectImports = (nodes: FlowNode[]): PythonImport[] => {
  return nodes.map((node) => parseImport(node.data.moduleName));
};

/**
 * Deduplicates imports by combining identical modules.
 *
 * - Whole-module imports (`import X`) are deduplicated by module name.
 * - From-imports from the same module get merged into sorted name list.
 * - If a whole-module import exists for a module, from-imports for that module are dropped.
 */
export const deduplicateImports = (imports: PythonImport[]): PythonImport[] => {
  const wholeModuleImports = new Map<string, PythonImport>();
  const fromImportGroups = new Map<string, Set<string>>();

  for (const imp of imports) {
    if (imp.name) {
      // from X import Y
      const existing = fromImportGroups.get(imp.module);
      if (existing) {
        existing.add(imp.name);
      } else {
        fromImportGroups.set(imp.module, new Set([imp.name]));
      }
    } else {
      // import X [as alias]
      if (!wholeModuleImports.has(imp.module)) {
        wholeModuleImports.set(imp.module, imp);
      }
    }
  }

  const result: PythonImport[] = [];

  // Whole-module imports first
  for (const imp of wholeModuleImports.values()) {
    result.push(imp);
  }

  // Then from-imports, expanding back to individual PythonImport objects
  for (const [module, names] of fromImportGroups) {
    // If we also have a whole-module import for this module, skip the from-imports
    if (wholeModuleImports.has(module)) continue;

    for (const name of [...names].sort()) {
      result.push({ module, name });
    }
  }

  return result;
};

/**
 * Formats an array of PythonImport objects into a Python import block string.
 *
 * Output order (PEP 8 / isort convention):
 *   1. Standard library imports (json, os, pickle, etc.)
 *   2. Third-party whole-module imports (import pandas as pd)
 *   3. Third-party from-imports (from sklearn.metrics import accuracy_score)
 *
 * Groups are separated by blank lines.
 */
export const formatImportBlock = (imports: PythonImport[]): string => {
  const stdlib: string[] = [];
  const thirdPartyWhole: string[] = [];
  const thirdPartyFrom: string[] = [];

  for (const imp of imports) {
    const topLevel = imp.module.split('.')[0] ?? imp.module;
    const isStdlib = STDLIB_MODULES.has(topLevel);

    if (imp.name) {
      const line = `from ${imp.module} import ${imp.name}`;
      if (isStdlib) {
        stdlib.push(line);
      } else {
        thirdPartyFrom.push(line);
      }
    } else if (imp.alias) {
      const line = `import ${imp.module} as ${imp.alias}`;
      if (isStdlib) {
        stdlib.push(line);
      } else {
        thirdPartyWhole.push(line);
      }
    } else {
      const line = `import ${imp.module}`;
      if (isStdlib) {
        stdlib.push(line);
      } else {
        thirdPartyWhole.push(line);
      }
    }
  }

  // Sort each group alphabetically
  stdlib.sort();
  thirdPartyWhole.sort();
  thirdPartyFrom.sort();

  const groups = [stdlib, thirdPartyWhole, thirdPartyFrom].filter((g) => g.length > 0);
  return groups.map((g) => g.join('\n')).join('\n\n');
};

/**
 * High-level function: collect, deduplicate, and format all imports for a set of nodes.
 *
 * @param nodes - All nodes to generate imports for.
 * @returns A formatted Python import block string.
 */
export const resolveImports = (nodes: FlowNode[]): string => {
  const raw = collectImports(nodes);
  const deduped = deduplicateImports(raw);
  return formatImportBlock(deduped);
};
