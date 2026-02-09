# FlowCode — Phase 0: Foundation Implementation Guide
### The Complete Step-by-Step Blueprint for Weeks 1–3
**Version 2.1 — February 2026**

---

## WHY THIS DOCUMENT EXISTS

Phase 0 is the **NON-NEGOTIABLE** foundation. No parallel development happens until every item in this document is complete, reviewed, and merged to `main`. Every decision made here prevents weeks of refactoring later. If you skip a step, you will pay for it in Phase 1.

This document turns the high-level Phase 0 description from the Development Pipeline into **exact, actionable tasks** with file paths, code patterns, acceptance criteria, and the order they must be done in.

---

## TABLE OF CONTENTS
1. [Prerequisites & Environment Setup](#1-prerequisites--environment-setup)
2. [Week 1: Monorepo Initialization & Project Scaffold](#2-week-1-monorepo-initialization--project-scaffold)
3. [Week 2: Graph Schema, Artifact Types, AIProvider Interface & Design System](#3-week-2-graph-schema-artifact-types-aiprovider-interface--design-system)
4. [Week 3: Module Library, Search Index, Knowledge Base Schema & Canvas Bootstrap](#4-week-3-module-library-search-index-knowledge-base-schema--canvas-bootstrap)
5. [Phase 0 Deliverables Checklist](#5-phase-0-deliverables-checklist)
6. [Phase 0 Success Metrics](#6-phase-0-success-metrics)
7. [What Happens After Phase 0](#7-what-happens-after-phase-0)

---

## 1. Prerequisites & Environment Setup

Before writing a single line of code, every developer must have these installed and verified.

### 1.1 Required Software

| Tool | Minimum Version | Purpose | Verify Command |
|------|----------------|---------|----------------|
| **Node.js** | 20 LTS (v20.11+) | Runtime for all packages | `node --version` |
| **pnpm** | 9.0+ | Package manager (monorepo workspaces) | `pnpm --version` |
| **Git** | 2.40+ | Version control | `git --version` |
| **VS Code** | 1.99+ | Editor with Copilot integration | Check Help > About |
| **Docker** | 24.0+ | Execution sandbox (Phase 1C, but install now) | `docker --version` |
| **Python** | 3.11+ | Target language for generated pipelines | `python --version` |

### 1.2 VS Code Extensions (Required)

| Extension | ID | Why |
|-----------|-----|-----|
| Prettier | `esbenp.prettier-vscode` | Auto-format on save |
| ESLint | `dbaeumer.vscode-eslint` | Lint on save |
| Tailwind CSS IntelliSense | `bradlc.vscode-tailwindcss` | CSS token autocomplete |
| GitHub Copilot | `github.copilot` | AI-assisted coding |
| GitHub Copilot Chat | `github.copilot-chat` | Chat + prompt files + agents |

### 1.3 Accounts & Keys

| Service | What For | When Needed |
|---------|----------|-------------|
| GitHub | Repository hosting, CI/CD, OAuth | Now |
| Vercel | Frontend deployment | Week 1 |
| Railway | Backend deployment | Week 1 |
| Anthropic (Claude API) | AI provider | Phase 1B (get key now, don't integrate yet) |
| Neon / Supabase | PostgreSQL database | Week 1 (free tier is fine) |

### 1.4 Mandatory Reading

Every developer reads these **before** writing code:
1. `docs/FlowCode_Coding_Standards.md` — The complete coding standards document
2. `docs/FlowCode_Dev_Pipeline_V2.1_Agentic_v2.md` — Sections 1-6 (Overview through Phase 0)
3. `.github/copilot-instructions.md` — The always-on Copilot rules
4. `.github/instructions/typescript.instructions.md` — TypeScript rules
5. `.github/instructions/graph-schema.instructions.md` — Schema rules

---

## 2. Week 1: Monorepo Initialization & Project Scaffold

**Goal:** A working monorepo where `pnpm install && pnpm dev` starts the app in the browser with an empty canvas.

### Task 1.1: Initialize Git Repository

```bash
mkdir flowcode && cd flowcode
git init
git branch -M main
```

Create `.gitignore` at the project root:
```
node_modules/
dist/
.turbo/
.env
.env.local
*.local
.DS_Store
coverage/
.next/
```

**Acceptance:** `git status` shows clean working tree with `.gitignore`.

---

### Task 1.2: Initialize Turborepo Monorepo

```bash
pnpm init
```

Edit root `package.json`:
```jsonc
{
  "name": "flowcode",
  "private": true,
  "packageManager": "pnpm@9.15.0",
  "scripts": {
    "dev": "turbo dev",
    "build": "turbo build",
    "lint": "turbo lint",
    "type-check": "turbo type-check",
    "test": "turbo test",
    "format": "prettier --write \"**/*.{ts,tsx,json,md}\"",
    "format:check": "prettier --check \"**/*.{ts,tsx,json,md}\""
  },
  "devDependencies": {
    "turbo": "^2.x",
    "prettier": "^3.x",
    "typescript": "^5.x"
  }
}
```

Create `pnpm-workspace.yaml`:
```yaml
packages:
  - "apps/*"
  - "packages/*"
```

Create `turbo.json`:
```jsonc
{
  "$schema": "https://turbo.build/schema.json",
  "globalDependencies": ["**/.env.*local"],
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"]
    },
    "dev": {
      "cache": false,
      "persistent": true
    },
    "lint": {
      "dependsOn": ["^build"]
    },
    "type-check": {
      "dependsOn": ["^build"]
    },
    "test": {
      "dependsOn": ["^build"]
    }
  }
}
```

**Acceptance:** `pnpm install` and `pnpm turbo --version` both succeed.

---

### Task 1.3: Create Base TypeScript Configuration

Create `tsconfig.base.json` at root:
```jsonc
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true,
    "esModuleInterop": true,
    "moduleResolution": "bundler",
    "module": "ESNext",
    "target": "ES2022",
    "jsx": "react-jsx",
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "resolveJsonModule": true
  },
  "exclude": ["node_modules", "dist"]
}
```

**Critical:** Every `tsconfig.json` in every package/app extends this file. No package overrides `strict: false`. No exceptions.

---

### Task 1.4: Create Prettier Configuration

Create `.prettierrc` at root:
```jsonc
{
  "semi": true,
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100,
  "tabWidth": 2,
  "arrowParens": "always",
  "endOfLine": "lf"
}
```

Create `.prettierignore`:
```
node_modules
dist
.turbo
coverage
pnpm-lock.yaml
```

---

### Task 1.5: Create Shared ESLint Configuration Package

**Path:** `packages/eslint-config/`

```
packages/eslint-config/
├── package.json
├── index.js          # Base config (all packages)
├── react.js          # React-specific rules (apps/web)
└── README.md
```

`packages/eslint-config/package.json`:
```jsonc
{
  "name": "@flowcode/eslint-config",
  "version": "0.0.1",
  "private": true,
  "main": "index.js",
  "dependencies": {
    "@typescript-eslint/eslint-plugin": "^8.x",
    "@typescript-eslint/parser": "^8.x",
    "eslint-plugin-import": "^2.x",
    "eslint-config-prettier": "^9.x"
  }
}
```

`packages/eslint-config/index.js` — Key rules that enforce our standards:
```javascript
/** @type {import('eslint').Linter.Config} */
module.exports = {
  parser: '@typescript-eslint/parser',
  plugins: ['@typescript-eslint', 'import'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/strict-type-checked',
    'prettier',
  ],
  rules: {
    // === STRICT TYPE RULES ===
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
    '@typescript-eslint/no-non-null-assertion': 'warn',

    // === NO ENUMS ===
    'no-restricted-syntax': [
      'error',
      { selector: 'TSEnumDeclaration', message: 'Use `as const` objects instead of enums.' },
    ],

    // === NO DEFAULT EXPORTS ===
    'import/no-default-export': 'error',

    // === IMPORT ORDER ===
    'import/order': [
      'error',
      {
        groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
        pathGroups: [
          { pattern: '@flowcode/**', group: 'internal', position: 'before' },
        ],
        pathGroupsExcludedImportTypes: ['builtin'],
        'newlines-between': 'always',
        alphabetize: { order: 'asc' },
      },
    ],

    // === NO CONSOLE ===
    'no-console': ['error', { allow: ['warn', 'error'] }],
  },
};
```

`packages/eslint-config/react.js`:
```javascript
/** @type {import('eslint').Linter.Config} */
module.exports = {
  extends: [
    './index.js',
    'plugin:react/recommended',
    'plugin:react-hooks/recommended',
  ],
  settings: { react: { version: 'detect' } },
  rules: {
    'react/react-in-jsx-scope': 'off',
    'react/prop-types': 'off',
  },
};
```

---

### Task 1.6: Set Up Git Hooks (Husky + lint-staged + commitlint)

Install at root:
```bash
pnpm add -D husky lint-staged @commitlint/cli @commitlint/config-conventional -w
pnpm exec husky init
```

Create `commitlint.config.js`:
```javascript
module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-enum': [
      2,
      'always',
      ['canvas', 'ai', 'agentic', 'graph', 'code-gen', 'execution', 'ui', 'api', 'quota', 'deps', 'ci'],
    ],
  },
};
```

Create `.lintstagedrc.json`:
```jsonc
{
  "*.{ts,tsx}": ["eslint --fix", "prettier --write"],
  "*.{json,md,yml,yaml}": ["prettier --write"]
}
```

Update `.husky/pre-commit`:
```bash
pnpm exec lint-staged
```

Create `.husky/commit-msg`:
```bash
pnpm exec commitlint --edit $1
```

**Acceptance:** Attempting to commit with message `bad message` fails. Committing with `chore(ci): add commitlint` succeeds.

---

### Task 1.7: Create the `@flowcode/types` Package (Skeleton)

**Path:** `packages/types/`

```
packages/types/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts          # Barrel export
│   ├── graph.ts          # FlowGraph, FlowNode, Port, FlowEdge (Week 2)
│   ├── artifacts.ts      # Artifact types (Week 2)
│   ├── ai/
│   │   └── provider.ts   # AIProvider interface (Week 2)
│   ├── api/
│   │   ├── contracts.ts  # API request/response schemas (Week 2)
│   │   └── quota.ts      # Quota types (Week 2)
│   └── errors.ts         # Custom error classes (Week 2)
└── README.md
```

`packages/types/package.json`:
```jsonc
{
  "name": "@flowcode/types",
  "version": "0.0.1",
  "private": true,
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "scripts": {
    "build": "tsc",
    "dev": "tsc --watch",
    "type-check": "tsc --noEmit",
    "lint": "eslint src/",
    "test": "vitest run"
  },
  "dependencies": {
    "nanoid": "^5.x",
    "zod": "^3.x"
  },
  "devDependencies": {
    "@flowcode/eslint-config": "workspace:*",
    "typescript": "^5.x",
    "vitest": "^2.x"
  }
}
```

`packages/types/tsconfig.json`:
```jsonc
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*.ts"]
}
```

`packages/types/src/index.ts` (skeleton — populated in Week 2):
```typescript
// Graph types
export * from './graph';

// Artifact types
export * from './artifacts';

// AI provider
export * from './ai/provider';

// API contracts
export * from './api/contracts';
export * from './api/quota';

// Errors
export * from './errors';
```

---

### Task 1.8: Create the `@flowcode/ui` Package (Skeleton)

**Path:** `packages/ui/`

```
packages/ui/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts
│   ├── components/
│   │   ├── Button.tsx
│   │   ├── Input.tsx
│   │   └── ... (design system components — Week 2)
│   ├── artifacts/           # Artifact display components
│   │   ├── ArtifactCard.tsx
│   │   ├── ConfidenceBadge.tsx
│   │   ├── PlanViewer.tsx
│   │   ├── DataShapeTooltip.tsx
│   │   └── ValidationReport.tsx
│   └── tokens/
│       └── colors.ts         # Semantic color tokens
└── README.md
```

`packages/ui/package.json`:
```jsonc
{
  "name": "@flowcode/ui",
  "version": "0.0.1",
  "private": true,
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "scripts": {
    "build": "tsc",
    "dev": "tsc --watch",
    "lint": "eslint src/",
    "test": "vitest run",
    "storybook": "storybook dev -p 6006",
    "build-storybook": "storybook build"
  },
  "dependencies": {
    "@flowcode/types": "workspace:*",
    "react": "^18.x",
    "react-dom": "^18.x"
  },
  "devDependencies": {
    "@flowcode/eslint-config": "workspace:*",
    "@storybook/react-vite": "^8.x",
    "typescript": "^5.x",
    "vitest": "^2.x"
  }
}
```

---

### Task 1.9: Create the `@flowcode/graph-engine` Package (Skeleton)

**Path:** `packages/graph-engine/`

```
packages/graph-engine/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts
│   ├── validate.ts       # Graph validation functions
│   ├── traverse.ts       # DAG traversal (topological sort)
│   └── compile.ts        # Graph compilation helpers
└── README.md
```

Dependencies: `@flowcode/types: workspace:*`

---

### Task 1.10: Create the `@flowcode/code-gen` Package (Skeleton)

**Path:** `packages/code-gen/`

```
packages/code-gen/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts
│   ├── transpiler.ts     # Graph-to-Python transpiler
│   ├── imports.ts         # Import resolution
│   └── naming.ts          # Variable naming strategy
└── README.md
```

Dependencies: `@flowcode/types: workspace:*`, `@flowcode/graph-engine: workspace:*`

---

### Task 1.11: Create the `@flowcode/ai-client` Package (Skeleton)

**Path:** `packages/ai-client/`

```
packages/ai-client/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts
│   ├── router.ts              # Task-to-provider routing
│   ├── providers/
│   │   └── claude-provider.ts  # Implement in Phase 1B
│   ├── prompts/
│   │   └── .gitkeep            # Versioned prompt templates go here
│   └── cache/
│       └── response-cache.ts   # AI response caching
└── README.md
```

Dependencies: `@flowcode/types: workspace:*`

**Critical Rule:** This package will have NO functional provider implementations in Phase 0. Only the structure and interfaces. The `claude-provider.ts` file should contain a stub that throws `AIServiceError('Claude provider not yet implemented')`.

---

### Task 1.12: Create the `@flowcode/agentic` Package (Skeleton)

**Path:** `packages/agentic/`

```
packages/agentic/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts
│   ├── agent.ts                  # Core ReAct loop (Phase 1B)
│   ├── planner.ts                # NL → step plans (Phase 2A)
│   ├── executor.ts               # Step execution (Phase 1B)
│   ├── observer.ts               # Result evaluation (Phase 1B)
│   ├── router.ts                 # AI tier routing
│   ├── tools/
│   │   ├── tool-registry.ts      # Central registry
│   │   ├── create-block.ts
│   │   ├── remove-block.ts
│   │   ├── connect-ports.ts
│   │   ├── disconnect-ports.ts
│   │   ├── update-parameters.ts
│   │   ├── validate-connection.ts
│   │   ├── validate-pipeline.ts
│   │   ├── generate-code.ts
│   │   ├── predict-data-shape.ts
│   │   ├── suggest-fix.ts
│   │   ├── search-modules.ts
│   │   └── knowledge-base.ts
│   ├── artifacts/
│   │   ├── plan-artifact.ts
│   │   ├── validation-report.ts
│   │   ├── data-shape-artifact.ts
│   │   ├── code-preview-artifact.ts
│   │   ├── execution-summary.ts
│   │   └── confidence-score.ts
│   └── knowledge/
│       ├── knowledge-store.ts
│       ├── pattern-extractor.ts
│       └── pattern-applier.ts
└── README.md
```

Dependencies: `@flowcode/types: workspace:*`, `@flowcode/ai-client: workspace:*`

**In Phase 0:** All files export stubs with `// TODO (FC-XXX): Implement in Phase 1B/2A` comments. The package must be **importable and buildable** — just not functional.

---

### Task 1.13: Create the `apps/web` Frontend Application

```bash
cd apps/
pnpm create vite web --template react-ts
cd web
```

Install core dependencies:
```bash
pnpm add @xyflow/react zustand immer nanoid zod
pnpm add @flowcode/types@workspace:* @flowcode/ui@workspace:*
pnpm add -D @flowcode/eslint-config@workspace:* tailwindcss @tailwindcss/vite vitest @testing-library/react
```

**Folder structure** (create empty directories for consistency):
```
apps/web/src/
├── components/
│   ├── canvas/
│   │   └── .gitkeep
│   ├── panels/
│   │   └── .gitkeep
│   ├── artifacts/
│   │   └── .gitkeep
│   ├── common/
│   │   └── .gitkeep
│   └── layout/
│       └── .gitkeep
├── hooks/
│   └── .gitkeep
├── stores/
│   └── .gitkeep
├── lib/
│   └── .gitkeep
├── App.tsx
├── main.tsx
└── index.css
```

`apps/web/tsconfig.json`:
```jsonc
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist"
  },
  "include": ["src/**/*.ts", "src/**/*.tsx"]
}
```

`apps/web/src/App.tsx` — Minimal empty canvas:
```tsx
import { ReactFlow, Background, Controls, MiniMap } from '@xyflow/react';
import '@xyflow/react/dist/style.css';

export const App = () => {
  return (
    <div className="h-screen w-screen bg-primary">
      <ReactFlow
        nodes={[]}
        edges={[]}
        fitView
      >
        <Background />
        <Controls />
        <MiniMap />
      </ReactFlow>
    </div>
  );
};
```

**Acceptance:** `pnpm dev` in `apps/web` shows a blank React Flow canvas in the browser with background grid, controls, and minimap.

---

### Task 1.14: Create the `apps/api` Backend Application

**Path:** `apps/api/`

```bash
mkdir -p apps/api/src/{routes,services,middleware}
cd apps/api && pnpm init
```

Install dependencies:
```bash
pnpm add fastify @fastify/cors @fastify/websocket zod
pnpm add @flowcode/types@workspace:*
pnpm add -D @flowcode/eslint-config@workspace:* typescript vitest
```

**Folder structure:**
```
apps/api/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts              # Server entry point
│   ├── routes/
│   │   ├── projects.ts       # /api/v1/projects
│   │   ├── graphs.ts         # /api/v1/projects/:id/graph
│   │   ├── execution.ts      # /api/v1/execute (Phase 1C)
│   │   ├── ai.ts             # /api/v1/ai/* (Phase 1B)
│   │   └── quota.ts          # /api/v1/quota (Phase 1B)
│   ├── services/
│   │   ├── project-service.ts
│   │   ├── graph-service.ts
│   │   ├── execution-service.ts  # (Phase 1C)
│   │   ├── ai-service.ts         # (Phase 1B)
│   │   └── quota-service.ts      # (Phase 1B)
│   └── middleware/
│       ├── auth.ts               # (placeholder)
│       ├── error-handler.ts
│       └── rate-limiter.ts       # (Phase 1B)
└── README.md
```

`apps/api/src/index.ts` — Minimal server:
```typescript
import Fastify from 'fastify';
import cors from '@fastify/cors';

const PORT = Number(process.env.FLOWCODE_API_PORT) || 3001;

async function start(): Promise<void> {
  const app = Fastify({ logger: true });

  await app.register(cors, { origin: true });

  app.get('/api/v1/health', async () => ({ success: true, data: { status: 'ok' } }));

  await app.listen({ port: PORT, host: '0.0.0.0' });
}

start().catch((err: unknown) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
```

**Acceptance:** `pnpm dev` starts Fastify. `curl http://localhost:3001/api/v1/health` returns `{ "success": true, "data": { "status": "ok" } }`.

---

### Task 1.15: Set Up CI/CD Pipeline (GitHub Actions)

Create `.github/workflows/ci.yml`:
```yaml
name: CI

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v4
        with:
          version: 9

      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'pnpm'

      - run: pnpm install --frozen-lockfile

      - name: Lint
        run: pnpm lint

      - name: Type Check
        run: pnpm type-check

      - name: Test
        run: pnpm test

      - name: Build
        run: pnpm build
```

**Acceptance:** Push to GitHub. CI runs. All 4 steps pass (even if tests are empty at this point).

---

### Task 1.16: Create Environment Configuration

Create `.env.example` at root:
```bash
# === API ===
FLOWCODE_API_URL=http://localhost:3001
FLOWCODE_API_PORT=3001

# === AI (Phase 1B — do NOT add keys yet) ===
# FLOWCODE_CLAUDE_API_KEY=sk-ant-...
# FLOWCODE_CLAUDE_MODEL=claude-sonnet-4-5-20250929
# FLOWCODE_LOCAL_MODEL_URL=http://localhost:11434

# === Execution (Phase 1C) ===
# FLOWCODE_SANDBOX_IMAGE=flowcode-sandbox:latest
# FLOWCODE_SANDBOX_TIMEOUT_MS=30000

# === Database ===
# FLOWCODE_DATABASE_URL=postgresql://...

# === Feature Flags ===
FLOWCODE_ENABLE_AI_BLOCKS=false
FLOWCODE_ENABLE_EXECUTION=false
FLOWCODE_ENABLE_LOCAL_AI=false
```

Create `packages/types/src/config.ts` with Zod validation for environment variables:
```typescript
import { z } from 'zod';

export const EnvSchema = z.object({
  FLOWCODE_API_URL: z.string().url().default('http://localhost:3001'),
  FLOWCODE_API_PORT: z.coerce.number().default(3001),
  FLOWCODE_ENABLE_AI_BLOCKS: z.coerce.boolean().default(false),
  FLOWCODE_ENABLE_EXECUTION: z.coerce.boolean().default(false),
  FLOWCODE_ENABLE_LOCAL_AI: z.coerce.boolean().default(false),
});

export type EnvConfig = z.infer<typeof EnvSchema>;
```

---

### Task 1.17: Deploy Skeleton

1. **Frontend (Vercel):** Connect the GitHub repo. Set root directory to `apps/web`. Build command: `pnpm build --filter=web`. Deploy.
2. **Backend (Railway):** Connect the GitHub repo. Set root directory to `apps/api`. Start command: `pnpm start`. Deploy.

**Acceptance:** Both URLs return a working response. Frontend shows blank canvas. Backend health check returns `200 OK`.

---

### Week 1 Commit Sequence

```
chore(ci): initialize monorepo with Turborepo and pnpm
chore(ci): add base tsconfig, prettier, and eslint config
chore(ci): add husky, lint-staged, and commitlint
feat(graph): create @flowcode/types package skeleton
feat(ui): create @flowcode/ui package skeleton
feat(graph): create @flowcode/graph-engine package skeleton
feat(code-gen): create @flowcode/code-gen package skeleton
feat(ai): create @flowcode/ai-client package skeleton
feat(agentic): create @flowcode/agentic package skeleton
feat(canvas): create apps/web with empty React Flow canvas
feat(api): create apps/api with Fastify health endpoint
chore(ci): add GitHub Actions CI pipeline
chore(ci): add environment configuration with Zod validation
chore(ci): deploy skeleton to Vercel and Railway
```

---

## 3. Week 2: Graph Schema, Artifact Types, AIProvider Interface & Design System

**Goal:** The shared contracts that every layer depends on are complete, tested, and locked. The design system is built and visible in Storybook.

---

### Task 2.1: Implement Core Graph Schema

**File:** `packages/types/src/graph.ts`

This is the **most important code in the entire project**. Every other layer reads from and writes to this schema. Get it right.

```typescript
import { z } from 'zod';
import { nanoid } from 'nanoid';

// ============================================================
//  ID Generation
// ============================================================

export function createNodeId(): string {
  return `node_${nanoid(10)}`;
}

export function createEdgeId(
  sourceNodeId: string,
  sourcePortId: string,
  targetNodeId: string,
  targetPortId: string,
): string {
  return `${sourceNodeId}:${sourcePortId}->${targetNodeId}:${targetPortId}`;
}

export function createArtifactId(): string {
  return `art_${nanoid(10)}`;
}

// ============================================================
//  Const Objects (Not Enums!)
// ============================================================

export const PORT_DATA_TYPE = {
  DATAFRAME: 'dataframe',
  SERIES: 'series',
  STRING: 'string',
  NUMBER: 'number',
  BOOLEAN: 'boolean',
  IMAGE: 'image',
  MODEL: 'model',
  ARRAY: 'array',
  FILE: 'file',
  DICT: 'dict',
  ANY: 'any',
} as const;

export type PortDataType = typeof PORT_DATA_TYPE[keyof typeof PORT_DATA_TYPE];

export const PORT_DIRECTION = {
  INPUT: 'input',
  OUTPUT: 'output',
} as const;

export type PortDirection = typeof PORT_DIRECTION[keyof typeof PORT_DIRECTION];

export const NODE_CATEGORY = {
  DATA_IO: 'data-io',
  DATA_TRANSFORM: 'data-transform',
  DATA_CLEAN: 'data-clean',
  ML_MODEL: 'ml-model',
  ML_EVALUATE: 'ml-evaluate',
  VISUALIZATION: 'visualization',
  UTILITY: 'utility',
  CUSTOM: 'custom',
} as const;

export type NodeCategory = typeof NODE_CATEGORY[keyof typeof NODE_CATEGORY];

export const NODE_TYPE = {
  BLOCK: 'block',
  GROUP: 'group',
  NOTE: 'note',
} as const;

export type NodeType = typeof NODE_TYPE[keyof typeof NODE_TYPE];

export const VALIDATION_LEVEL = {
  OK: 'ok',
  WARNING: 'warning',
  ERROR: 'error',
} as const;

export type ValidationLevel = typeof VALIDATION_LEVEL[keyof typeof VALIDATION_LEVEL];

export const GRAPH_LANGUAGE = {
  PYTHON: 'python',
  JAVASCRIPT: 'javascript',
} as const;

export type GraphLanguage = typeof GRAPH_LANGUAGE[keyof typeof GRAPH_LANGUAGE];

// ============================================================
//  Interfaces
// ============================================================

export interface Position {
  x: number;
  y: number;
}

export interface Port {
  id: string;
  label: string;
  direction: PortDirection;
  dataType: PortDataType;
  required: boolean;
  description: string;
  defaultValue?: unknown;
}

export interface Parameter {
  id: string;
  name: string;
  type: 'string' | 'number' | 'boolean' | 'select' | 'code';
  value: unknown;
  options?: string[];    // for 'select' type
  description: string;
  required: boolean;
}

export interface FlowNodeData {
  moduleName: string;
  label: string;
  description: string;
  category: NodeCategory;
  ports: Port[];
  parameters: Parameter[];
  aiGenerated: boolean;
  cached: boolean;
}

export interface FlowNode {
  id: string;
  type: NodeType;
  position: Position;
  data: FlowNodeData;
}

export interface FlowEdge {
  id: string;
  source: string;
  sourceHandle: string;
  target: string;
  targetHandle: string;
  validated: boolean;
  validationLevel: ValidationLevel;
}

export interface GraphMetadata {
  createdAt: string;
  updatedAt: string;
  description: string;
  tags: string[];
}

export interface FlowGraph {
  id: string;
  version: '1.0';
  name: string;
  language: GraphLanguage;
  nodes: FlowNode[];
  edges: FlowEdge[];
  metadata: GraphMetadata;
}

// ============================================================
//  Zod Schemas (Mirror Every Interface)
// ============================================================

export const PositionSchema = z.object({
  x: z.number(),
  y: z.number(),
});

export const PortSchema = z.object({
  id: z.string(),
  label: z.string(),
  direction: z.enum(['input', 'output']),
  dataType: z.enum([
    'dataframe', 'series', 'string', 'number', 'boolean',
    'image', 'model', 'array', 'file', 'dict', 'any',
  ]),
  required: z.boolean(),
  description: z.string(),
  defaultValue: z.unknown().optional(),
});

export const ParameterSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(['string', 'number', 'boolean', 'select', 'code']),
  value: z.unknown(),
  options: z.array(z.string()).optional(),
  description: z.string(),
  required: z.boolean(),
});

export const FlowNodeDataSchema = z.object({
  moduleName: z.string(),
  label: z.string(),
  description: z.string(),
  category: z.enum([
    'data-io', 'data-transform', 'data-clean', 'ml-model',
    'ml-evaluate', 'visualization', 'utility', 'custom',
  ]),
  ports: z.array(PortSchema),
  parameters: z.array(ParameterSchema),
  aiGenerated: z.boolean(),
  cached: z.boolean(),
});

export const FlowNodeSchema = z.object({
  id: z.string(),
  type: z.enum(['block', 'group', 'note']),
  position: PositionSchema,
  data: FlowNodeDataSchema,
});

export const FlowEdgeSchema = z.object({
  id: z.string(),
  source: z.string(),
  sourceHandle: z.string(),
  target: z.string(),
  targetHandle: z.string(),
  validated: z.boolean(),
  validationLevel: z.enum(['ok', 'warning', 'error']),
});

export const GraphMetadataSchema = z.object({
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  description: z.string(),
  tags: z.array(z.string()),
});

export const FlowGraphSchema = z.object({
  id: z.string(),
  version: z.literal('1.0'),
  name: z.string(),
  language: z.enum(['python', 'javascript']),
  nodes: z.array(FlowNodeSchema),
  edges: z.array(FlowEdgeSchema),
  metadata: GraphMetadataSchema,
});

// ============================================================
//  Type Guards
// ============================================================

export function isFlowGraph(data: unknown): data is FlowGraph {
  return FlowGraphSchema.safeParse(data).success;
}

export function isFlowNode(data: unknown): data is FlowNode {
  return FlowNodeSchema.safeParse(data).success;
}
```

**Acceptance:** The file compiles. All types are exported. Zod schemas parse valid data and reject invalid data. This is tested in Task 2.3.

---

### Task 2.2: Implement Artifact Types

**File:** `packages/types/src/artifacts.ts`

```typescript
import { z } from 'zod';

// ============================================================
//  Artifact Const Objects
// ============================================================

export const ARTIFACT_TYPE = {
  PLAN: 'plan',
  VALIDATION_REPORT: 'validation-report',
  DATA_SHAPE: 'data-shape',
  CODE_PREVIEW: 'code-preview',
  EXECUTION_SUMMARY: 'execution-summary',
  CONFIDENCE_SCORE: 'confidence-score',
} as const;

export type ArtifactType = typeof ARTIFACT_TYPE[keyof typeof ARTIFACT_TYPE];

export const ARTIFACT_STATUS = {
  PENDING: 'pending',
  COMPLETED: 'completed',
  FAILED: 'failed',
} as const;

export type ArtifactStatus = typeof ARTIFACT_STATUS[keyof typeof ARTIFACT_STATUS];

// ============================================================
//  Base Artifact Interface
// ============================================================

export interface Artifact {
  id: string;
  type: ArtifactType;
  createdAt: string;
  relatedNodeIds: string[];
  relatedEdgeIds: string[];
  status: ArtifactStatus;
}

// ============================================================
//  Specific Artifact Types
// ============================================================

export interface PlanStep {
  stepNumber: number;
  description: string;
  toolName: string;
  status: 'pending' | 'in-progress' | 'completed' | 'failed';
}

export interface PlanArtifact extends Artifact {
  type: 'plan';
  data: {
    steps: PlanStep[];
    reasoning: string;
    estimatedBlocks: number;
    estimatedConnections: number;
  };
}

export interface ValidationReportArtifact extends Artifact {
  type: 'validation-report';
  data: {
    edgeId: string;
    level: 'ok' | 'warning' | 'error';
    message: string;
    reasoning: string;
    suggestedFix?: string;
  };
}

export interface DataShapeArtifact extends Artifact {
  type: 'data-shape';
  data: {
    edgeId: string;
    predictedType: string;
    predictedColumns?: string[];
    predictedRowCount?: number;
    confidence: number;
  };
}

export interface CodePreviewArtifact extends Artifact {
  type: 'code-preview';
  data: {
    code: string;
    language: string;
    blockMappings: Array<{
      nodeId: string;
      startLine: number;
      endLine: number;
    }>;
  };
}

export interface ExecutionSummaryArtifact extends Artifact {
  type: 'execution-summary';
  data: {
    totalDurationMs: number;
    blocks: Array<{
      nodeId: string;
      durationMs: number;
      memoryMb: number;
      status: 'success' | 'error';
      error?: string;
    }>;
    actualDataShapes: Array<{
      edgeId: string;
      actualType: string;
      matchesPrediction: boolean;
    }>;
  };
}

export interface ConfidenceScoreArtifact extends Artifact {
  type: 'confidence-score';
  data: {
    nodeId: string;
    score: number;
    factors: Array<{
      factor: string;
      impact: 'positive' | 'negative';
      detail: string;
    }>;
  };
}

// Union type for all artifacts
export type AnyArtifact =
  | PlanArtifact
  | ValidationReportArtifact
  | DataShapeArtifact
  | CodePreviewArtifact
  | ExecutionSummaryArtifact
  | ConfidenceScoreArtifact;

// ============================================================
//  Zod Schemas
// ============================================================

export const ArtifactBaseSchema = z.object({
  id: z.string(),
  type: z.enum([
    'plan', 'validation-report', 'data-shape',
    'code-preview', 'execution-summary', 'confidence-score',
  ]),
  createdAt: z.string().datetime(),
  relatedNodeIds: z.array(z.string()),
  relatedEdgeIds: z.array(z.string()),
  status: z.enum(['pending', 'completed', 'failed']),
});

export const PlanStepSchema = z.object({
  stepNumber: z.number().int().positive(),
  description: z.string(),
  toolName: z.string(),
  status: z.enum(['pending', 'in-progress', 'completed', 'failed']),
});

export const PlanArtifactSchema = ArtifactBaseSchema.extend({
  type: z.literal('plan'),
  data: z.object({
    steps: z.array(PlanStepSchema),
    reasoning: z.string(),
    estimatedBlocks: z.number().int().nonnegative(),
    estimatedConnections: z.number().int().nonnegative(),
  }),
});

export const ConfidenceScoreArtifactSchema = ArtifactBaseSchema.extend({
  type: z.literal('confidence-score'),
  data: z.object({
    nodeId: z.string(),
    score: z.number().min(0).max(100),
    factors: z.array(z.object({
      factor: z.string(),
      impact: z.enum(['positive', 'negative']),
      detail: z.string(),
    })),
  }),
});

// Add remaining schemas following the same pattern...
```

---

### Task 2.3: Implement AIProvider Interface

**File:** `packages/types/src/ai/provider.ts`

```typescript
import { z } from 'zod';

import type { FlowGraph, Port } from '../graph';

// ============================================================
//  AI Request/Response Types
// ============================================================

export interface AIBlockGenRequest {
  moduleName: string;
  context: FlowGraph;
  language: 'python' | 'javascript';
}

export interface AIBlockGenResponse {
  ports: Port[];
  description: string;
  suggestedConnections: Array<{
    fromPortId: string;
    toNodeId: string;
    toPortId: string;
  }>;
  confidence: number;
}

export interface AIValidationRequest {
  sourcePort: Port;
  targetPort: Port;
  context: FlowGraph;
}

export interface AIValidationResponse {
  valid: boolean;
  level: 'error' | 'warning' | 'ok';
  message: string;
  reasoning: string;
  suggestedFix?: {
    description: string;
    autoApplicable: boolean;
  };
}

export interface AINLRequest {
  prompt: string;
  context: FlowGraph;
  userPreferences?: Record<string, unknown>;
}

export interface AIAnalysisRequest {
  graph: FlowGraph;
  analysisType: 'health' | 'optimization' | 'data-shape';
}

export interface AIAnalysisResponse {
  issues: Array<{
    severity: 'error' | 'warning' | 'info';
    nodeId?: string;
    edgeId?: string;
    message: string;
    suggestedFix?: string;
  }>;
  score: number;
}

export interface AICodeGenRequest {
  graph: FlowGraph;
  targetNodeIds?: string[];
}

// ============================================================
//  The AIProvider Interface (THE Abstraction)
// ============================================================

export interface AIProvider {
  readonly id: string;
  readonly name: string;
  readonly tier: 'cloud' | 'local';
  readonly costPerToken: number;

  generateBlock(req: AIBlockGenRequest): Promise<AIBlockGenResponse>;
  validateConnection(req: AIValidationRequest): Promise<AIValidationResponse>;
  generatePipeline(req: AINLRequest): Promise<FlowGraph>;
  analyzePipeline(req: AIAnalysisRequest): Promise<AIAnalysisResponse>;
  generateCode(req: AICodeGenRequest): Promise<string>;
}

// ============================================================
//  Zod Schemas for AI Types
// ============================================================

export const AIBlockGenRequestSchema = z.object({
  moduleName: z.string().min(1),
  context: z.unknown(), // FlowGraphSchema is heavy; validate at call site
  language: z.enum(['python', 'javascript']),
});

export const AIBlockGenResponseSchema = z.object({
  ports: z.array(z.unknown()), // Validated against PortSchema at call site
  description: z.string(),
  suggestedConnections: z.array(z.object({
    fromPortId: z.string(),
    toNodeId: z.string(),
    toPortId: z.string(),
  })),
  confidence: z.number().min(0).max(1),
});

export const AIValidationResponseSchema = z.object({
  valid: z.boolean(),
  level: z.enum(['error', 'warning', 'ok']),
  message: z.string(),
  reasoning: z.string(),
  suggestedFix: z.object({
    description: z.string(),
    autoApplicable: z.boolean(),
  }).optional(),
});
```

---

### Task 2.4: Implement Error Classes

**File:** `packages/types/src/errors.ts`

```typescript
export class FlowCodeError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly context?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'FlowCodeError';
  }
}

export class GraphValidationError extends FlowCodeError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'GRAPH_VALIDATION_ERROR', context);
    this.name = 'GraphValidationError';
  }
}

export class AIServiceError extends FlowCodeError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'AI_SERVICE_ERROR', context);
    this.name = 'AIServiceError';
  }
}

export class ExecutionError extends FlowCodeError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'EXECUTION_ERROR', context);
    this.name = 'ExecutionError';
  }
}

export class ConnectionError extends FlowCodeError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'CONNECTION_ERROR', context);
    this.name = 'ConnectionError';
  }
}

export class QuotaExceededError extends FlowCodeError {
  constructor(
    public readonly tokensUsed: number,
    public readonly tokensLimit: number,
    public readonly resetTimestamp: string,
  ) {
    super(
      `Quota exceeded: ${tokensUsed}/${tokensLimit} tokens used. Resets at ${resetTimestamp}.`,
      'QUOTA_EXCEEDED',
      { tokensUsed, tokensLimit, resetTimestamp },
    );
    this.name = 'QuotaExceededError';
  }
}
```

---

### Task 2.5: Implement Quota Types

**File:** `packages/types/src/api/quota.ts`

```typescript
import { z } from 'zod';

export const QUOTA_TIER = {
  FREE: 'free',
  PRO: 'pro',
  TEAM: 'team',
  SELF_HOSTED: 'self-hosted',
} as const;

export type QuotaTier = typeof QUOTA_TIER[keyof typeof QUOTA_TIER];

export interface QuotaUsage {
  userId: string;
  tokensUsed: number;
  tokensLimit: number;
  periodStart: string;
  periodEnd: string;
  tier: QuotaTier;
}

export const QuotaUsageSchema = z.object({
  userId: z.string(),
  tokensUsed: z.number().int().nonnegative(),
  tokensLimit: z.number().int().positive(),
  periodStart: z.string().datetime(),
  periodEnd: z.string().datetime(),
  tier: z.enum(['free', 'pro', 'team', 'self-hosted']),
});
```

---

### Task 2.6: Implement API Contract Types

**File:** `packages/types/src/api/contracts.ts`

```typescript
import { z } from 'zod';

// ============================================================
//  Generic API Response Wrappers
// ============================================================

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

// ============================================================
//  WebSocket Message Types
// ============================================================

export const WS_MESSAGE_TYPE = {
  EXECUTION_START: 'execution:start',
  EXECUTION_OUTPUT: 'execution:output',
  EXECUTION_ERROR: 'execution:error',
  EXECUTION_COMPLETE: 'execution:complete',
  AGENT_STEP: 'agent:step',
  AGENT_ARTIFACT: 'agent:artifact',
  AGENT_COMPLETE: 'agent:complete',
} as const;

export type WsMessageType = typeof WS_MESSAGE_TYPE[keyof typeof WS_MESSAGE_TYPE];

export interface WsMessage {
  type: WsMessageType;
  payload: unknown;
}

export const WsMessageSchema = z.object({
  type: z.string(),
  payload: z.unknown(),
});

// ============================================================
//  Project CRUD Schemas
// ============================================================

export const CreateProjectSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).default(''),
  language: z.enum(['python', 'javascript']).default('python'),
});

export const UpdateProjectSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional(),
});
```

---

### Task 2.7: Write Graph Schema Tests

**File:** `packages/types/src/graph.test.ts`

Write at minimum these tests:

```typescript
import { describe, it, expect } from 'vitest';

import {
  FlowGraphSchema,
  FlowNodeSchema,
  FlowEdgeSchema,
  PortSchema,
  createNodeId,
  createEdgeId,
  createArtifactId,
  isFlowGraph,
} from './graph';

describe('ID Generation', () => {
  it('should create node IDs with node_ prefix', () => { /* ... */ });
  it('should create unique node IDs', () => { /* ... */ });
  it('should create edge IDs from source and target', () => { /* ... */ });
  it('should create artifact IDs with art_ prefix', () => { /* ... */ });
});

describe('FlowGraphSchema', () => {
  it('should parse a valid graph', () => { /* ... */ });
  it('should reject a graph without version', () => { /* ... */ });
  it('should reject a graph with invalid version', () => { /* ... */ });
  it('should reject a graph with invalid language', () => { /* ... */ });
});

describe('FlowNodeSchema', () => {
  it('should parse a valid block node', () => { /* ... */ });
  it('should reject a node with invalid category', () => { /* ... */ });
  it('should reject a node without position', () => { /* ... */ });
});

describe('PortSchema', () => {
  it('should parse a valid input port', () => { /* ... */ });
  it('should parse a valid output port', () => { /* ... */ });
  it('should reject a port with invalid direction', () => { /* ... */ });
  it('should reject a port with invalid dataType', () => { /* ... */ });
});

describe('FlowEdgeSchema', () => {
  it('should parse a valid edge', () => { /* ... */ });
  it('should reject an edge with invalid validationLevel', () => { /* ... */ });
});

describe('isFlowGraph', () => {
  it('should return true for valid graph data', () => { /* ... */ });
  it('should return false for invalid data', () => { /* ... */ });
  it('should return false for null', () => { /* ... */ });
});
```

**Minimum:** 15 tests covering all core types. All must pass.

---

### Task 2.8: Write Test Factories

**File:** `packages/types/src/test-utils/factories.ts`

```typescript
import { nanoid } from 'nanoid';

import type {
  FlowGraph, FlowNode, FlowEdge, Port, Parameter,
  PlanArtifact, ConfidenceScoreArtifact,
} from '../index';

export function createTestNode(overrides?: Partial<FlowNode>): FlowNode {
  const id = `node_${nanoid(10)}`;
  return {
    id,
    type: 'block',
    position: { x: 0, y: 0 },
    data: {
      moduleName: 'pandas.read_csv',
      label: 'Read CSV',
      description: 'Load a CSV file into a DataFrame',
      category: 'data-io',
      ports: [
        createTestPort({ direction: 'input', dataType: 'file', label: 'file_path' }),
        createTestPort({ direction: 'output', dataType: 'dataframe', label: 'dataframe' }),
      ],
      parameters: [],
      aiGenerated: false,
      cached: false,
    },
    ...overrides,
  };
}

export function createTestPort(overrides?: Partial<Port>): Port {
  return {
    id: nanoid(10),
    label: 'test_port',
    direction: 'input',
    dataType: 'any',
    required: false,
    description: 'A test port',
    ...overrides,
  };
}

export function createTestEdge(overrides?: Partial<FlowEdge>): FlowEdge {
  return {
    id: 'node_a:port_out->node_b:port_in',
    source: 'node_a',
    sourceHandle: 'port_out',
    target: 'node_b',
    targetHandle: 'port_in',
    validated: false,
    validationLevel: 'ok',
    ...overrides,
  };
}

export function createTestGraph(overrides?: Partial<FlowGraph>): FlowGraph {
  return {
    id: nanoid(10),
    version: '1.0',
    name: 'Test Pipeline',
    language: 'python',
    nodes: [],
    edges: [],
    metadata: {
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      description: '',
      tags: [],
    },
    ...overrides,
  };
}

export function createTestArtifact(
  overrides?: Partial<ConfidenceScoreArtifact>,
): ConfidenceScoreArtifact {
  return {
    id: `art_${nanoid(10)}`,
    type: 'confidence-score',
    createdAt: new Date().toISOString(),
    relatedNodeIds: [],
    relatedEdgeIds: [],
    status: 'completed',
    data: {
      nodeId: `node_${nanoid(10)}`,
      score: 85,
      factors: [],
    },
    ...overrides,
  };
}
```

Export from barrel: `packages/types/src/index.ts` should include `export * from './test-utils/factories';`

---

### Task 2.9: Build the Design System

**Location:** `packages/ui/`

#### 2.9.1: Tailwind Configuration

Create `packages/ui/tailwind.config.ts` with the semantic design tokens:

```typescript
import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Semantic surface colors
        primary: 'var(--color-bg-primary)',
        surface: 'var(--color-bg-surface)',
        elevated: 'var(--color-bg-elevated)',

        // Text colors
        'text-primary': 'var(--color-text-primary)',
        'text-secondary': 'var(--color-text-secondary)',
        'text-muted': 'var(--color-text-muted)',

        // Borders
        'border-default': 'var(--color-border-default)',
        'border-focus': 'var(--color-border-focus)',

        // Accents
        'accent-blue': 'var(--color-accent-blue)',
        'accent-green': 'var(--color-accent-green)',
        'accent-orange': 'var(--color-accent-orange)',
        'accent-red': 'var(--color-accent-red)',

        // Port data type colors
        'port-dataframe': '#3182CE',
        'port-string': '#38A169',
        'port-number': '#DD6B20',
        'port-boolean': '#805AD5',
        'port-image': '#D53F8C',
        'port-model': '#E53E3E',
        'port-array': '#319795',
        'port-file': '#718096',
        'port-any': '#A0AEC0',
      },
      transitionDuration: {
        fast: '100ms',
        normal: '200ms',
        slow: '300ms',
      },
    },
  },
  plugins: [],
};

export { config };
```

#### 2.9.2: CSS Variables

Create `packages/ui/src/tokens/theme.css`:
```css
:root {
  /* Surface */
  --color-bg-primary: #FAFBFC;
  --color-bg-surface: #FFFFFF;
  --color-bg-elevated: #FFFFFF;

  /* Text */
  --color-text-primary: #1A202C;
  --color-text-secondary: #718096;
  --color-text-muted: #A0AEC0;

  /* Borders */
  --color-border-default: #E2E8F0;
  --color-border-focus: #3182CE;

  /* Accents */
  --color-accent-blue: #3182CE;
  --color-accent-green: #38A169;
  --color-accent-orange: #DD6B20;
  --color-accent-red: #E53E3E;
}

[data-theme='dark'] {
  --color-bg-primary: #1A202C;
  --color-bg-surface: #2D3748;
  --color-bg-elevated: #4A5568;

  --color-text-primary: #F7FAFC;
  --color-text-secondary: #A0AEC0;
  --color-text-muted: #718096;

  --color-border-default: #4A5568;
  --color-border-focus: #63B3ED;

  --color-accent-blue: #63B3ED;
  --color-accent-green: #68D391;
  --color-accent-orange: #F6AD55;
  --color-accent-red: #FC8181;
}
```

#### 2.9.3: Base UI Components

Build these in `packages/ui/src/components/`:

| Component | File | Description |
|-----------|------|-------------|
| `Button` | `Button.tsx` | Primary, secondary, ghost, danger variants |
| `Input` | `Input.tsx` | Text input with label and error states |
| `Badge` | `Badge.tsx` | Small colored badge (used for confidence scores) |
| `Tooltip` | `Tooltip.tsx` | Hover tooltip (used for data shapes on edges) |
| `Card` | `Card.tsx` | Surface card with header and content slots |
| `IconButton` | `IconButton.tsx` | Round icon button (toolbar actions) |

#### 2.9.4: Artifact Display Components

Build these in `packages/ui/src/artifacts/`:

| Component | File | Description |
|-----------|------|-------------|
| `ArtifactCard` | `ArtifactCard.tsx` | Generic wrapper for any artifact. Shows type icon, timestamp, collapse/expand. |
| `ConfidenceBadge` | `ConfidenceBadge.tsx` | Green (≥80), Yellow (50-79), Red (<50). Small inline badge. |
| `PlanViewer` | `PlanViewer.tsx` | Step list with checkmarks, progress indicator. |
| `DataShapeTooltip` | `DataShapeTooltip.tsx` | Shows predicted type, columns, row count on edge hover. |
| `ValidationReport` | `ValidationReport.tsx` | OK/warning/error with message and "Fix it" button. |
| `ExecutionSummary` | `ExecutionSummary.tsx` | Per-block timing, memory, comparison table. |

**Each component follows the rules:**
- Named export, arrow function
- Props interface named `[Component]Props`
- Semantic Tailwind tokens only
- Data comes from `@flowcode/types` artifact interfaces

#### 2.9.5: Set Up Storybook

```bash
cd packages/ui
pnpm add -D @storybook/react-vite storybook
pnpm exec storybook init
```

Write a story for each component. At minimum:
- `Button.stories.tsx` with all variants
- `ConfidenceBadge.stories.tsx` with green/yellow/red states
- `ArtifactCard.stories.tsx` with collapsed and expanded states

**Acceptance:** `pnpm storybook` in `packages/ui` opens Storybook with all components visible and interactive.

---

### Task 2.10: Implement Agentic Tool Interface

**File:** `packages/types/src/tools.ts`

```typescript
import type { z } from 'zod';

export interface AgentContext {
  graph: import('./graph').FlowGraph;
  artifacts: import('./artifacts').AnyArtifact[];
  userId: string;
  sessionId: string;
}

export interface Tool {
  name: string;
  description: string;
  inputSchema: z.ZodSchema;
  outputSchema: z.ZodSchema;
  execute(input: unknown, context: AgentContext): Promise<unknown>;
}

export interface ToolResult {
  toolName: string;
  success: boolean;
  output: unknown;
  error?: string;
  durationMs: number;
}
```

---

### Week 2 Commit Sequence

```
feat(graph): implement core graph schema with Zod schemas
feat(graph): implement artifact types with Zod schemas
feat(ai): implement AIProvider interface and AI request/response types
feat(graph): implement error classes and quota types
feat(graph): implement API contract types and WebSocket message types
feat(agentic): implement Tool interface and AgentContext types
test(graph): add graph schema unit tests (15+ tests)
test(graph): add test factories for all core types
feat(ui): implement semantic design tokens and Tailwind config
feat(ui): implement base UI components (Button, Input, Badge, Tooltip, Card)
feat(ui): implement artifact display components (ConfidenceBadge, PlanViewer, etc.)
feat(ui): set up Storybook with stories for all components
```

---

## 4. Week 3: Module Library, Search Index, Knowledge Base Schema & Canvas Bootstrap

**Goal:** The user can search for Python modules, drag them to the canvas as placeholder blocks, and see them in a cache tray. The knowledge base tables exist in the database. The `@flowcode/agentic` package is importable.

---

### Task 3.1: Build the Module Library Index

**File:** `packages/types/src/modules.ts`

Define the module metadata type:
```typescript
export interface ModuleDefinition {
  id: string;
  name: string;              // e.g. 'pandas.read_csv'
  displayName: string;       // e.g. 'Read CSV'
  packageName: string;       // e.g. 'pandas'
  category: import('./graph').NodeCategory;
  description: string;
  defaultPorts: import('./graph').Port[];  // Hardcoded for top 50
  tags: string[];
  popularity: number;        // 1-100 ranking
}
```

**File:** `apps/web/src/data/module-index.ts`

Populate with the **top 50 data science modules**. These are the placeholder definitions that Phase 1B's AI will eventually replace.

Organize into categories:
- **Data I/O** (10): `pandas.read_csv`, `pandas.read_excel`, `pandas.read_json`, `pandas.read_sql`, `pandas.to_csv`, `numpy.load`, `numpy.save`, `open` (file), `json.load`, `pickle.load`
- **Data Transform** (10): `pandas.DataFrame.merge`, `pandas.DataFrame.groupby`, `pandas.DataFrame.pivot_table`, `pandas.DataFrame.apply`, `pandas.DataFrame.sort_values`, `numpy.reshape`, `pandas.DataFrame.rename`, `pandas.concat`, `pandas.DataFrame.filter`, `pandas.DataFrame.assign`
- **Data Clean** (8): `pandas.DataFrame.dropna`, `pandas.DataFrame.fillna`, `pandas.DataFrame.drop_duplicates`, `pandas.DataFrame.astype`, `sklearn.preprocessing.StandardScaler`, `sklearn.preprocessing.LabelEncoder`, `sklearn.preprocessing.MinMaxScaler`, `sklearn.preprocessing.OneHotEncoder`
- **ML Models** (10): `sklearn.linear_model.LinearRegression`, `sklearn.linear_model.LogisticRegression`, `sklearn.ensemble.RandomForestClassifier`, `sklearn.ensemble.RandomForestRegressor`, `sklearn.ensemble.GradientBoostingClassifier`, `sklearn.svm.SVC`, `sklearn.neighbors.KNeighborsClassifier`, `sklearn.tree.DecisionTreeClassifier`, `sklearn.cluster.KMeans`, `xgboost.XGBClassifier`
- **ML Evaluate** (6): `sklearn.model_selection.train_test_split`, `sklearn.metrics.accuracy_score`, `sklearn.metrics.f1_score`, `sklearn.metrics.confusion_matrix`, `sklearn.metrics.classification_report`, `sklearn.model_selection.cross_val_score`
- **Visualization** (6): `matplotlib.pyplot.plot`, `matplotlib.pyplot.scatter`, `matplotlib.pyplot.bar`, `matplotlib.pyplot.hist`, `seaborn.heatmap`, `matplotlib.pyplot.show`

Each module entry includes hardcoded ports that match the actual Python function signatures. This is the source of truth until AI replaces them in Phase 1B.

---

### Task 3.2: Build the Search UI Sidebar

**Files:**
- `apps/web/src/components/panels/ModuleSearch.tsx`
- `apps/web/src/hooks/use-module-search.ts`

**ModuleSearch component:**
- Text input with search icon
- Category filter buttons (data-io, data-transform, etc.)
- Results list showing module name, category badge, description
- Each result is draggable (React DnD or native HTML drag)
- Highlights matching text in search results
- Shows "X modules found" count

**Search hook:**
- Filters the module index by name, tags, and category
- Debounced input (300ms)
- Returns sorted results (by popularity, then alphabetical)

**Acceptance:** Type "read" — see `pandas.read_csv`, `pandas.read_excel`, etc. Click "ML Models" category — see only model modules.

---

### Task 3.3: Implement Drag-to-Canvas with Placeholder Blocks

**Files:**
- `apps/web/src/components/canvas/BlockNode.tsx` — Custom React Flow node component
- `apps/web/src/components/canvas/node-types.ts` — Node type registry
- `apps/web/src/stores/canvas-store.ts` — Canvas state management

**BlockNode component:**
- Header bar with module name, category color, and collapse/expand button
- Port handles: inputs on LEFT, outputs on RIGHT
- Color-coded port dots based on `PortDataType`
- Tooltip on port hover showing: name, type, required/optional
- Selected state with blue border highlight
- **Empty confidence badge slot** (invisible until Phase 1B populates it)

**Canvas store** (following Zustand conventions):
```typescript
// stores/canvas-store.ts
interface CanvasState {
  nodes: FlowNode[];
  edges: FlowEdge[];
  selectedNodeIds: Set<string>;
  cachedNodes: FlowNode[];   // Block cache tray

  // Actions
  addNode: (node: FlowNode) => void;
  removeNode: (nodeId: string) => void;
  updateNode: (nodeId: string, patch: Partial<FlowNode>) => void;
  addEdge: (edge: FlowEdge) => void;
  removeEdge: (edgeId: string) => void;
  selectNodes: (nodeIds: string[]) => void;
  clearSelection: () => void;
  cacheNode: (nodeId: string) => void;
  restoreNode: (nodeId: string) => void;
  resetGraph: () => void;
}
```

**Drag-to-canvas flow:**
1. User drags a module from the sidebar
2. On drop, create a `FlowNode` with the module's hardcoded port definitions
3. Position the node at the drop point
4. Node appears on canvas with ports, ready for connections

---

### Task 3.4: Implement the Block Cache Tray

**File:** `apps/web/src/components/panels/CacheTray.tsx`

- Horizontal tray at the bottom of the canvas (or collapsible sidebar section)
- Shows thumbnail cards of cached (removed) blocks
- Drag from tray to canvas to restore a block
- Shows module name and port count on each cached block
- "Clear All" button to empty the cache

**Flow:** Delete a block → it moves to cache tray → drag it back to restore.

---

### Task 3.5: Set Up Database and Knowledge Base Schema

**Using Prisma + PostgreSQL:**

```bash
cd apps/api
pnpm add prisma @prisma/client
pnpm exec prisma init
```

**`apps/api/prisma/schema.prisma`:**
```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("FLOWCODE_DATABASE_URL")
}

model Project {
  id          String   @id @default(cuid())
  name        String
  description String   @default("")
  language    String   @default("python")
  graphJson   Json?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  userId      String
}

// === QUOTA (Phase 1B, schema ready now) ===
model UserQuota {
  id          String   @id @default(cuid())
  userId      String   @unique
  tokensUsed  Int      @default(0)
  tokensLimit Int      @default(5000)
  periodStart DateTime @default(now())
  periodEnd   DateTime
  tier        String   @default("free")
}

// === KNOWLEDGE BASE (Phase 2A, schema ready now) ===
model KnowledgePattern {
  id          String   @id @default(cuid())
  userId      String
  patternType String   // 'block-cooccurrence', 'parameter-preference', 'connection-pattern', 'error-resolution'
  patternData Json
  frequency   Int      @default(1)
  lastUsedAt  DateTime @default(now())
  createdAt   DateTime @default(now())

  @@index([userId, patternType])
  @@index([userId, lastUsedAt])
}
```

Run migration:
```bash
pnpm exec prisma migrate dev --name init
```

**Acceptance:** Database has all 3 tables. `pnpm exec prisma studio` shows empty tables. Knowledge base tables are ready for Phase 2 — no data goes in during Phase 0.

---

### Task 3.6: Wire Up the App Shell Layout

**File:** `apps/web/src/components/layout/AppShell.tsx`

Layout structure:
```
┌──────────────────────────────────────────────────┐
│  Toolbar (top bar)                                │
├────────┬─────────────────────────────┬───────────┤
│        │                             │           │
│ Search │       Canvas (React Flow)   │ Property  │
│ Sidebar│                             │  Editor   │
│ (left) │                             │  (right)  │
│        │                             │           │
├────────┴─────────────────────────────┴───────────┤
│  Cache Tray / Artifact Panel (bottom)             │
└──────────────────────────────────────────────────┘
```

- Left sidebar: `ModuleSearch` panel (collapsible)
- Center: React Flow canvas
- Right sidebar: `PropertyEditor` panel (collapsible, empty in Phase 0)
- Bottom: `CacheTray` (collapsible)
- Top: `CanvasToolbar` with zoom controls, undo/redo buttons (wired to canvas store)

---

### Task 3.7: Create Architecture Decision Records (ADRs)

**Directory:** `docs/adr/`

Create the following ADRs during Phase 0:

| # | Decision | Key Reasoning |
|---|----------|---------------|
| 001 | `001-choose-react-flow.md` | Best node-based editor for React. MIT license. Active maintenance. Handles 1000+ nodes. |
| 002 | `002-graph-schema-design.md` | JSON-serializable DAG. nanoid for IDs. Version field for migrations. Zod + TS dual validation. |
| 003 | `003-choose-zustand-over-redux.md` | Less boilerplate. Native immer support. Better React Flow integration. Selector-based re-renders. |
| 004 | `004-choose-fastify-over-express.md` | Native TypeScript. Built-in schema validation. 2x faster. WebSocket plugin. |
| 005 | `005-ai-provider-abstraction.md` | Multi-LLM support from Day 1. Swap models without service rewrites. BYOK support. |
| 006 | `006-agentic-react-loop.md` | ReAct pattern for iterative AI operations. Max 10 iterations. 5s timeout/step. Graceful degradation. |
| 007 | `007-artifact-verification-system.md` | User trust through visible AI reasoning. Canvas-inline display. Immutable after creation. |
| 008 | `008-nanoid-over-uuid.md` | Shorter (10 chars vs 36). URL-safe. Same collision resistance for our scale. Better for display. |
| 009 | `009-turborepo-monorepo.md` | Shared packages between web, API, desktop. Parallel builds. Consistent configs. |
| 010 | `010-quota-management-system.md` | 4-tier system. Rate limiter middleware. Redis cache. BYOK for enterprise. Prevents budget drain. |

Each ADR follows the format:
```markdown
# ADR-XXX: [Title]

## Status
Accepted

## Context
[What problem we faced]

## Decision
[What we chose]

## Alternatives Considered
[What else we looked at and why we rejected it]

## Consequences
[What this means going forward]
```

---

### Task 3.8: Finalize the `@flowcode/agentic` Package Skeleton

Ensure every file in `packages/agentic/src/` has:
1. The correct named exports
2. Type-safe function signatures matching the `Tool` interface
3. A stub implementation that throws `AIServiceError('Not implemented — Phase 1B')`
4. Proper imports from `@flowcode/types`

The `tool-registry.ts` should have a working registration system:
```typescript
import type { Tool } from '@flowcode/types';

const registry = new Map<string, Tool>();

export function registerTool(tool: Tool): void {
  if (registry.has(tool.name)) {
    throw new Error(`Tool "${tool.name}" is already registered`);
  }
  registry.set(tool.name, tool);
}

export function getTool(name: string): Tool | undefined {
  return registry.get(name);
}

export function getAllTools(): Tool[] {
  return Array.from(registry.values());
}
```

**Acceptance:** `import { registerTool, getTool } from '@flowcode/agentic'` works from any other package. The package builds without errors.

---

### Week 3 Commit Sequence

```
feat(graph): add module definition types
feat(canvas): build module library index (top 50 modules)
feat(canvas): build ModuleSearch sidebar with category filters
feat(canvas): implement BlockNode custom React Flow component
feat(canvas): implement canvas-store with Zustand + immer
feat(canvas): implement drag-from-sidebar-to-canvas
feat(canvas): implement block cache tray
feat(api): set up Prisma schema with project, quota, and knowledge tables
feat(canvas): build AppShell layout with sidebar, canvas, and tray
feat(agentic): finalize agentic package skeleton with tool registry
docs: create ADRs 001-010
chore(ci): tag v0.1.0 — Phase 0 complete
```

---

## 5. Phase 0 Deliverables Checklist

Every item must be complete before moving to Phase 1.

### Repository & Infrastructure
- [ ] Git repository initialized with `.gitignore`
- [ ] Turborepo monorepo with `pnpm-workspace.yaml`
- [ ] Base `tsconfig.base.json` with `strict: true`
- [ ] Prettier configuration (`.prettierrc`)
- [ ] Shared ESLint configuration (`@flowcode/eslint-config`)
- [ ] Husky pre-commit hooks (lint-staged + commitlint)
- [ ] GitHub Actions CI pipeline (lint → type-check → test → build)
- [ ] Frontend deployed to Vercel
- [ ] Backend deployed to Railway
- [ ] `.env.example` with all environment variables documented
- [ ] Environment validation with Zod (`packages/types/src/config.ts`)

### Packages (All Buildable & Importable)
- [ ] `@flowcode/types` — Graph schema, artifact types, AIProvider, errors, quota, API contracts
- [ ] `@flowcode/ui` — Design system components + artifact components + Storybook
- [ ] `@flowcode/graph-engine` — Skeleton with exports
- [ ] `@flowcode/code-gen` — Skeleton with exports
- [ ] `@flowcode/ai-client` — Skeleton with provider stubs + prompt directory
- [ ] `@flowcode/agentic` — Skeleton with tool registry + all tool/artifact/knowledge stubs
- [ ] `@flowcode/eslint-config` — Base + React configs

### Graph Schema (LOCKED After This)
- [ ] `FlowGraph` interface + Zod schema
- [ ] `FlowNode` interface + Zod schema
- [ ] `Port` interface + Zod schema
- [ ] `FlowEdge` interface + Zod schema
- [ ] `Parameter` interface + Zod schema
- [ ] All `const` objects: `PORT_DATA_TYPE`, `NODE_CATEGORY`, `NODE_TYPE`, `VALIDATION_LEVEL`, `GRAPH_LANGUAGE`
- [ ] ID generators: `createNodeId()`, `createEdgeId()`, `createArtifactId()`
- [ ] Type guards: `isFlowGraph()`, `isFlowNode()`

### Artifact Types (LOCKED After This)
- [ ] `Artifact` base interface + Zod schema
- [ ] `PlanArtifact` interface + schema
- [ ] `ValidationReportArtifact` interface + schema
- [ ] `DataShapeArtifact` interface + schema
- [ ] `CodePreviewArtifact` interface + schema
- [ ] `ExecutionSummaryArtifact` interface + schema
- [ ] `ConfidenceScoreArtifact` interface + schema
- [ ] `AnyArtifact` union type

### AIProvider Interface
- [ ] `AIProvider` interface defined in `@flowcode/types`
- [ ] `AIBlockGenRequest/Response` types + Zod schemas
- [ ] `AIValidationRequest/Response` types + Zod schemas
- [ ] `AINLRequest`, `AIAnalysisRequest/Response`, `AICodeGenRequest` types
- [ ] Claude provider stub in `@flowcode/ai-client` (throws "not implemented")

### Error & Quota Types
- [ ] `FlowCodeError` base class
- [ ] `GraphValidationError`, `AIServiceError`, `ExecutionError`, `ConnectionError`, `QuotaExceededError`
- [ ] `QuotaUsage` interface + Zod schema
- [ ] `QUOTA_TIER` const object

### API
- [ ] Fastify server with health endpoint
- [ ] Error handler middleware
- [ ] API response types (`ApiSuccessResponse`, `ApiErrorResponse`)
- [ ] WebSocket message types
- [ ] Project CRUD schemas
- [ ] Prisma schema with `Project`, `UserQuota`, `KnowledgePattern` tables

### Design System
- [ ] Semantic color tokens (CSS variables + Tailwind config)
- [ ] Dark mode support (CSS variable swap)
- [ ] Port data type color mapping
- [ ] Base components: Button, Input, Badge, Tooltip, Card, IconButton
- [ ] Artifact components: ArtifactCard, ConfidenceBadge, PlanViewer, DataShapeTooltip, ValidationReport, ExecutionSummary
- [ ] Storybook running with stories for all components

### Frontend Canvas
- [ ] React Flow canvas with background, controls, minimap
- [ ] `BlockNode` custom node with port handles (inputs left, outputs right)
- [ ] Node type registry (`node-types.ts`)
- [ ] `canvas-store` (Zustand + immer): nodes, edges, selection, cache
- [ ] Module search sidebar with category filters
- [ ] Drag-from-sidebar-to-canvas creates placeholder blocks
- [ ] Block cache tray (delete → cache → restore)
- [ ] `AppShell` layout: left sidebar, center canvas, right panel slot, bottom tray

### Tests
- [ ] Graph schema: 15+ unit tests covering all types and validation
- [ ] Test factories: `createTestNode`, `createTestEdge`, `createTestGraph`, `createTestArtifact`
- [ ] All tests pass in CI

### Documentation
- [ ] ADRs 001-010 in `docs/adr/`
- [ ] Each package has a `README.md`
- [ ] Root `README.md` with setup instructions
- [ ] Coding standards document committed

---

## 6. Phase 0 Success Metrics

These are binary pass/fail criteria. **All must pass.**

| # | Metric | How to Verify |
|---|--------|---------------|
| 1 | New developer can clone and run in one command | `git clone ... && pnpm install && pnpm dev` → app in browser |
| 2 | Empty canvas renders with controls | Open browser → see React Flow canvas with grid, minimap, controls |
| 3 | Module search works | Type "pandas" → see pandas modules listed |
| 4 | Drag-to-canvas works | Drag `pandas.read_csv` → placeholder block appears on canvas |
| 5 | Cache tray works | Delete block → appears in cache tray → drag back to restore |
| 6 | Graph schema has Zod validation | `FlowGraphSchema.parse(validGraph)` succeeds, `.parse(invalidGraph)` throws |
| 7 | Artifact types have Zod validation | `PlanArtifactSchema.parse(validPlan)` succeeds |
| 8 | `AIProvider` interface is defined | `import type { AIProvider } from '@flowcode/types'` compiles |
| 9 | All packages build | `pnpm build` succeeds with zero errors |
| 10 | All packages import cross-package | `import { FlowNode } from '@flowcode/types'` works from any package |
| 11 | CI passes | GitHub Actions: lint ✓ type-check ✓ test ✓ build ✓ |
| 12 | At least 15 graph schema tests pass | `pnpm test --filter=@flowcode/types` → 15+ passing tests |
| 13 | Storybook shows all components | `pnpm storybook` → all base + artifact components visible |
| 14 | Conventional commits enforced | Bad commit message → Husky blocks it |
| 15 | Database tables exist | `pnpm exec prisma studio` → Project, UserQuota, KnowledgePattern tables visible |
| 16 | Frontend deployed | Vercel URL → blank canvas loads |
| 17 | Backend deployed | Railway URL → `/api/v1/health` returns 200 |

---

## 7. What Happens After Phase 0

### Tag and Lock
```bash
git checkout main
git merge develop
git tag -a v0.1.0 -m "Phase 0: Foundation complete"
git push origin main --tags
```

### Schema Freeze
From this point forward:
- **Graph schema** (`graph.ts`) changes require: migration script + version bump if breaking + team review
- **Artifact types** (`artifacts.ts`) are additive only — new types don't break old ones, but removing/renaming is a breaking change
- **AIProvider interface** is stable — new methods can be added as optional, removing methods is breaking

### Branch Strategy Activates
```
main          ← production-ready
develop       ← integration branch
  ├── feature/1a-canvas-blocks     ← Phase 1A (canvas, connections, UX)
  ├── feature/1b-ai-service        ← Phase 1B (Claude, ReAct, validation)
  └── feature/1c-execution         ← Phase 1C (code gen, Docker, run)
```

- All feature branches start from `develop` (which now equals `main` at v0.1.0)
- Weekly rebase on `develop` is mandatory
- Merge via Pull Request only, CI must pass
- Shared packages merge first → backend second → frontend last

### Phase 1 Parallel Streams

| Stream | Developer(s) | Branch | Depends On |
|--------|-------------|--------|------------|
| 1A: Core Canvas | Frontend dev | `feature/1a-canvas-blocks` | `@flowcode/types`, `@flowcode/ui` |
| 1B: AI Integration | AI/Backend dev | `feature/1b-ai-service` | `@flowcode/types`, `@flowcode/ai-client`, `@flowcode/agentic` |
| 1C: Execution | Runtime dev | `feature/1c-execution` | `@flowcode/types`, `@flowcode/code-gen`, `@flowcode/graph-engine` |

All streams import from the **same** `@flowcode/types` that was locked in Phase 0. This is why Phase 0 matters.

---

**Phase 0 is the investment. Phases 1-3 are the return.**

Do not rush through Phase 0. Do not skip items. Do not "come back to it later." Every shortcut here becomes a 10x cost in Phase 1.

When this checklist is 100% complete, tag `v0.1.0` and begin parallel development with confidence.
