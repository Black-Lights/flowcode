# FlowCode — Phase 1C: Code Generation & Execution — Implementation Guide

### The Complete Step-by-Step Blueprint for Weeks 12–15

**Version 2.1 — February 2026**

---

## WHY THIS DOCUMENT EXISTS

Phase 1C transforms FlowCode from an AI-powered visual canvas into a **working development environment**. After Phase 1C, a user can build a pipeline visually, generate clean Python code, run it inside a Docker sandbox, view real-time output, and export the result as a standalone `.py` file. This is the phase where FlowCode becomes **launchable** — every phase after is enhancement.

This document turns the high-level Phase 1C description (Dev Pipeline §9), the Phase 1C Context document, and research into modern code generation, sandbox execution, and IDE integration patterns into **exact, actionable tasks** with file paths, code patterns, acceptance criteria, and the order they must be done in.

**Companion documents:**

- `Phase_1C_Context.md` — scope overview, skeleton file inventory, architecture decisions
- `FlowCode_Dev_Pipeline_V2.1_Agentic_v2.md` — master pipeline doc (§9 for Phase 1C, §2 for AI architecture)
- `FlowCode_Coding_Standards.md` — coding conventions that apply to all code

---

## TABLE OF CONTENTS

1. [Prerequisites & Starting State](#1-prerequisites--starting-state)
2. [Week 12: Code Generation Engine (naming, imports, transpiler)](#2-week-12-code-generation-engine)
3. [Week 13: Code Viewer, Canvas↔Code Sync & Agentic Tools](#3-week-13-code-viewer-canvascode-sync--agentic-tools)
4. [Week 14: Execution Backend (Docker Sandbox, API, WebSocket)](#4-week-14-execution-backend)
5. [Week 15: Execution Frontend, Export & Polish](#5-week-15-execution-frontend-export--polish)
6. [Phase 1C Deliverables Checklist](#6-phase-1c-deliverables-checklist)
7. [Phase 1C Success Metrics](#7-phase-1c-success-metrics)
8. [What Happens After Phase 1C](#8-what-happens-after-phase-1c)

---

## 1. Prerequisites & Starting State

### 1.1 Where Phase 1B Left Off

**Branch:** `feat/phase-1c-code-gen-execution` (branched from `main` after Phase 1B merge + `v0.3.0` tag)
**Build status:** Green — `pnpm build`, `pnpm lint`, `pnpm test` all pass (382 tests, 13/13 turbo tasks)

**What exists and works (from Phases 0 → 1B):**

| Component           | Location                            | Status                                                                                                                                        |
| ------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Canvas + Blocks** | `apps/web/src/components/canvas/`   | 20 components, drag-drop, selection, expand/collapse, confidence badges                                                                       |
| **Graph Engine**    | `packages/graph-engine/src/`        | `topologicalSort`, `findCycles`, `getExecutionOrder`, `resolveNodeDependencies`, `resolvePackageDependencies`, `validateGraph` — 11 functions |
| **AI Client**       | `packages/ai-client/src/`           | Claude provider, model router, response cache, 3 prompt templates                                                                             |
| **Agentic Layer**   | `packages/agentic/src/`             | ReAct loop, planner/executor/observer, tool registry, 4 real tools + 12 stubs                                                                 |
| **Artifact System** | `artifact-store.ts` + UI components | Full CRUD, validation reports, confidence scores, display panel                                                                               |
| **Quota System**    | `quota-store.ts` + rate limiter     | Per-user token tracking, QuotaBar UI, tier system                                                                                             |
| **Stores (6)**      | `apps/web/src/stores/`              | canvas, history, project, ui, artifact, quota                                                                                                 |
| **API Routes (5)**  | `apps/api/src/routes/`              | health, AI generate, AI validate, quota, PyPI search                                                                                          |
| **Module Index**    | `apps/web/src/data/module-index.ts` | 50 curated + dynamic PyPI discovery                                                                                                           |
| **Types**           | `packages/types/src/`               | Graph schema, artifacts (including CodePreview + ExecutionSummary), AI provider, tools, errors, quota, WebSocket message types, env config    |

**What exists as Phase 1C stubs (to implement now):**

| Stub                               | Location                                           | Phase 1C Action                            |
| ---------------------------------- | -------------------------------------------------- | ------------------------------------------ |
| `@flowcode/code-gen` — 4 stubs     | `packages/code-gen/src/*.ts`                       | Implement full transpiler, imports, naming |
| `generate_code` tool               | `packages/agentic/src/tools/generate-code.ts`      | Implement AI glue-code generation          |
| `predict_data_shape` tool          | `packages/agentic/src/tools/predict-data-shape.ts` | Implement data shape prediction            |
| `validate_pipeline` tool           | `packages/agentic/src/tools/validate-pipeline.ts`  | Implement full pipeline validation         |
| `execution-service.ts`             | `apps/api/src/services/execution-service.ts`       | Implement Docker sandbox execution         |
| `execution.ts` routes              | `apps/api/src/routes/execution.ts`                 | Implement execution API endpoints          |
| Console tab                        | AppShell bottom panel                              | Wire real stdout/stderr streaming          |
| Code preview artifact factory      | `createCodePreviewArtifact` — exists, not wired    | Produce before execution                   |
| Execution summary artifact factory | `createExecutionSummary` — exists, not wired       | Produce after execution                    |

### 1.2 Phase 1C Scope (from Dev Pipeline §9)

**Pipeline Doc Tasks 53–68**, reorganized into 4 weekly sprints:

| Week | Focus                                      | Pipeline Tasks         |
| ---- | ------------------------------------------ | ---------------------- |
| 12   | Code Generation Engine (transpiler core)   | 53, 54, 55             |
| 13   | Code Viewer, Sync & Agentic Tools          | 56, 57, 58, 59         |
| 14   | Execution Backend (Docker, API, WebSocket) | 60, 61, 65             |
| 15   | Execution Frontend, Export & Polish        | 62, 63, 64, 66, 67, 68 |

### 1.3 Dependencies Graph

```
Week 12 (code-gen core):
  naming.ts ──→ transpiler.ts
  imports.ts ──→ transpiler.ts
  graph-engine (topologicalSort) ──→ transpiler.ts
  graph-engine (resolvePackageDependencies) ──→ transpiler.ts

Week 13 (code viewer + agentic tools):
  transpiler.ts ──→ CodeViewer component (via API)
  transpiler.ts ──→ generate_code tool
  transpiler.ts ──→ code preview artifact
  graph-engine (validateGraph) ──→ validate_pipeline tool
  AIProvider ──→ predict_data_shape tool, generate_code tool (glue code)

Week 14 (execution backend):
  transpiler.ts ──→ execution-service.ts (generates code to execute)
  resolvePackageDependencies ──→ execution-service.ts (pip install)
  @fastify/websocket ──→ execution streaming routes
  Docker ──→ execution-service.ts (sandbox)

Week 15 (execution frontend):
  WebSocket ──→ execution-store.ts ──→ Console panel
  execution-service.ts ──→ execution summary artifact
  execution summary ──→ knowledge base feed
```

### 1.4 Environment Setup

```bash
# 1. Ensure you're on the Phase 1C branch
git checkout feat/phase-1c-code-gen-execution

# 2. Install NEW dependencies for Phase 1C
# apps/web — Monaco Editor for code viewer + ANSI rendering
cd apps/web
pnpm add @monaco-editor/react ansi-to-html

# apps/api — Docker container management
cd ../../apps/api
pnpm add dockerode
pnpm add -D @types/dockerode

# 3. Set up new environment variables (add to .env)
FLOWCODE_ENABLE_EXECUTION=true
FLOWCODE_DOCKER_IMAGE=flowcode-sandbox:python3.11
FLOWCODE_EXECUTION_TIMEOUT_MS=120000
FLOWCODE_EXECUTION_MEMORY_MB=512
FLOWCODE_EXECUTION_CPU_QUOTA=50

# 4. Verify everything still works
pnpm build && pnpm test && pnpm lint
# Expected: 382 tests, 13/13 turbo tasks, 0 lint errors

# 5. Ensure Docker Desktop is running
docker --version
```

### 1.5 Architecture Locked Decisions (Do NOT Change)

From Phase 0 ADRs — these constrain Phase 1C implementation:

| ADR     | Decision               | Phase 1C Constraint                                                         |
| ------- | ---------------------- | --------------------------------------------------------------------------- |
| ADR-001 | React Flow for canvas  | Block highlighting during code sync uses React Flow selection API           |
| ADR-005 | AIProvider abstraction | Glue code generation goes through `AIProvider` — NEVER call Claude directly |
| ADR-006 | ReAct loop pattern     | `generate_code` tool integrates into existing agentic loop                  |
| ADR-007 | Artifact verification  | Code preview + execution summary are typed artifacts in the artifact store  |
| ADR-008 | nanoid(10) for IDs     | All new entities (execution IDs, etc.) use `nanoid(10)`                     |
| ADR-010 | Quota tiers            | Execution may share quota with AI calls or have separate limits             |

### 1.6 Browser-Safe Import Rules (Critical — Learned in Phase 1B)

**Vite dev mode does NOT tree-shake barrel imports.** Importing `@flowcode/agentic` or `@flowcode/ai-client` in browser code eagerly evaluates ALL re-exported modules, crashing from Node.js APIs (`node:fs`, etc.).

**Phase 1C rules:**

- `@flowcode/code-gen` is a **server-side package** — NEVER import it in `apps/web` browser code
- Generated Python code comes to the frontend via API response (e.g., `POST /api/v1/code/generate`)
- The frontend calls the API, which does `import { transpileGraph } from '@flowcode/code-gen'` on the server side
- If browser code needs a utility from a server package, create a local copy in `apps/web/src/lib/`

---

## 2. Week 12: Code Generation Engine

**Goal:** Build the complete `@flowcode/code-gen` package — the graph-to-Python transpiler. After this week, any valid `FlowGraph` can be converted into clean, readable, runnable Python code with correct imports and readable variable names.

**Pipeline Tasks:** 53 (transpiler), 54 (imports), 55 (naming)

---

### Task 12.1: Variable Naming Strategy — `naming.ts`

**Why first:** Pure functions with zero dependencies. Easy to test, and both the transpiler and import resolver depend on consistent naming.

**File:** `packages/code-gen/src/naming.ts`

**What to implement:**

```typescript
// packages/code-gen/src/naming.ts
import type { FlowNode } from '@flowcode/types';

/**
 * Generates a readable Python variable name from a node's module name and a
 * numeric index for disambiguation.
 *
 * Strategy:
 *   1. Take the last segment of the dotted module name
 *      "sklearn.model_selection.train_test_split" → "train_test_split"
 *   2. Prefix with an abbreviation of the data type it returns
 *      data‐frame → "df_", model → "model_", array → "arr_", etc.
 *   3. Append the index: "df_read_csv_1"
 *   4. Sanitize: replace non‐alphanumeric with "_", collapse multiple "_"
 *
 * @param node    The FlowNode whose output variable is being named.
 * @param index   A 1-based disambiguation index (e.g., 2nd read_csv node → 2).
 * @returns A valid Python identifier like "df_read_csv_1".
 */
export const generateVariableName = (node: FlowNode, index: number): string => {
  const moduleName = node.data.moduleName;
  const baseName = extractBaseName(moduleName);
  const prefix = inferPrefix(node);
  const sanitized = sanitizeName(`${prefix}${baseName}`);
  return `${sanitized}_${index}`;
};

/**
 * Extracts the last dotted segment of a module name.
 * "pandas.read_csv" → "read_csv"
 * "sklearn.ensemble.RandomForestClassifier" → "RandomForestClassifier"
 */
export const extractBaseName = (moduleName: string): string => {
  const parts = moduleName.split('.');
  const last = parts[parts.length - 1] ?? moduleName;
  return last;
};

/**
 * Infers a short prefix from the primary output port's data type.
 */
export const inferPrefix = (node: FlowNode): string => {
  const outputPort = node.data.ports.find((p) => p.direction === 'output');
  if (!outputPort) return '';

  const PREFIX_MAP: Record<string, string> = {
    dataframe: 'df_',
    series: 'sr_',
    array: 'arr_',
    number: 'val_',
    string: 'str_',
    boolean: 'flag_',
    model: 'model_',
    tensor: 'tensor_',
    image: 'img_',
    dict: 'dict_',
    file: 'file_',
    any: '',
  } as const;

  return PREFIX_MAP[outputPort.dataType] ?? '';
};

/**
 * Sanitizes a string into a valid Python identifier.
 * - Lowercases everything
 * - Replaces non-alphanumeric characters with underscores
 * - Collapses consecutive underscores
 * - Strips leading/trailing underscores
 * - Prefixes with underscore if starts with a digit
 */
export const sanitizeName = (name: string): string => {
  let result = name
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^_+/, '')
    .replace(/_+$/, '');

  if (/^\d/.test(result)) {
    result = `_${result}`;
  }

  return result || 'var';
};

/**
 * Python reserved keywords — variable names cannot clash with these.
 */
const PYTHON_KEYWORDS = new Set([
  'False',
  'None',
  'True',
  'and',
  'as',
  'assert',
  'async',
  'await',
  'break',
  'class',
  'continue',
  'def',
  'del',
  'elif',
  'else',
  'except',
  'finally',
  'for',
  'from',
  'global',
  'if',
  'import',
  'in',
  'is',
  'lambda',
  'nonlocal',
  'not',
  'or',
  'pass',
  'raise',
  'return',
  'try',
  'while',
  'with',
  'yield',
]);

/**
 * Ensures a variable name does not clash with Python reserved keywords.
 * If it does, appends an underscore (PEP 8 convention).
 */
export const escapeKeyword = (name: string): string => {
  return PYTHON_KEYWORDS.has(name) ? `${name}_` : name;
};
```

**Tests to write — `naming.test.ts`:**

```typescript
// packages/code-gen/src/naming.test.ts
import { describe, it, expect } from 'vitest';
import {
  generateVariableName,
  extractBaseName,
  sanitizeName,
  inferPrefix,
  escapeKeyword,
} from './naming';
import type { FlowNode } from '@flowcode/types';

// Helper to create a minimal FlowNode for tests
const makeNode = (moduleName: string, outputDataType = 'dataframe'): FlowNode => ({
  id: 'test_001',
  type: 'block',
  position: { x: 0, y: 0 },
  data: {
    moduleName,
    label: 'Test',
    description: '',
    category: 'utility',
    ports: [
      {
        id: 'out_0',
        label: 'output',
        direction: 'output',
        dataType: outputDataType,
        required: true,
        description: '',
      },
    ],
    parameters: [],
    aiGenerated: false,
    cached: false,
  },
});

describe('extractBaseName', () => {
  it('extracts last segment from dotted module', () => {
    expect(extractBaseName('pandas.read_csv')).toBe('read_csv');
  });
  it('handles deeply nested modules', () => {
    expect(extractBaseName('sklearn.model_selection.train_test_split')).toBe('train_test_split');
  });
  it('returns single-segment names as-is', () => {
    expect(extractBaseName('numpy')).toBe('numpy');
  });
});

describe('sanitizeName', () => {
  it('lowercases and cleans special chars', () => {
    expect(sanitizeName('RandomForest-Classifier!')).toBe('randomforest_classifier');
  });
  it('collapses multiple underscores', () => {
    expect(sanitizeName('a___b')).toBe('a_b');
  });
  it('prefixes digit-leading names', () => {
    expect(sanitizeName('3dplot')).toBe('_3dplot');
  });
  it('returns "var" for empty input', () => {
    expect(sanitizeName('')).toBe('var');
  });
});

describe('inferPrefix', () => {
  it('returns df_ for dataframe output', () => {
    expect(inferPrefix(makeNode('pandas.read_csv', 'dataframe'))).toBe('df_');
  });
  it('returns model_ for model output', () => {
    expect(inferPrefix(makeNode('sklearn.RandomForest', 'model'))).toBe('model_');
  });
  it('returns empty for "any" type', () => {
    expect(inferPrefix(makeNode('util.identity', 'any'))).toBe('');
  });
});

describe('generateVariableName', () => {
  it('generates df_read_csv_1 for pandas.read_csv', () => {
    expect(generateVariableName(makeNode('pandas.read_csv'), 1)).toBe('df_read_csv_1');
  });
  it('generates model_randomforestclassifier_2', () => {
    expect(
      generateVariableName(makeNode('sklearn.ensemble.RandomForestClassifier', 'model'), 2),
    ).toBe('model_randomforestclassifier_2');
  });
});

describe('escapeKeyword', () => {
  it('appends underscore to Python keywords', () => {
    expect(escapeKeyword('class')).toBe('class_');
    expect(escapeKeyword('import')).toBe('import_');
  });
  it('does not modify non-keywords', () => {
    expect(escapeKeyword('data')).toBe('data');
  });
});
```

**Acceptance criteria:**

- [ ] `generateVariableName(pandasReadCsvNode, 1)` → `"df_read_csv_1"`
- [ ] `sanitizeName("Random Forest!")` → `"random_forest"`
- [ ] Python keywords escaped with trailing underscore
- [ ] Empty/degenerate input handled gracefully
- [ ] Tests: 12+ cases covering all helper functions

**Commit:** `feat(code-gen): implement variable naming strategy with prefix inference and sanitization`

---

### Task 12.2: Import Resolution — `imports.ts`

**Why now:** The transpiler needs formatted import statements. Build this before the transpiler so it's available.

**File:** `packages/code-gen/src/imports.ts`

**What to implement:**

```typescript
// packages/code-gen/src/imports.ts
import type { FlowNode } from '@flowcode/types';

/**
 * Represents a single Python import statement.
 *
 * Two forms supported:
 *   - `import pandas as pd`         → { module: 'pandas', alias: 'pd' }
 *   - `from sklearn.metrics import accuracy_score`
 *       → { module: 'sklearn.metrics', name: 'accuracy_score' }
 */
export interface PythonImport {
  /** The module to import from (e.g., 'pandas', 'sklearn.metrics') */
  readonly module: string;
  /** The specific name to import (e.g., 'accuracy_score'). Undefined = import whole module */
  readonly name?: string;
  /** Optional alias (e.g., 'pd' for pandas) */
  readonly alias?: string;
}

/**
 * Well-known aliases for common data-science packages.
 * These match community conventions (PEP 8 / common usage).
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
 * Parses a single node's `moduleName` into one or more PythonImport objects.
 *
 * Strategy:
 *   - "pandas.read_csv" → `from pandas import read_csv`
 *   - "pandas" → `import pandas as pd`
 *   - "sklearn.model_selection.train_test_split" → `from sklearn.model_selection import train_test_split`
 *   - "matplotlib.pyplot.plot" → `from matplotlib.pyplot import plot`
 *
 * @param moduleName - The dotted module name from FlowNodeData.moduleName
 */
export const parseImport = (moduleName: string): PythonImport => {
  const parts = moduleName.split('.');
  if (parts.length === 1) {
    // Top-level module: "pandas" → import pandas as pd
    const mod = parts[0]!;
    return {
      module: mod,
      alias: STANDARD_ALIASES[mod],
    };
  }

  // Multi-segment: "sklearn.model_selection.train_test_split"
  // → from sklearn.model_selection import train_test_split
  const name = parts[parts.length - 1]!;
  const parentModule = parts.slice(0, -1).join('.');

  // Check if the parent is a known aliased module
  // e.g., "matplotlib.pyplot.plot" → parent is "matplotlib.pyplot"
  // We import the parent with alias and use it as method call
  if (STANDARD_ALIASES[parentModule]) {
    return {
      module: parentModule,
      alias: STANDARD_ALIASES[parentModule],
    };
  }

  return {
    module: parentModule,
    name,
  };
};

/**
 * Collects all imports from an array of nodes.
 */
export const collectImports = (nodes: FlowNode[]): PythonImport[] => {
  return nodes.map((node) => parseImport(node.data.moduleName));
};

/**
 * Deduplicates imports by combining identical modules.
 * If two nodes import from the same parent but different names,
 * they become a single `from X import a, b` line.
 *
 * Priority order when deduplicating:
 *   1. Whole-module imports (`import X`) stay separate
 *   2. From-imports from the same module get merged
 */
export const deduplicateImports = (imports: PythonImport[]): PythonImport[] => {
  // Separate whole-module imports from from-imports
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
    // If we also have a whole-module import for this, skip the from-imports
    // (the whole import suffices and the user calls module.function())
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
 * Output order:
 *   1. stdlib imports (json, os, pickle, etc.)
 *   2. Third-party whole-module imports (import pandas as pd)
 *   3. Third-party from-imports (from sklearn.metrics import accuracy_score)
 *
 * Groups are separated by blank lines (PEP 8 / isort convention).
 */
export const formatImportBlock = (imports: PythonImport[]): string => {
  const STDLIB_MODULES = new Set([
    'json',
    'os',
    'sys',
    'math',
    're',
    'csv',
    'pathlib',
    'pickle',
    'collections',
    'itertools',
    'functools',
    'typing',
    'io',
    'datetime',
    'time',
    'hashlib',
    'copy',
    'logging',
    'warnings',
    'abc',
    'string',
    'builtins',
    'operator',
    'contextlib',
    'tempfile',
    'shutil',
    'glob',
  ]);

  const stdlib: string[] = [];
  const thirdPartyWhole: string[] = [];
  const thirdPartyFrom: string[] = [];

  for (const imp of imports) {
    const topLevel = imp.module.split('.')[0] ?? imp.module;
    const isStdlib = STDLIB_MODULES.has(topLevel);

    if (imp.name) {
      // from X import Y
      const line = `from ${imp.module} import ${imp.name}`;
      if (isStdlib) stdlib.push(line);
      else thirdPartyFrom.push(line);
    } else if (imp.alias) {
      // import X as Y
      const line = `import ${imp.module} as ${imp.alias}`;
      if (isStdlib) stdlib.push(line);
      else thirdPartyWhole.push(line);
    } else {
      // import X
      const line = `import ${imp.module}`;
      if (isStdlib) stdlib.push(line);
      else thirdPartyWhole.push(line);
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
 * High-level function: collect, deduplicate, and format all imports for a graph.
 */
export const resolveImports = (nodes: FlowNode[]): string => {
  const raw = collectImports(nodes);
  const deduped = deduplicateImports(raw);
  return formatImportBlock(deduped);
};
```

**Tests to write — `imports.test.ts`:**

```typescript
// packages/code-gen/src/imports.test.ts
import { describe, it, expect } from 'vitest';
import {
  parseImport,
  collectImports,
  deduplicateImports,
  formatImportBlock,
  resolveImports,
} from './imports';
import type { FlowNode } from '@flowcode/types';

const makeNode = (moduleName: string): FlowNode => ({
  id: 'test_001',
  type: 'block',
  position: { x: 0, y: 0 },
  data: {
    moduleName,
    label: 'Test',
    description: '',
    category: 'utility',
    ports: [],
    parameters: [],
    aiGenerated: false,
    cached: false,
  },
});

describe('parseImport', () => {
  it('parses top-level module with known alias', () => {
    expect(parseImport('pandas')).toEqual({ module: 'pandas', alias: 'pd' });
  });

  it('parses top-level module without alias', () => {
    expect(parseImport('xgboost')).toEqual({ module: 'xgboost' });
  });

  it('parses dotted module as from-import', () => {
    expect(parseImport('pandas.read_csv')).toEqual({ module: 'pandas', name: 'read_csv' });
  });

  it('parses deeply nested module', () => {
    expect(parseImport('sklearn.model_selection.train_test_split')).toEqual({
      module: 'sklearn.model_selection',
      name: 'train_test_split',
    });
  });

  it('handles matplotlib.pyplot as aliased whole-module import', () => {
    expect(parseImport('matplotlib.pyplot.plot')).toEqual({
      module: 'matplotlib.pyplot',
      alias: 'plt',
    });
  });
});

describe('deduplicateImports', () => {
  it('merges from-imports from same module', () => {
    const result = deduplicateImports([
      { module: 'sklearn.metrics', name: 'accuracy_score' },
      { module: 'sklearn.metrics', name: 'f1_score' },
    ]);
    expect(result).toHaveLength(2);
    expect(result.map((i) => i.name)).toEqual(['accuracy_score', 'f1_score']);
  });

  it('deduplicates identical whole-module imports', () => {
    const result = deduplicateImports([
      { module: 'pandas', alias: 'pd' },
      { module: 'pandas', alias: 'pd' },
    ]);
    expect(result).toHaveLength(1);
  });
});

describe('formatImportBlock', () => {
  it('separates stdlib from third-party with blank line', () => {
    const output = formatImportBlock([{ module: 'json' }, { module: 'pandas', alias: 'pd' }]);
    expect(output).toContain('import json');
    expect(output).toContain('import pandas as pd');
    expect(output.indexOf('import json')).toBeLessThan(output.indexOf('import pandas'));
  });

  it('formats from-imports correctly', () => {
    const output = formatImportBlock([{ module: 'sklearn.metrics', name: 'accuracy_score' }]);
    expect(output).toBe('from sklearn.metrics import accuracy_score');
  });
});

describe('resolveImports', () => {
  it('produces a complete import block from nodes', () => {
    const nodes = [makeNode('pandas.read_csv'), makeNode('sklearn.metrics.accuracy_score')];
    const result = resolveImports(nodes);
    expect(result).toContain('from pandas import read_csv');
    expect(result).toContain('from sklearn.metrics import accuracy_score');
  });
});
```

**Acceptance criteria:**

- [ ] `parseImport('pandas')` → `{ module: 'pandas', alias: 'pd' }`
- [ ] `parseImport('sklearn.model_selection.train_test_split')` → from-import with parent module
- [ ] Standard aliases applied for `pandas`, `numpy`, `matplotlib`, `seaborn`, `tensorflow`
- [ ] Deduplication merges same-module from-imports, removes duplicate whole-module imports
- [ ] PEP 8 / isort-style grouping: stdlib → third-party whole → third-party from
- [ ] Tests: 14+ cases covering parse, dedup, format, and integration

**Commit:** `feat(code-gen): implement import resolution with PEP 8 grouping and standard aliases`

---

### Task 12.3: Graph-to-Python Transpiler — `transpiler.ts`

**Why now:** This is the core of Phase 1C. It depends on naming.ts, imports.ts, and `topologicalSort` from graph-engine.

**File:** `packages/code-gen/src/transpiler.ts`

**Design decisions:**

1. **Topological order:** Use `topologicalSort()` from `@flowcode/graph-engine` to determine execution order
2. **Per-block code generation:** Each node generates a Python statement like `df_read_csv_1 = pd.read_csv("data.csv")`
3. **Connection mapping:** For each edge, the target node's input variable is the source node's output variable
4. **Glue code slots:** When the transpiler detects a type mismatch it cannot resolve deterministically, it inserts a `# TODO: AI glue code needed` comment — the `generate_code` agentic tool fills these in
5. **Header comment:** Every generated file starts with a `# Generated by FlowCode` header with timestamp and pipeline name
6. **Block mappings:** Track which lines correspond to which node IDs (for canvas↔code sync)

**What to implement:**

```typescript
// packages/code-gen/src/transpiler.ts
import type { FlowGraph, FlowNode, FlowEdge } from '@flowcode/types';
import { topologicalSort } from '@flowcode/graph-engine';
import { resolveImports } from './imports';
import { generateVariableName, escapeKeyword, extractBaseName } from './naming';
import { resolvePackageDependencies } from '@flowcode/graph-engine';

/**
 * Maps a node ID to the line range it occupies in the generated code.
 * Used for canvas ↔ code bidirectional sync.
 */
export interface BlockMapping {
  readonly nodeId: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly variableName: string;
}

/**
 * The result of transpiling a FlowGraph into Python.
 */
export interface TranspileResult {
  /** The complete Python source code */
  readonly code: string;
  /** Maps each node to its line range in the generated code */
  readonly blockMappings: BlockMapping[];
  /** List of pip packages required to run the code */
  readonly requirements: string[];
  /** Lines where AI glue code is needed (type mismatch markers) */
  readonly glueCodeSlots: Array<{
    line: number;
    sourceNodeId: string;
    targetNodeId: string;
    message: string;
  }>;
}

/**
 * Transpiles a FlowGraph into executable Python code.
 *
 * Algorithm:
 *   1. Validate: check for cycles (reject), check for empty graph
 *   2. Sort nodes topologically (source → sink)
 *   3. Assign variable names using naming strategy
 *   4. Generate import block using import resolver
 *   5. For each node in order:
 *      a. Look up incoming edges → determine input variable names
 *      b. Generate the Python statement for this node's operation
 *      c. Track the line range for block mapping
 *   6. Assemble: header + imports + blank line + node code blocks
 *   7. Return code + blockMappings + requirements + glue code slots
 *
 * @param graph  The complete FlowGraph to transpile.
 * @returns TranspileResult with code, mappings, and metadata.
 * @throws GraphValidationError if the graph has cycles or is invalid.
 */
export const transpileGraph = (graph: FlowGraph): TranspileResult => {
  if (graph.nodes.length === 0) {
    return { code: '# Empty pipeline\n', blockMappings: [], requirements: [], glueCodeSlots: [] };
  }

  // 1. Sort topologically — throws if cycles exist
  const sortedNodes = topologicalSort(graph.nodes, graph.edges);

  // 2. Assign variable names
  const variableNames = assignVariableNames(sortedNodes);

  // 3. Build edge lookup: targetNodeId+targetHandle → source variable name
  const edgeLookup = buildEdgeLookup(graph.edges, variableNames);

  // 4. Generate imports
  const importBlock = resolveImports(sortedNodes);

  // 5. Generate header
  const header = generateHeader(graph.name);

  // 6. Generate code per node
  const blockMappings: BlockMapping[] = [];
  const glueCodeSlots: TranspileResult['glueCodeSlots'] = [];
  const codeLines: string[] = [];

  // Header + imports occupy lines first
  const headerLines = header.split('\n');
  const importLines = importBlock ? importBlock.split('\n') : [];
  let currentLine = headerLines.length + (importLines.length > 0 ? importLines.length + 2 : 1); // +2 for blank lines

  for (const node of sortedNodes) {
    const varName = variableNames.get(node.id);
    if (!varName) continue;

    const nodeCode = generateNodeCode(node, varName, edgeLookup, graph);
    const nodeLines = nodeCode.code.split('\n');

    const startLine = currentLine + 1; // 1-based
    const endLine = startLine + nodeLines.length - 1;

    blockMappings.push({ nodeId: node.id, startLine, endLine, variableName: varName });

    if (nodeCode.needsGlueCode) {
      glueCodeSlots.push({
        line: startLine,
        sourceNodeId: nodeCode.needsGlueCode.sourceNodeId,
        targetNodeId: node.id,
        message: nodeCode.needsGlueCode.message,
      });
    }

    codeLines.push(nodeCode.code);
    codeLines.push(''); // blank line between blocks
    currentLine = endLine + 1; // +1 for blank line
  }

  // 7. Resolve requirements
  const requirements = resolvePackageDependencies(sortedNodes);

  // 8. Assemble final code
  const parts = [header];
  if (importBlock) {
    parts.push('');
    parts.push(importBlock);
  }
  parts.push('');
  parts.push('');
  parts.push(...codeLines);

  const code = parts.join('\n').trimEnd() + '\n';

  return { code, blockMappings, requirements, glueCodeSlots };
};

// ============================================================
//  Internal Helpers
// ============================================================

/** Assigns variable names to all nodes using the naming strategy. */
const assignVariableNames = (sortedNodes: FlowNode[]): Map<string, string> => {
  const names = new Map<string, string>();
  const baseNameCounts = new Map<string, number>();

  for (const node of sortedNodes) {
    const baseName = extractBaseName(node.data.moduleName);
    const count = (baseNameCounts.get(baseName) ?? 0) + 1;
    baseNameCounts.set(baseName, count);

    const varName = escapeKeyword(generateVariableName(node, count));
    names.set(node.id, varName);
  }

  return names;
};

/**
 * Builds a lookup table: for each target node, maps portId → source variable name.
 * This lets us resolve what to pass as each input parameter.
 */
const buildEdgeLookup = (
  edges: FlowEdge[],
  variableNames: Map<string, string>,
): Map<string, Map<string, string>> => {
  const lookup = new Map<string, Map<string, string>>();

  for (const edge of edges) {
    const sourceVar = variableNames.get(edge.source);
    if (!sourceVar) continue;

    let targetPorts = lookup.get(edge.target);
    if (!targetPorts) {
      targetPorts = new Map();
      lookup.set(edge.target, targetPorts);
    }

    targetPorts.set(edge.targetHandle, sourceVar);
  }

  return lookup;
};

interface NodeCodeResult {
  code: string;
  needsGlueCode?: { sourceNodeId: string; message: string };
}

/**
 * Generates Python code for a single node.
 *
 * Patterns depend on module type:
 *   - Data loading: `df = pd.read_csv("file.csv")`
 *   - Transformation: `result = transform(input_df, param=value)`
 *   - model training: `model = ModelClass(**params).fit(X, y)`
 *   - Visualization: `plt.plot(data); plt.show()`
 *
 * Generic fallback:
 *   `output_var = module.function(input_var, **params)`
 */
const generateNodeCode = (
  node: FlowNode,
  varName: string,
  edgeLookup: Map<string, Map<string, string>>,
  graph: FlowGraph,
): NodeCodeResult => {
  const { moduleName, parameters, ports } = node.data;
  const inputPorts = ports.filter((p) => p.direction === 'input');
  const inputMap = edgeLookup.get(node.id) ?? new Map<string, string>();

  // Build parameter string from node parameters
  const paramParts: string[] = [];

  // First, add connected input ports as positional/keyword args
  for (const port of inputPorts) {
    const connectedVar = inputMap.get(port.id);
    if (connectedVar) {
      paramParts.push(connectedVar);
    } else if (port.required && port.defaultValue !== undefined) {
      paramParts.push(formatPythonValue(port.defaultValue));
    }
  }

  // Then add configured parameters as keyword args
  for (const param of parameters) {
    if (param.value !== undefined && param.value !== null && param.value !== '') {
      paramParts.push(`${param.name}=${formatPythonValue(param.value)}`);
    }
  }

  // Determine the callable expression
  const callable = resolveCallable(moduleName);
  const argsStr = paramParts.join(', ');

  // Generate comment with node label
  const comment = `# ${node.data.label} (${moduleName})`;
  const statement = `${varName} = ${callable}(${argsStr})`;

  return {
    code: `${comment}\n${statement}`,
  };
};

/**
 * Resolves a module name to a Python callable expression.
 *
 * "pandas.read_csv" → "pd.read_csv" (if pandas is aliased to pd)
 * "sklearn.model_selection.train_test_split" → "train_test_split" (from-import)
 * "numpy" → "np" (if aliased)
 */
const resolveCallable = (moduleName: string): string => {
  const ALIASES: Record<string, string> = {
    pandas: 'pd',
    numpy: 'np',
    matplotlib: 'plt',
    'matplotlib.pyplot': 'plt',
    seaborn: 'sns',
    tensorflow: 'tf',
    'plotly.express': 'px',
  };

  const parts = moduleName.split('.');
  if (parts.length === 1) {
    return ALIASES[parts[0]!] ?? parts[0]!;
  }

  // Multi-part: check if parent has alias
  const functionName = parts[parts.length - 1]!;
  const parentModule = parts.slice(0, -1).join('.');

  if (ALIASES[parentModule]) {
    return `${ALIASES[parentModule]}.${functionName}`;
  }

  // Otherwise it's a from-import, so just use the function name directly
  return functionName;
};

/**
 * Formats a JavaScript value as a Python literal.
 */
const formatPythonValue = (value: unknown): string => {
  if (typeof value === 'string') return `"${value.replace(/"/g, '\\"')}"`;
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value === 'number') return String(value);
  if (value === null || value === undefined) return 'None';
  if (Array.isArray(value)) return `[${value.map(formatPythonValue).join(', ')}]`;
  return String(value);
};

/** Generates the file header comment. */
const generateHeader = (pipelineName: string): string => {
  const timestamp = new Date().toISOString();
  return [
    `# Generated by FlowCode`,
    `# Pipeline: ${pipelineName}`,
    `# Generated at: ${timestamp}`,
    `# Do not edit manually — changes will be overwritten`,
  ].join('\n');
};

/**
 * Generates a requirements.txt string from a list of package names.
 */
export const generateRequirementsTxt = (packages: string[]): string => {
  return packages.sort().join('\n') + '\n';
};
```

**Tests to write — `transpiler.test.ts`:**

```typescript
// packages/code-gen/src/transpiler.test.ts
import { describe, it, expect } from 'vitest';
import { transpileGraph, generateRequirementsTxt } from './transpiler';
import type { FlowGraph, FlowNode, FlowEdge } from '@flowcode/types';

const makeGraph = (nodes: FlowNode[], edges: FlowEdge[], name = 'Test Pipeline'): FlowGraph => ({
  id: 'graph_001',
  version: '1.0',
  name,
  language: 'python',
  nodes,
  edges,
  metadata: { createdAt: '', updatedAt: '', description: '', tags: [] },
});

const makeNode = (id: string, moduleName: string, opts?: Partial<FlowNode['data']>): FlowNode => ({
  id,
  type: 'block',
  position: { x: 0, y: 0 },
  data: {
    moduleName,
    label: moduleName.split('.').pop() ?? moduleName,
    description: '',
    category: 'utility',
    ports: [
      {
        id: 'out_0',
        label: 'output',
        direction: 'output',
        dataType: 'dataframe',
        required: true,
        description: '',
      },
    ],
    parameters: [],
    aiGenerated: false,
    cached: false,
    ...opts,
  },
});

const makeEdge = (
  source: string,
  target: string,
  sourceHandle = 'out_0',
  targetHandle = 'in_0',
): FlowEdge => ({
  id: `${source}-${target}`,
  source,
  sourceHandle,
  target,
  targetHandle,
  validated: true,
  validationLevel: 'ok',
});

describe('transpileGraph', () => {
  it('returns empty comment for empty graph', () => {
    const result = transpileGraph(makeGraph([], []));
    expect(result.code).toBe('# Empty pipeline\n');
    expect(result.blockMappings).toEqual([]);
  });

  it('generates code for a single node', () => {
    const node = makeNode('n1', 'pandas.read_csv', {
      parameters: [
        {
          id: 'p1',
          name: 'filepath_or_buffer',
          type: 'string',
          value: 'data.csv',
          description: '',
          required: true,
        },
      ],
    });
    const result = transpileGraph(makeGraph([node], []));
    expect(result.code).toContain('pd.read_csv');
    expect(result.code).toContain('data.csv');
    expect(result.code).toContain('# Generated by FlowCode');
    expect(result.blockMappings).toHaveLength(1);
    expect(result.blockMappings[0]?.nodeId).toBe('n1');
  });

  it('generates code for a two-node pipeline', () => {
    const n1 = makeNode('n1', 'pandas.read_csv', {
      ports: [
        {
          id: 'out_0',
          label: 'output',
          direction: 'output',
          dataType: 'dataframe',
          required: true,
          description: '',
        },
      ],
    });
    const n2 = makeNode('n2', 'sklearn.preprocessing.StandardScaler', {
      ports: [
        {
          id: 'in_0',
          label: 'input',
          direction: 'input',
          dataType: 'dataframe',
          required: true,
          description: '',
        },
        {
          id: 'out_0',
          label: 'output',
          direction: 'output',
          dataType: 'dataframe',
          required: true,
          description: '',
        },
      ],
    });
    const edge = makeEdge('n1', 'n2');
    const result = transpileGraph(makeGraph([n1, n2], [edge]));
    expect(result.code).toContain('pd.read_csv');
    expect(result.code).toContain('StandardScaler');
    expect(result.blockMappings).toHaveLength(2);
  });

  it('includes correct requirements', () => {
    const n1 = makeNode('n1', 'pandas.read_csv');
    const n2 = makeNode('n2', 'sklearn.preprocessing.StandardScaler');
    const result = transpileGraph(makeGraph([n1, n2], [makeEdge('n1', 'n2')]));
    expect(result.requirements).toContain('pandas');
    expect(result.requirements).toContain('scikit-learn');
  });

  it('generates header with pipeline name', () => {
    const result = transpileGraph(
      makeGraph([makeNode('n1', 'pandas.read_csv')], [], 'My ML Pipeline'),
    );
    expect(result.code).toContain('# Pipeline: My ML Pipeline');
  });
});

describe('generateRequirementsTxt', () => {
  it('generates sorted package list', () => {
    expect(generateRequirementsTxt(['xgboost', 'pandas', 'numpy'])).toBe(
      'numpy\npandas\nxgboost\n',
    );
  });
});
```

**Acceptance criteria:**

- [ ] Empty graph → `"# Empty pipeline\n"`
- [ ] Single `pandas.read_csv` node → code with `pd.read_csv(...)`, correct import
- [ ] Two-node pipeline → second node receives first node's output variable as input
- [ ] Block mappings track exact line ranges for each node
- [ ] Requirements extracted from all nodes
- [ ] `generateRequirementsTxt` outputs sorted list
- [ ] Header includes pipeline name and timestamp
- [ ] Tests: 15+ cases covering empty, single, multi-node, parameters, edge resolution

**Commit:** `feat(code-gen): implement graph-to-Python transpiler with topological ordering and block mappings`

---

### Task 12.4: Update Barrel Exports & Code-Gen Integration Tests

**File:** `packages/code-gen/src/index.ts`

**What to implement:**

```typescript
// packages/code-gen/src/index.ts
export {
  transpileGraph,
  generateRequirementsTxt,
  type TranspileResult,
  type BlockMapping,
} from './transpiler';

export {
  resolveImports,
  parseImport,
  collectImports,
  deduplicateImports,
  formatImportBlock,
  type PythonImport,
} from './imports';

export {
  generateVariableName,
  extractBaseName,
  inferPrefix,
  sanitizeName,
  escapeKeyword,
} from './naming';
```

Write a small integration test that creates a realistic 5-node ML pipeline (read CSV → train_test_split → StandardScaler → RandomForest → accuracy_score) and verifies the full round-trip.

**Acceptance criteria:**

- [ ] `import { transpileGraph } from '@flowcode/code-gen'` works from other packages
- [ ] Integration test with 5-node pipeline produces valid Python with correct variable wiring
- [ ] `pnpm build && pnpm test` passes for `@flowcode/code-gen`
- [ ] Total code-gen tests: 25+

**Commit:** `feat(code-gen): add barrel exports and 5-node ML pipeline integration test`

---

### Task 12.5: Week 12 Gate Check

Before moving to Week 13, verify:

- [ ] `pnpm build` — all 13+ workspaces build
- [ ] `pnpm test` — 412+ tests passing (382 Phase 1B + 30 Week 12)
- [ ] `pnpm lint` — 0 errors
- [ ] `transpileGraph()` produces valid Python for single-node, multi-node, and 5-node pipeline shapes
- [ ] Variable names are readable and unique
- [ ] Imports follow PEP 8 grouping
- [ ] Block mappings correctly map node IDs to line ranges

**Commit:** `chore(code-gen): Week 12 gate check — code generation engine complete`

---

## 3. Week 13: Code Viewer, Canvas↔Code Sync & Agentic Tools

**Goal:** Build the code viewer UI panel with Monaco Editor, wire bidirectional canvas↔code highlighting, implement the remaining agentic tools (`generate_code`, `validate_pipeline`, `predict_data_shape`), and wire the code generation API route.

**Pipeline Tasks:** 56 (code viewer), 57 (canvas-to-code sync), 58 (glue code tool), 59 (code preview artifact)

---

### Task 13.1: Code Generation API Route

**Why first:** The frontend needs an API to get generated code. Build the server-side route before the UI.

**File:** `apps/api/src/routes/code-gen.ts` (NEW)

**What to implement:**

```typescript
// apps/api/src/routes/code-gen.ts
import type { FastifyInstance } from 'fastify';
import { FlowGraphSchema } from '@flowcode/types';
import { transpileGraph, generateRequirementsTxt } from '@flowcode/code-gen';

/**
 * Registers code generation routes.
 *
 * POST /api/v1/code/generate  — Transpile a FlowGraph into Python code
 * POST /api/v1/code/export    — Generate .py + requirements.txt for download
 */
export const codeGenRoutes = async (app: FastifyInstance): Promise<void> => {
  // POST /api/v1/code/generate
  app.post('/generate', {
    schema: {
      body: {
        type: 'object',
        required: ['graph'],
        properties: {
          graph: { type: 'object' },
        },
      },
    },
    handler: async (request, reply) => {
      const { graph } = request.body as { graph: unknown };

      // Validate graph against Zod schema
      const parsed = FlowGraphSchema.safeParse(graph);
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID_GRAPH', message: parsed.error.message },
        });
      }

      try {
        const result = transpileGraph(parsed.data);
        return reply.send({
          success: true,
          data: {
            code: result.code,
            blockMappings: result.blockMappings,
            requirements: result.requirements,
            glueCodeSlots: result.glueCodeSlots,
          },
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Code generation failed';
        return reply.status(500).send({
          success: false,
          error: { code: 'CODE_GEN_FAILED', message },
        });
      }
    },
  });

  // POST /api/v1/code/export
  app.post('/export', {
    schema: {
      body: {
        type: 'object',
        required: ['graph'],
        properties: {
          graph: { type: 'object' },
        },
      },
    },
    handler: async (request, reply) => {
      const { graph } = request.body as { graph: unknown };

      const parsed = FlowGraphSchema.safeParse(graph);
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID_GRAPH', message: parsed.error.message },
        });
      }

      try {
        const result = transpileGraph(parsed.data);
        const requirementsTxt = generateRequirementsTxt(result.requirements);

        return reply.send({
          success: true,
          data: {
            pythonCode: result.code,
            requirementsTxt,
            filename: `${sanitizeFilename(parsed.data.name)}.py`,
          },
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Export failed';
        return reply.status(500).send({
          success: false,
          error: { code: 'EXPORT_FAILED', message },
        });
      }
    },
  });
};

const sanitizeFilename = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || 'pipeline';
```

Register in `apps/api/src/index.ts` under `/api/v1/code`.

**Acceptance criteria:**

- [ ] `POST /api/v1/code/generate` with a valid graph → returns `{ success: true, data: { code, blockMappings, ... } }`
- [ ] `POST /api/v1/code/export` → returns Python code + requirements.txt
- [ ] Invalid graph → 400 with error object
- [ ] Tests: 6+ cases

**Commit:** `feat(api): add code generation and export API routes`

---

### Task 13.2: Code Viewer Panel — Monaco Editor

**Why now:** Now that the API can generate code, build the UI to display it.

**File:** `apps/web/src/components/panels/CodeViewer.tsx` (NEW)

**Dependencies to install:** `@monaco-editor/react`

**What to implement:**

```typescript
// apps/web/src/components/panels/CodeViewer.tsx
import { useCallback, useEffect, useState, useRef } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import type { editor as MonacoEditor } from 'monaco-editor';

import { useCanvasStore } from '../../stores/canvas-store';

interface CodeViewerProps {
  readonly code: string;
  readonly blockMappings: Array<{
    nodeId: string;
    startLine: number;
    endLine: number;
    variableName: string;
  }>;
  readonly isLoading: boolean;
}

/**
 * Read-only Monaco Editor panel that displays generated Python code.
 *
 * Features:
 *   - Python syntax highlighting (dark theme matched to Catppuccin)
 *   - Block ↔ code sync: selecting a block highlights its code lines
 *   - Code → block sync: clicking a line selects the corresponding block
 *   - Line decorations for block boundaries
 */
export const CodeViewer = ({ code, blockMappings, isLoading }: CodeViewerProps) => {
  const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);
  const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
  const selectNode = useCanvasStore((s) => s.selectNode);
  const [decorations, setDecorations] = useState<string[]>([]);

  // When the editor mounts, store the ref
  const handleEditorMount: OnMount = useCallback((editor) => {
    editorRef.current = editor;

    // Register click handler for code → block sync
    editor.onMouseDown((e) => {
      if (!e.target.position) return;
      const clickedLine = e.target.position.lineNumber;

      // Find which block this line belongs to
      const mapping = blockMappings.find(
        (m) => clickedLine >= m.startLine && clickedLine <= m.endLine,
      );

      if (mapping) {
        selectNode(mapping.nodeId);
      }
    });
  }, [blockMappings, selectNode]);

  // Block → code sync: when selected nodes change, highlight their code
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || selectedNodeIds.length === 0) {
      // Clear decorations
      if (editor && decorations.length > 0) {
        editor.deltaDecorations(decorations, []);
        setDecorations([]);
      }
      return;
    }

    const selectedMapping = blockMappings.find((m) => selectedNodeIds.includes(m.nodeId));
    if (!selectedMapping) return;

    // Highlight the block's lines and scroll to them
    const newDecorations = editor.deltaDecorations(decorations, [
      {
        range: {
          startLineNumber: selectedMapping.startLine,
          startColumn: 1,
          endLineNumber: selectedMapping.endLine,
          endColumn: 1,
        },
        options: {
          isWholeLine: true,
          className: 'code-viewer-highlight',
          glyphMarginClassName: 'code-viewer-glyph',
        },
      },
    ]);

    setDecorations(newDecorations);
    editor.revealLineInCenter(selectedMapping.startLine);
  }, [selectedNodeIds, blockMappings, decorations]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full text-text-secondary">
        Generating code...
      </div>
    );
  }

  if (!code) {
    return (
      <div className="flex items-center justify-center h-full text-text-secondary">
        Add blocks to the canvas to generate code
      </div>
    );
  }

  return (
    <div className="h-full w-full">
      <Editor
        height="100%"
        language="python"
        value={code}
        theme="vs-dark"
        onMount={handleEditorMount}
        options={{
          readOnly: true,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          fontSize: 13,
          lineNumbers: 'on',
          renderLineHighlight: 'all',
          wordWrap: 'on',
          folding: true,
          automaticLayout: true,
        }}
      />
    </div>
  );
};
```

**Integration into AppShell:** Add a "Code" tab in the bottom panel alongside Cache, Artifacts, and Console. Alternatively, create a right-side split view. The choice depends on screen real estate — start with a bottom panel tab and iterate.

Add a custom hook to fetch generated code:

```typescript
// apps/web/src/hooks/use-code-generation.ts
import { useState, useCallback } from 'react';
import type { FlowGraph } from '@flowcode/types';
import type { BlockMapping } from '@flowcode/code-gen';

interface CodeGenState {
  readonly code: string;
  readonly blockMappings: BlockMapping[];
  readonly requirements: string[];
  readonly isLoading: boolean;
  readonly error: string | null;
}

export const useCodeGeneration = () => {
  const [state, setState] = useState<CodeGenState>({
    code: '',
    blockMappings: [],
    requirements: [],
    isLoading: false,
    error: null,
  });

  const generateCode = useCallback(async (graph: FlowGraph) => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));

    try {
      const apiUrl = import.meta.env.VITE_FLOWCODE_API_URL ?? 'http://localhost:3001';
      const response = await fetch(`${apiUrl}/api/v1/code/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ graph }),
      });

      const result = await response.json();

      if (!result.success) {
        setState((prev) => ({ ...prev, isLoading: false, error: result.error.message }));
        return;
      }

      setState({
        code: result.data.code,
        blockMappings: result.data.blockMappings,
        requirements: result.data.requirements,
        isLoading: false,
        error: null,
      });
    } catch (err) {
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: err instanceof Error ? err.message : 'Failed to generate code',
      }));
    }
  }, []);

  return { ...state, generateCode };
};
```

**Acceptance criteria:**

- [ ] Monaco Editor renders generated Python with syntax highlighting
- [ ] Selecting a block on canvas → highlights corresponding code lines and scrolls to them
- [ ] Clicking a code line → selects the corresponding block on canvas
- [ ] Loading state shown while API call is in progress
- [ ] Empty state shown when no blocks exist
- [ ] Tests: 5+ cases (component rendering, hook state management)

**Commit:** `feat(canvas): add Monaco-based code viewer panel with block↔code sync`

---

### Task 13.3: Agentic Tools — `validate_pipeline`, `generate_code`, `predict_data_shape`

**Why now:** With the transpiler working, these tools can leverage it.

#### 13.3a: `validate_pipeline` Tool

**File:** `packages/agentic/src/tools/validate-pipeline.ts`

Replace the stub with a real implementation that uses `validateGraph` from `@flowcode/graph-engine` and `findCycles` from the traverse module.

```typescript
// packages/agentic/src/tools/validate-pipeline.ts
import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';
import { validateGraph, findCycles } from '@flowcode/graph-engine';

const inputSchema = z.object({});

const outputSchema = z.object({
  valid: z.boolean(),
  errors: z.array(z.object({ nodeId: z.string(), message: z.string() })),
  warnings: z.array(z.object({ nodeId: z.string(), message: z.string() })),
});

export const validatePipelineTool: Tool = {
  name: 'validate_pipeline',
  description: 'Validates the entire pipeline graph for structural and semantic correctness.',
  inputSchema,
  outputSchema,
  async execute(_input: unknown, context: AgentContext): Promise<unknown> {
    const { nodes, edges } = context.graph;
    const errors: Array<{ nodeId: string; message: string }> = [];
    const warnings: Array<{ nodeId: string; message: string }> = [];

    // 1. Check for empty graph
    if (nodes.length === 0) {
      return {
        valid: false,
        errors: [{ nodeId: '', message: 'Pipeline has no blocks' }],
        warnings: [],
      };
    }

    // 2. Check for cycles
    const cycles = findCycles(nodes, edges);
    if (cycles.length > 0) {
      for (const cycle of cycles) {
        errors.push({
          nodeId: cycle[0] ?? '',
          message: `Cycle detected: ${cycle.join(' → ')}`,
        });
      }
    }

    // 3. Run graph validation (port compatibility, missing connections)
    const validationResult = validateGraph(nodes, edges);
    for (const issue of validationResult.errors) {
      errors.push(issue);
    }
    for (const issue of validationResult.warnings) {
      warnings.push(issue);
    }

    // 4. Check for disconnected source nodes (no inputs, no outputs used)
    for (const node of nodes) {
      const hasOutgoing = edges.some((e) => e.source === node.id);
      const hasIncoming = edges.some((e) => e.target === node.id);
      if (!hasOutgoing && !hasIncoming && nodes.length > 1) {
        warnings.push({
          nodeId: node.id,
          message: `Block "${node.data.label}" is disconnected from the pipeline`,
        });
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  },
};
```

#### 13.3b: `generate_code` Tool

**File:** `packages/agentic/src/tools/generate-code.ts`

Replace the stub. This tool calls the transpiler and, when glue code is needed, uses the AIProvider to generate conversion code.

```typescript
// packages/agentic/src/tools/generate-code.ts
import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';
import { transpileGraph } from '@flowcode/code-gen';

const inputSchema = z.object({
  language: z.enum(['python']).default('python'),
});

const outputSchema = z.object({
  code: z.string(),
  blockMappings: z.array(
    z.object({
      nodeId: z.string(),
      startLine: z.number(),
      endLine: z.number(),
      variableName: z.string(),
    }),
  ),
  requirements: z.array(z.string()),
  hasGlueCodeSlots: z.boolean(),
});

export const generateCodeTool: Tool = {
  name: 'generate_code',
  description: 'Transpiles the current graph into executable Python code with block mappings.',
  inputSchema,
  outputSchema,
  async execute(_input: unknown, context: AgentContext): Promise<unknown> {
    const result = transpileGraph(context.graph);

    return {
      code: result.code,
      blockMappings: result.blockMappings,
      requirements: result.requirements,
      hasGlueCodeSlots: result.glueCodeSlots.length > 0,
    };
  },
};
```

#### 13.3c: `predict_data_shape` Tool

**File:** `packages/agentic/src/tools/predict-data-shape.ts`

Replace the stub. Uses the AIProvider when available, with a rules-engine fallback for known modules.

```typescript
// packages/agentic/src/tools/predict-data-shape.ts
import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';

const inputSchema = z.object({
  edgeId: z.string(),
});

const outputSchema = z.object({
  columns: z.array(z.object({ name: z.string(), dtype: z.string() })),
  rowCountEstimate: z.number().optional(),
  shapeDescription: z.string(),
});

/**
 * Known output shapes for common modules (rules-engine tier).
 * When the source module is known, predict shape without AI.
 */
const KNOWN_SHAPES: Record<string, { description: string; defaultDtype: string }> = {
  'pandas.read_csv': {
    description: 'DataFrame with columns from CSV file',
    defaultDtype: 'object',
  },
  'pandas.read_json': { description: 'DataFrame with columns from JSON', defaultDtype: 'object' },
  'pandas.read_excel': {
    description: 'DataFrame with columns from Excel file',
    defaultDtype: 'object',
  },
  'sklearn.model_selection.train_test_split': {
    description: 'Train/test split arrays',
    defaultDtype: 'float64',
  },
  'sklearn.preprocessing.StandardScaler': {
    description: 'Scaled numpy array',
    defaultDtype: 'float64',
  },
  'sklearn.preprocessing.LabelEncoder': {
    description: 'Integer-encoded array',
    defaultDtype: 'int64',
  },
};

export const predictDataShapeTool: Tool = {
  name: 'predict_data_shape',
  description: 'Predicts the data shape (columns, types, row count) flowing through an edge.',
  inputSchema,
  outputSchema,
  async execute(input: unknown, context: AgentContext): Promise<unknown> {
    const parsed = inputSchema.parse(input);
    const edge = context.graph.edges.find((e) => e.id === parsed.edgeId);

    if (!edge) {
      return { columns: [], shapeDescription: 'Edge not found' };
    }

    const sourceNode = context.graph.nodes.find((n) => n.id === edge.source);
    if (!sourceNode) {
      return { columns: [], shapeDescription: 'Source node not found' };
    }

    // Try rules-engine prediction first
    const known = KNOWN_SHAPES[sourceNode.data.moduleName];
    if (known) {
      return {
        columns: [{ name: 'output', dtype: known.defaultDtype }],
        shapeDescription: known.description,
      };
    }

    // Fallback: infer from output port type
    const outputPort = sourceNode.data.ports.find((p) => p.direction === 'output');
    const dtype = outputPort?.dataType ?? 'unknown';

    return {
      columns: [{ name: 'output', dtype }],
      shapeDescription: `${sourceNode.data.label} output (${dtype})`,
    };
  },
};
```

**Tests for all 3 tools:** Write 15+ total tests (5 per tool) covering valid inputs, edge cases, and error conditions.

**Acceptance criteria:**

- [ ] `validate_pipeline` detects cycles, disconnected nodes, empty graph
- [ ] `generate_code` transpiles graph and returns code + mappings
- [ ] `predict_data_shape` returns known shapes for common modules, infers for others
- [ ] All tools registered in tool registry
- [ ] Tests: 15+ cases total

**Commit:** `feat(agentic): implement validate_pipeline, generate_code, and predict_data_shape tools`

---

### Task 13.4: Code Preview Artifact Wiring

**What:** Wire the existing `createCodePreviewArtifact` factory to produce artifacts whenever code is generated.

**Where:** In the `generate_code` tool execution or in the code generation API route — create the artifact and store it.

**Acceptance criteria:**

- [ ] Code preview artifact created with correct `blockMappings` after code generation
- [ ] Artifact visible in the Artifacts panel
- [ ] Tests: 3+ cases

**Commit:** `feat(agentic): wire code preview artifact production on code generation`

---

### Task 13.5: Week 13 Gate Check

- [ ] `pnpm build` — all workspaces build
- [ ] `pnpm test` — 435+ tests passing (412 Week 12 + 23 Week 13)
- [ ] `pnpm lint` — 0 errors
- [ ] Code viewer displays generated Python with syntax highlighting
- [ ] Click block → code highlights; click code → block selects
- [ ] All 3 agentic tools work with mocked/real context
- [ ] Code generation API route returns valid responses
- [ ] Code preview artifact appears in artifact panel

**Commit:** `chore(canvas): Week 13 gate check — code viewer and agentic tools complete`

---

## 4. Week 14: Execution Backend

**Goal:** Build the Docker sandbox for running generated Python code, WebSocket-based real-time output streaming, and the execution API routes. After this week, the server can execute any generated pipeline in an isolated container and stream stdout/stderr back to the client.

**Pipeline Tasks:** 60 (Docker sandbox), 61 (execution API + WebSocket), 65 (pip install)

---

### Task 14.1: Docker Sandbox Setup

**File:** `apps/api/Dockerfile.sandbox` (NEW)

**What to implement:**

Create a minimal Docker image for the Python execution sandbox:

```dockerfile
# apps/api/Dockerfile.sandbox
FROM python:3.11-slim

# Create a non-root user for security
RUN groupadd -r flowcode && useradd -r -g flowcode -m flowcode

# Install common data science packages into the base image
# This avoids pip install on every run for the most common packages
RUN pip install --no-cache-dir \
    pandas==2.2.* \
    numpy==1.26.* \
    scikit-learn==1.4.* \
    matplotlib==3.8.* \
    seaborn==0.13.* \
    xgboost==2.0.* \
    scipy==1.12.* \
    plotly==5.18.*

# Create workspace directory
RUN mkdir -p /workspace && chown flowcode:flowcode /workspace
WORKDIR /workspace

USER flowcode

# Default command: run a Python script
CMD ["python", "pipeline.py"]
```

**Build and tag:**

```bash
cd apps/api
docker build -f Dockerfile.sandbox -t flowcode-sandbox:python3.11 .
```

**Acceptance criteria:**

- [ ] `docker build` succeeds and creates image < 1.5 GB
- [ ] `docker run flowcode-sandbox:python3.11 python -c "import pandas; print(pandas.__version__)"` works
- [ ] Runs as non-root user
- [ ] Common packages pre-installed

**Commit:** `feat(api): add Docker sandbox image for Python pipeline execution`

---

### Task 14.2: Execution Service — `execution-service.ts`

**File:** `apps/api/src/services/execution-service.ts`

**What to implement:**

The execution service manages the lifecycle of Docker containers for pipeline execution. Key responsibilities:

1. **Create container** — mount generated code into a temp directory, map it into the container
2. **Install missing packages** — if the pipeline requires packages not in the base image, run `pip install` first
3. **Execute** — run the Python script and capture stdout/stderr in real-time
4. **Stream output** — emit events that the WebSocket handler can forward to the client
5. **Cleanup** — remove container and temp files after execution

```typescript
// apps/api/src/services/execution-service.ts
import { EventEmitter } from 'node:events';
import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import Docker from 'dockerode';
import { nanoid } from 'nanoid';
import { ExecutionError } from '@flowcode/types';

const docker = new Docker();

/** Pre-installed packages in the sandbox image (from Dockerfile.sandbox). */
const PREINSTALLED_PACKAGES = new Set([
  'pandas',
  'numpy',
  'scikit-learn',
  'matplotlib',
  'seaborn',
  'xgboost',
  'scipy',
  'plotly',
]);

export interface ExecutionConfig {
  readonly image: string; // default: 'flowcode-sandbox:python3.11'
  readonly timeoutMs: number; // default: 120_000
  readonly memoryMb: number; // default: 512
  readonly cpuQuota: number; // default: 50 (percent)
}

const DEFAULT_CONFIG: ExecutionConfig = {
  image: 'flowcode-sandbox:python3.11',
  timeoutMs: 120_000,
  memoryMb: 512,
  cpuQuota: 50,
};

export interface ExecutionResult {
  readonly executionId: string;
  readonly status: 'success' | 'error' | 'timeout';
  readonly exitCode: number | null;
  readonly durationMs: number;
}

/**
 * Executes a Python pipeline inside a Docker container.
 *
 * @param code        The Python source code to execute.
 * @param requirements Array of pip package names needed.
 * @param emitter     EventEmitter to stream output events.
 * @param config      Optional execution configuration overrides.
 * @returns ExecutionResult with status and timing.
 */
export const executePipeline = async (
  code: string,
  requirements: string[],
  emitter: EventEmitter,
  config: Partial<ExecutionConfig> = {},
): Promise<ExecutionResult> => {
  const fullConfig = { ...DEFAULT_CONFIG, ...config };
  const executionId = nanoid(10);
  const startTime = Date.now();

  // 1. Create temp directory for code
  const tempDir = await mkdtemp(join(tmpdir(), 'flowcode-'));
  const scriptPath = join(tempDir, 'pipeline.py');
  await writeFile(scriptPath, code, 'utf-8');

  // 2. Write requirements if needed
  const missingPackages = requirements.filter((pkg) => !PREINSTALLED_PACKAGES.has(pkg));
  if (missingPackages.length > 0) {
    const reqPath = join(tempDir, 'requirements.txt');
    await writeFile(reqPath, missingPackages.join('\n'), 'utf-8');
  }

  let container: Docker.Container | undefined;

  try {
    // 3. Create container
    container = await docker.createContainer({
      Image: fullConfig.image,
      Cmd:
        missingPackages.length > 0
          ? [
              'sh',
              '-c',
              'pip install -r /workspace/requirements.txt && python /workspace/pipeline.py',
            ]
          : ['python', '/workspace/pipeline.py'],
      HostConfig: {
        Binds: [`${tempDir}:/workspace:ro`],
        Memory: fullConfig.memoryMb * 1024 * 1024,
        NanoCpus: Math.floor((fullConfig.cpuQuota / 100) * 1e9),
        NetworkMode: 'none', // No network access for security
        ReadonlyRootfs: false,
        AutoRemove: false,
      },
      WorkingDir: '/workspace',
    });

    // 4. Attach to stream stdout/stderr before starting
    const stream = await container.attach({ stream: true, stdout: true, stderr: true });

    stream.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf-8');
      emitter.emit('output', { executionId, text, stream: 'stdout' });
    });

    // 5. Start container
    await container.start();
    emitter.emit('start', { executionId });

    // 6. Wait for completion with timeout
    const waitResult = await Promise.race([
      container.wait(),
      new Promise<{ StatusCode: number }>((_, reject) =>
        setTimeout(
          () =>
            reject(
              new ExecutionError('Execution timed out', {
                executionId,
                timeoutMs: fullConfig.timeoutMs,
              }),
            ),
          fullConfig.timeoutMs,
        ),
      ),
    ]);

    const durationMs = Date.now() - startTime;
    const exitCode = waitResult.StatusCode;

    emitter.emit('complete', { executionId, exitCode, durationMs });

    return {
      executionId,
      status: exitCode === 0 ? 'success' : 'error',
      exitCode,
      durationMs,
    };
  } catch (error) {
    const durationMs = Date.now() - startTime;

    if (error instanceof ExecutionError) {
      emitter.emit('error', { executionId, message: error.message });
      return { executionId, status: 'timeout', exitCode: null, durationMs };
    }

    const message = error instanceof Error ? error.message : 'Unknown execution error';
    emitter.emit('error', { executionId, message });
    return { executionId, status: 'error', exitCode: null, durationMs };
  } finally {
    // 7. Cleanup
    if (container) {
      try {
        await container.stop({ t: 2 }).catch(() => {
          /* may already be stopped */
        });
        await container.remove({ force: true }).catch(() => {
          /* best effort */
        });
      } catch {
        /* best effort cleanup */
      }
    }
    await rm(tempDir, { recursive: true, force: true }).catch(() => {
      /* best effort */
    });
  }
};
```

**Acceptance criteria:**

- [ ] Creates Docker container with code mounted read-only
- [ ] Streams stdout/stderr via EventEmitter
- [ ] Timeout kills container after configured duration
- [ ] Missing packages auto-installed via pip
- [ ] Cleanup removes container and temp files
- [ ] Tests: 8+ cases (mock Docker for unit tests)

**Commit:** `feat(api): implement Docker-based execution service with streaming output`

---

### Task 14.3: Execution API Routes with WebSocket Streaming

**File:** `apps/api/src/routes/execution.ts`

**What to implement:**

```typescript
// apps/api/src/routes/execution.ts
import type { FastifyInstance } from 'fastify';
import { EventEmitter } from 'node:events';
import { FlowGraphSchema } from '@flowcode/types';
import { transpileGraph } from '@flowcode/code-gen';
import { executePipeline } from '../services/execution-service';

/** Active executions tracked by ID */
const activeExecutions = new Map<
  string,
  { emitter: EventEmitter; abortController: AbortController }
>();

export const executionRoutes = async (app: FastifyInstance): Promise<void> => {
  // POST /api/v1/execute — Start pipeline execution
  app.post('/', {
    handler: async (request, reply) => {
      const { graph } = request.body as { graph: unknown };
      const parsed = FlowGraphSchema.safeParse(graph);
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID_GRAPH', message: parsed.error.message },
        });
      }

      // Transpile the graph to Python
      const transpiled = transpileGraph(parsed.data);
      const emitter = new EventEmitter();
      const abortController = new AbortController();

      // Start execution (non-blocking)
      const executionPromise = executePipeline(transpiled.code, transpiled.requirements, emitter);

      // Store for WebSocket streaming and stop endpoint
      executionPromise.then((result) => {
        activeExecutions.delete(result.executionId);
      });

      // Return the execution ID immediately
      // The actual execution result comes via WebSocket
      emitter.once('start', (data: { executionId: string }) => {
        activeExecutions.set(data.executionId, { emitter, abortController });
      });

      // Wait briefly for the start event
      const started = await new Promise<string>((resolve) => {
        emitter.once('start', (data: { executionId: string }) => {
          resolve(data.executionId);
        });
        // If execution starts within 5s
        setTimeout(() => resolve(''), 5000);
      });

      if (!started) {
        return reply.status(500).send({
          success: false,
          error: { code: 'EXECUTION_START_FAILED', message: 'Execution did not start in time' },
        });
      }

      return reply.send({
        success: true,
        data: {
          executionId: started,
          code: transpiled.code,
          blockMappings: transpiled.blockMappings,
        },
      });
    },
  });

  // POST /api/v1/execute/stop — Stop a running execution
  app.post('/stop', {
    handler: async (request, reply) => {
      const { executionId } = request.body as { executionId: string };
      const execution = activeExecutions.get(executionId);
      if (!execution) {
        return reply.status(404).send({
          success: false,
          error: { code: 'EXECUTION_NOT_FOUND', message: 'No active execution with that ID' },
        });
      }

      execution.abortController.abort();
      activeExecutions.delete(executionId);

      return reply.send({ success: true, data: { executionId, stopped: true } });
    },
  });

  // WebSocket /api/v1/execute/stream — Real-time output streaming
  app.get('/stream', { websocket: true }, (socket, request) => {
    const { executionId } = request.query as { executionId?: string };
    if (!executionId) {
      socket.send(JSON.stringify({ type: 'error', message: 'Missing executionId query param' }));
      socket.close();
      return;
    }

    const execution = activeExecutions.get(executionId);
    if (!execution) {
      socket.send(JSON.stringify({ type: 'error', message: 'Execution not found' }));
      socket.close();
      return;
    }

    const { emitter } = execution;

    const onOutput = (data: { text: string; stream: string }) => {
      socket.send(JSON.stringify({ type: 'execution:output', ...data }));
    };

    const onError = (data: { message: string }) => {
      socket.send(JSON.stringify({ type: 'execution:error', ...data }));
    };

    const onComplete = (data: { exitCode: number; durationMs: number }) => {
      socket.send(JSON.stringify({ type: 'execution:complete', ...data }));
      cleanup();
      socket.close();
    };

    emitter.on('output', onOutput);
    emitter.on('error', onError);
    emitter.on('complete', onComplete);

    const cleanup = () => {
      emitter.off('output', onOutput);
      emitter.off('error', onError);
      emitter.off('complete', onComplete);
    };

    socket.on('close', cleanup);
  });
};
```

Register in `apps/api/src/index.ts` under `/api/v1/execute`, conditionally gated behind `FLOWCODE_ENABLE_EXECUTION`.

**Acceptance criteria:**

- [ ] `POST /api/v1/execute` with valid graph → returns execution ID + generated code
- [ ] `POST /api/v1/execute/stop` stops running execution
- [ ] WebSocket `/api/v1/execute/stream?executionId=X` streams stdout/stderr in real-time
- [ ] Execution gated behind `FLOWCODE_ENABLE_EXECUTION` env flag
- [ ] Tests: 10+ cases (mock execution service for route tests)

**Commit:** `feat(api): implement execution API routes with WebSocket streaming`

---

### Task 14.4: Week 14 Gate Check

- [ ] `pnpm build` — all workspaces build
- [ ] `pnpm test` — 453+ tests passing (435 Week 13 + 18 Week 14)
- [ ] `pnpm lint` — 0 errors
- [ ] Docker sandbox image builds and runs Python successfully
- [ ] Execution service creates, runs, and cleans up containers
- [ ] WebSocket streams real-time stdout/stderr
- [ ] Missing packages auto-installed in sandbox
- [ ] Execution stops on timeout or manual stop

**Commit:** `chore(api): Week 14 gate check — execution backend complete`

---

## 5. Week 15: Execution Frontend, Export & Polish

**Goal:** Wire the execution backend to the frontend — execution store, console panel, run button, execution status on blocks, export dialog, execution summary artifacts, and knowledge base integration.

**Pipeline Tasks:** 62 (console), 63 (inline output), 64 (run button), 66 (export), 67 (execution summary), 68 (knowledge base)

---

### Task 15.1: Execution Store — `execution-store.ts`

**File:** `apps/web/src/stores/execution-store.ts` (NEW)

**What to implement:**

```typescript
// apps/web/src/stores/execution-store.ts
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

const RUN_MODE = {
  ALL: 'all',
  SELECTED: 'selected',
  FROM_HERE: 'from-here',
} as const;

type RunMode = (typeof RUN_MODE)[keyof typeof RUN_MODE];

const BLOCK_STATUS = {
  IDLE: 'idle',
  PENDING: 'pending',
  RUNNING: 'running',
  DONE: 'done',
  ERROR: 'error',
} as const;

type BlockStatus = (typeof BLOCK_STATUS)[keyof typeof BLOCK_STATUS];

interface ExecutionState {
  // State
  readonly isRunning: boolean;
  readonly executionId: string | null;
  readonly runMode: RunMode;
  readonly output: ReadonlyArray<{ text: string; stream: 'stdout' | 'stderr'; timestamp: number }>;
  readonly blockStatuses: ReadonlyMap<string, BlockStatus>;
  readonly error: string | null;
  readonly durationMs: number | null;

  // Actions
  readonly startExecution: (executionId: string, runMode: RunMode, nodeIds: string[]) => void;
  readonly appendOutput: (text: string, stream: 'stdout' | 'stderr') => void;
  readonly setBlockStatus: (nodeId: string, status: BlockStatus) => void;
  readonly completeExecution: (durationMs: number) => void;
  readonly failExecution: (error: string) => void;
  readonly stopExecution: () => void;
  readonly clearOutput: () => void;
}

export const useExecutionStore = create<ExecutionState>()(
  immer((set) => ({
    // Initial state
    isRunning: false,
    executionId: null,
    runMode: RUN_MODE.ALL,
    output: [],
    blockStatuses: new Map(),
    error: null,
    durationMs: null,

    // Actions
    startExecution: (executionId, runMode, nodeIds) =>
      set((state) => {
        state.isRunning = true;
        state.executionId = executionId;
        state.runMode = runMode;
        state.output = [];
        state.error = null;
        state.durationMs = null;
        state.blockStatuses = new Map(nodeIds.map((id) => [id, BLOCK_STATUS.PENDING]));
      }),

    appendOutput: (text, stream) =>
      set((state) => {
        (state.output as Array<{ text: string; stream: string; timestamp: number }>).push({
          text,
          stream,
          timestamp: Date.now(),
        });
      }),

    setBlockStatus: (nodeId, status) =>
      set((state) => {
        (state.blockStatuses as Map<string, BlockStatus>).set(nodeId, status);
      }),

    completeExecution: (durationMs) =>
      set((state) => {
        state.isRunning = false;
        state.durationMs = durationMs;
        // Mark all pending blocks as done
        for (const [id, status] of state.blockStatuses) {
          if (status === BLOCK_STATUS.PENDING || status === BLOCK_STATUS.RUNNING) {
            (state.blockStatuses as Map<string, BlockStatus>).set(id, BLOCK_STATUS.DONE);
          }
        }
      }),

    failExecution: (error) =>
      set((state) => {
        state.isRunning = false;
        state.error = error;
      }),

    stopExecution: () =>
      set((state) => {
        state.isRunning = false;
        state.executionId = null;
      }),

    clearOutput: () =>
      set((state) => {
        state.output = [];
        state.error = null;
        state.durationMs = null;
        state.blockStatuses = new Map();
      }),
  })),
);

export { RUN_MODE, BLOCK_STATUS };
export type { RunMode, BlockStatus };
```

**Acceptance criteria:**

- [ ] `startExecution` sets all relevant state and initializes block statuses
- [ ] `appendOutput` adds output lines with timestamps
- [ ] `completeExecution` marks all pending blocks as done
- [ ] `clearOutput` resets state
- [ ] Tests: 8+ cases

**Commit:** `feat(canvas): add execution store with run state management`

---

### Task 15.2: Console Panel

**File:** `apps/web/src/components/panels/ConsolePanel.tsx` (NEW)

**What to implement:**

A terminal-like output panel that connects to the execution WebSocket and displays real-time stdout/stderr with ANSI color support.

Key features:

- Auto-scroll to bottom as new output arrives
- ANSI color rendering using `ansi-to-html` library
- Clear button
- Visual distinction between stdout (default) and stderr (red tint)
- Show execution duration after completion
- Sticky bottom behavior (auto-scroll unless user scrolls up)

```typescript
// apps/web/src/components/panels/ConsolePanel.tsx
import { useEffect, useRef, useCallback } from 'react';
import AnsiToHtml from 'ansi-to-html';

import { useExecutionStore } from '../../stores/execution-store';
import { IconButton } from '@flowcode/ui';

const ansiConverter = new AnsiToHtml({ fg: '#cdd6f4', bg: '#1e1e2e' });

export const ConsolePanel = () => {
  const output = useExecutionStore((s) => s.output);
  const isRunning = useExecutionStore((s) => s.isRunning);
  const error = useExecutionStore((s) => s.error);
  const durationMs = useExecutionStore((s) => s.durationMs);
  const clearOutput = useExecutionStore((s) => s.clearOutput);
  const scrollRef = useRef<HTMLDivElement>(null);
  const isAutoScroll = useRef(true);

  // Auto-scroll to bottom when new output arrives
  useEffect(() => {
    if (isAutoScroll.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [output]);

  const handleScroll = useCallback(() => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    isAutoScroll.current = scrollHeight - scrollTop - clientHeight < 50;
  }, []);

  const handleClear = useCallback(() => {
    clearOutput();
  }, [clearOutput]);

  return (
    <div className="flex flex-col h-full bg-surface-base">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-1 border-b border-border-default">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-text-primary">Console</span>
          {isRunning && (
            <span className="text-xs text-accent-green animate-pulse">● Running</span>
          )}
          {durationMs !== null && !isRunning && (
            <span className="text-xs text-text-secondary">
              Completed in {(durationMs / 1000).toFixed(2)}s
            </span>
          )}
        </div>
        <IconButton icon="trash" label="Clear" size="sm" onClick={handleClear} />
      </div>

      {/* Output Area */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto p-3 font-mono text-sm"
      >
        {output.length === 0 && !error && (
          <span className="text-text-secondary">Run a pipeline to see output here...</span>
        )}

        {output.map((line, i) => (
          <div
            key={i}
            className={line.stream === 'stderr' ? 'text-accent-red' : 'text-text-primary'}
            dangerouslySetInnerHTML={{ __html: ansiConverter.toHtml(line.text) }}
          />
        ))}

        {error && (
          <div className="mt-2 text-accent-red font-bold">Error: {error}</div>
        )}
      </div>
    </div>
  );
};
```

Wire this into the AppShell bottom panel Console tab, replacing the empty placeholder.

**Acceptance criteria:**

- [ ] Console displays real-time output as it arrives
- [ ] ANSI colors rendered correctly
- [ ] Stderr shown in red, stdout in default color
- [ ] Auto-scroll to bottom, pauses when user scrolls up
- [ ] Clear button resets output
- [ ] Shows "Running" indicator and completion time
- [ ] Tests: 4+ cases

**Commit:** `feat(canvas): add console panel with ANSI color rendering`

---

### Task 15.3: Run Button with 3 Modes

**File:** `apps/web/src/components/layout/CanvasToolbar.tsx` (MODIFY)

Add a Run button (or split button with dropdown) to the toolbar with three modes:

1. **Run All** — execute the entire pipeline
2. **Run Selected** — execute only selected blocks + their dependencies
3. **Run From Here** — execute from a selected block to the end

The button should:

- Show a play icon when idle, stop icon when running
- Dropdown for mode selection
- Be disabled when the graph is empty or has errors
- Trigger the execution flow: generate code → start execution → connect WebSocket → stream output

**Acceptance criteria:**

- [ ] Run button appears in toolbar with play icon
- [ ] Dropdown shows 3 modes: All, Selected, From Here
- [ ] Click triggers execution via API
- [ ] Button changes to stop icon during execution
- [ ] Stop button kills running execution
- [ ] Disabled when graph is empty

**Commit:** `feat(canvas): add Run button with All/Selected/From Here modes`

---

### Task 15.4: Execution Status on Block Nodes

**File:** `apps/web/src/components/canvas/BlockNode.tsx` (MODIFY)

Add visual execution status indicators to each block:

- **Pending:** gray pulsing indicator
- **Running:** blue spinning indicator
- **Done:** green checkmark
- **Error:** red X mark

Read status from `useExecutionStore.blockStatuses`.

**Acceptance criteria:**

- [ ] Blocks show status during execution
- [ ] Status updates in real-time as execution progresses
- [ ] Status clears when execution is cleared

**Commit:** `feat(canvas): add execution status indicators on block nodes`

---

### Task 15.5: Export Dialog

**File:** `apps/web/src/components/dialogs/ExportDialog.tsx` (NEW)

A modal dialog that:

1. Calls `POST /api/v1/code/export`
2. Shows a preview of the generated Python code
3. Provides download buttons for:
   - `pipeline.py` — the generated Python file
   - `requirements.txt` — pip dependencies

Use the browser `Blob` + `URL.createObjectURL` pattern for downloads.

**Acceptance criteria:**

- [ ] Export dialog shows code preview
- [ ] Download `.py` file works
- [ ] Download `requirements.txt` works
- [ ] Exported Python runs standalone outside FlowCode

**Commit:** `feat(canvas): add export dialog for .py and requirements.txt download`

---

### Task 15.6: Execution Summary Artifact

**Where:** Wire the existing `createExecutionSummary` factory in the execution flow. After execution completes, create an execution summary artifact with:

- Per-block timing (inferred from block status transitions)
- Total duration
- Success/failure status per block
- Data shapes (from `predict_data_shape` tool)

**Acceptance criteria:**

- [ ] Execution summary artifact created after each execution
- [ ] Per-block timing visible in artifact panel
- [ ] Status per block (success/error/skipped) recorded

**Commit:** `feat(agentic): wire execution summary artifact with per-block timing`

---

### Task 15.7: Knowledge Base Feed

**Where:** `packages/agentic/src/knowledge/`

After execution completes successfully, store the actual data shapes and execution patterns in the knowledge base. This feeds future `predict_data_shape` calls with real data instead of heuristics.

**What to store:**

- Module → actual output data type mapping
- Pipeline pattern → execution time
- Common parameter values for given module combinations

**Acceptance criteria:**

- [ ] Successful execution stores patterns in knowledge base
- [ ] Future `predict_data_shape` calls check knowledge base before rules engine
- [ ] Tests: 3+ cases

**Commit:** `feat(agentic): feed execution results to knowledge base for future predictions`

---

### Task 15.8: Week 15 Gate Check & Final Polish

**Final integration tasks:**

1. End-to-end test: Build a 5-block ML pipeline (read CSV → train_test_split → StandardScaler → RandomForest → accuracy_score), click Run, see correct output
2. Export the pipeline, run it outside FlowCode, verify it works
3. Verify code preview artifact appears before execution
4. Verify execution summary artifact appears after execution
5. Run full test suite: `pnpm build && pnpm test && pnpm lint`

**Gate check:**

- [ ] `pnpm build` — all workspaces build
- [ ] `pnpm test` — 462+ tests passing (382 Phase 1B + 80 Phase 1C)
- [ ] `pnpm lint` — 0 errors
- [ ] 5-block ML pipeline executes correctly
- [ ] Exported `.py` runs standalone
- [ ] Console streams real-time output
- [ ] Execution summary artifact shows per-block timing
- [ ] All 12 success criteria from §7 met

**Commit:** `chore: Week 15 gate check — Phase 1C complete`

---

## 6. Phase 1C Deliverables Checklist

| #   | Deliverable                                                       | Task   | Status |
| --- | ----------------------------------------------------------------- | ------ | ------ |
| D1  | `@flowcode/code-gen` — graph-to-Python transpiler                 | 12.3   | [ ]    |
| D2  | `@flowcode/code-gen` — import resolution + deduplication          | 12.2   | [ ]    |
| D3  | `@flowcode/code-gen` — readable variable naming                   | 12.1   | [ ]    |
| D4  | `generate_code` agentic tool — transpiles graph + glue code slots | 13.3b  | [ ]    |
| D5  | `predict_data_shape` agentic tool — rules engine + AI fallback    | 13.3c  | [ ]    |
| D6  | `validate_pipeline` agentic tool — cycles, disconnected, empty    | 13.3a  | [ ]    |
| D7  | Code viewer panel with Monaco Editor + syntax highlighting        | 13.2   | [ ]    |
| D8  | Canvas-to-code sync (click block → highlight code)                | 13.2   | [ ]    |
| D9  | Code preview artifact produced before execution                   | 13.4   | [ ]    |
| D10 | Docker sandbox setup + execution service                          | 14.1-2 | [ ]    |
| D11 | Execution API routes (start, stop, WebSocket streaming)           | 14.3   | [ ]    |
| D12 | Console panel with real-time stdout/stderr + ANSI colors          | 15.2   | [ ]    |
| D13 | Run button with 3 modes (All, Selected, From Here)                | 15.3   | [ ]    |
| D14 | Visual execution status on block nodes                            | 15.4   | [ ]    |
| D15 | pip install for missing packages in sandbox                       | 14.2   | [ ]    |
| D16 | Export to `.py` + `requirements.txt`                              | 15.5   | [ ]    |
| D17 | Execution summary artifact (per-block timing + data shapes)       | 15.6   | [ ]    |
| D18 | Knowledge base fed with execution results                         | 15.7   | [ ]    |
| D19 | 80+ new tests (462+ cumulative)                                   | All    | [ ]    |
| D20 | `pnpm build && pnpm lint && pnpm test` green                      | 15.8   | [ ]    |

---

## 7. Phase 1C Success Metrics

From the Dev Pipeline (§19), all must be true before Phase 1C is complete:

| #   | Metric                                                              | How to Verify                            |
| --- | ------------------------------------------------------------------- | ---------------------------------------- |
| S1  | Build 5-block ML pipeline, click Run, see correct output            | E2E test                                 |
| S2  | Export as `.py` file, run outside FlowCode, works                   | Manual test + CI                         |
| S3  | Execution summary artifact shows per-block timing and data shapes   | Artifact panel inspection                |
| S4  | Code preview artifact maps blocks to code lines                     | Click block → code highlights            |
| S5  | Console panel streams real-time stdout/stderr during execution      | Run pipeline, observe console            |
| S6  | Run button has 3 modes: Run All, Run Selected, Run From Here        | UI test                                  |
| S7  | Missing pip packages auto-install in sandbox                        | Add xgboost block, run, no error         |
| S8  | Export produces `.py` + `requirements.txt` that works standalone    | Download and `pip install -r` + `python` |
| S9  | 80+ new tests passing                                               | `pnpm test` output                       |
| S10 | `pnpm build && pnpm lint && pnpm test` green across entire monorepo | CI pipeline                              |
| S11 | Predicted data shapes match actual shapes within 10% margin         | Compare predict_data_shape vs execution  |
| S12 | At least 3 external testers have tried it and given feedback        | Feedback log                             |

---

## 8. What Happens After Phase 1C

### Phase 2A: Agentic NL Pipeline Builder (Weeks 16–18)

Phase 2A is the "magic" phase — type a sentence, get a full pipeline. The NL builder is a full agentic system: it plans, shows the plan as an artifact, streams execution, and allows the user to steer the agent in real-time.

**What Phase 1C delivers to Phase 2A:**

- The transpiler can generate code for any pipeline → NL builder uses it
- The execution sandbox can run any pipeline → NL builder can test its output
- Artifact infrastructure is complete → NL builder produces plan artifacts
- The ReAct loop is proven → NL builder extends it for multi-block creation

> **After Phase 1C, you have a product.**
> **After Phase 2A, you have a product that feels like magic.**
> **After Phase 3, you have a platform.**

### Phase 2B: Advanced Export (Weeks 17–19)

- Export to Jupyter Notebook
- Export to Docker Compose
- Export to cloud deployment configs (AWS Lambda, etc.)

### Phase 2C: Pipeline Health & Verification (Weeks 18–20)

- Continuous pipeline validation
- Performance profiling artifacts
- Memory usage tracking per block

---

## APPENDIX A: New Prompt Templates for Phase 1C

### `glue-code-generation.txt`

Create in `packages/ai-client/src/prompts/glue-code-generation.txt`:

```text
You are FlowCode's glue code AI. Generate Python conversion code between incompatible types.

## Context
Source block: {{sourceBlockName}} ({{sourceModuleName}})
Source output type: {{sourceOutputType}}
Target block: {{targetBlockName}} ({{targetModuleName}})
Target input type: {{targetInputType}}

Source variable name: {{sourceVariable}}
Target expected format: {{targetFormat}}

## Instructions
Generate ONLY the Python conversion code (1-5 lines) that transforms the source output
into the target's expected input format. No imports (those are handled separately).

## Output Format
Return a JSON object:
{
  "code": "converted_var = source_var.values",
  "variableName": "converted_var",
  "importNeeded": null | "from X import Y"
}

Return ONLY valid JSON.
```

### `data-shape-prediction.txt`

Create in `packages/ai-client/src/prompts/data-shape-prediction.txt`:

```text
You are FlowCode's data shape prediction AI. Predict the output data shape of a Python operation.

## Context
Block: {{blockName}} ({{moduleName}})
Input data shapes: {{inputShapes}}
Parameters: {{parameters}}

## Instructions
Predict the output data shape including:
1. Column names and types (for DataFrames)
2. Shape dimensions (for arrays/tensors)
3. Approximate row count (for tabular data)

## Output Format
Return a JSON object:
{
  "columns": [{ "name": "col_name", "dtype": "float64" }],
  "shape": [100, 5],
  "rowCountEstimate": 100,
  "description": "Human-readable description of the output"
}

Return ONLY valid JSON.
```

---

## APPENDIX B: Environment Variable Reference

| Variable                        | Default                       | Description                        |
| ------------------------------- | ----------------------------- | ---------------------------------- |
| `FLOWCODE_ENABLE_EXECUTION`     | `false`                       | Toggle execution features          |
| `FLOWCODE_DOCKER_IMAGE`         | `flowcode-sandbox:python3.11` | Docker image for sandbox execution |
| `FLOWCODE_EXECUTION_TIMEOUT_MS` | `120000`                      | Max execution time (2 minutes)     |
| `FLOWCODE_EXECUTION_MEMORY_MB`  | `512`                         | Max memory per sandbox container   |
| `FLOWCODE_EXECUTION_CPU_QUOTA`  | `50`                          | CPU quota as percentage (50%)      |

---

## APPENDIX C: Test Distribution Target

| Area                          | Week 12 | Week 13 | Week 14 | Week 15 | Total  |
| ----------------------------- | ------- | ------- | ------- | ------- | ------ |
| `@flowcode/code-gen`          | 30      | —       | —       | —       | 30     |
| Agentic tools (3)             | —       | 15      | —       | —       | 15     |
| API routes (code-gen)         | —       | 6       | —       | —       | 6      |
| API routes (execution)        | —       | —       | 10      | —       | 10     |
| Execution service             | —       | —       | 8       | —       | 8      |
| Frontend (code viewer)        | —       | 5       | —       | —       | 5      |
| Frontend (execution store)    | —       | —       | —       | 8       | 8      |
| Frontend (console, run, etc.) | —       | —       | —       | 5       | 5      |
| Integration / E2E             | —       | —       | —       | 5       | 5      |
| **Weekly total**              | **30**  | **26**  | **18**  | **18**  | **92** |
| **Cumulative**                | 412     | 438     | 456     | 474     | 474    |

---

_End of Phase 1C Implementation Guide_
