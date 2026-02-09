# FlowCode — Project Instructions for AI Assistants (V2.1)

## Project Overview

FlowCode is an AI-powered visual pipeline builder — a hybrid web + desktop app where developers build working code pipelines by dragging, connecting, and configuring module blocks on a canvas. The AI backbone is **agentic**: it uses a ReAct (Reason + Act) loop, plans multi-step operations, executes them via a typed tool system, and produces verification artifacts for user trust.

## Architecture (5 Layers)

```
Frontend (Canvas)       React + React Flow (xyflow)
Agentic Layer           ReAct loop + Tool System        ← @flowcode/agentic
AI Service              AIProvider abstraction           ← @flowcode/ai-client
Code Engine             Graph-to-Python transpiler       ← @flowcode/code-gen
Runtime                 Docker sandbox / local Python
```

## Monorepo Structure (Turborepo)

```
flowcode/
├── apps/
│   ├── web/              # React + Vite frontend
│   ├── api/              # Fastify backend
│   ├── desktop/          # Tauri desktop app (Phase 3)
│   └── vscode-ext/       # VS Code extension (Phase 3)
├── packages/
│   ├── types/            # Shared TS types: graph schema, artifacts, API contracts, AIProvider
│   ├── ui/               # Design system component library
│   ├── graph-engine/     # Graph validation, traversal, compilation
│   ├── code-gen/         # Graph-to-Python transpiler
│   ├── ai-client/        # AIProvider implementations + model router
│   ├── agentic/          # ReAct loop, tool system, artifacts, knowledge base
│   └── eslint-config/    # Shared ESLint configuration
```

## Two Sources of Truth

1. **FlowGraph** (DAG): the pipeline — nodes, edges, ports, parameters.
2. **ArtifactStore**: verification artifacts produced by AI — plans, validations, data shapes, confidence scores.

Both are JSON. Both have TypeScript types + Zod schemas in `@flowcode/types`. Both are versioned. **Never modify either without updating `@flowcode/types` first.**

## Critical Coding Rules

### TypeScript
- **Strict mode always.** Never use `any`. Use `unknown` and type-narrow.
- **Named exports only.** No `export default`. Exception: React pages if framework requires.
- **Interfaces for object shapes, types for unions and computed types.**
- **No TypeScript enums.** Use `as const` objects with derived types.
- **All entity IDs use `nanoid(10)`** — not UUIDs.

### React
- **Functional arrow components only** with named exports.
- **One component per file.** Filename matches: `BlockNode.tsx` → `export const BlockNode`.
- **Props interface named `[Component]Props`**, directly above the component.
- **Hooks first**, then derived state, then callbacks, then render.
- **`useCallback` for all functions passed as props.**
- **Event handlers named `handle[Event]`**: `handleClick`, `handleExpand`.
- **Never define components inside other components.**

### State Management (Zustand)
- **One store per domain**: `canvas-store`, `project-store`, `ui-store`, `artifact-store`.
- **Actions are verb + noun**: `addNode`, `removeEdge`, `createArtifact`.
- **Use `immer` middleware.** Select only needed state with selectors.

### Styling (Tailwind CSS)
- **Semantic design tokens only.** `bg-surface`, `text-primary` — not raw colors.
- **Never inline `style={{}}`.** Exception: React Flow dynamic positioning.
- **Never arbitrary values** like `w-[347px]`.

### AI Service — The AIProvider Abstraction
- **Never call Claude/OpenAI/Gemini APIs directly.** Always through the `AIProvider` interface defined in `@flowcode/types`.
- Implementations in `@flowcode/ai-client/src/providers/`: `claude-provider.ts`, `local-provider.ts`, more added post-launch.
- The **router** selects the provider per task: rules engine (instant) → local model (<200ms) → cloud API (<3s).
- All prompts as **versioned template files** in `packages/ai-client/src/prompts/`. Never inline.
- AI responses **validated against Zod schemas** before returning.

### Agentic Layer
- Complex AI operations use the **ReAct loop**: reason → plan → act → observe → iterate.
- Agent calls **typed tools** (create_block, validate_connection, etc.) in a ToolRegistry.
- Every significant operation produces a **verification artifact**.
- **Knowledge base** stores user patterns. Cloud: PostgreSQL. Desktop: SQLite.

### Quota Management
- Every AI API call passes through **rate-limiter middleware** before the AI service.
- Per-user token tracking in PostgreSQL (cached in Redis).
- Tiers: Free / Pro / Team / Self-Hosted (BYOK).
- Frontend shows quota indicator. `QuotaExceededError` on limit.

### Backend
- **Routes are thin**: validate → service → respond. No business logic in handlers.
- **Services are framework-agnostic.** No Fastify objects.
- **Zod validation** on all inputs. Schemas in `@flowcode/types`.
- **Response format**: `{ success: true, data }` or `{ success: false, error: { code, message } }`.

### Error Handling
- **Never catch silently.** Rethrow, log, or display.
- Custom errors: `FlowCodeError`, `GraphValidationError`, `AIServiceError`, `ExecutionError`, `QuotaExceededError`.
- AI failures graceful: fallback to manual editor. ReAct loop: max 10 iterations, 5s timeout/step.

### Imports (Strict Order)
1. External libraries (`react`, `@xyflow/react`, `zustand`)
2. Internal packages (`@flowcode/types`, `@flowcode/ui`, `@flowcode/agentic`)
3. Relative imports (`../stores/canvas-store`)

Cross-package: always `import { X } from '@flowcode/types'` — never relative paths.

### Naming
- Components: `PascalCase.tsx` — Hooks: `use-kebab.ts` — Stores: `kebab-store.ts`
- Tools: `kebab-case.ts` — Artifacts: `kebab-case.ts` — Utils: `kebab-case.ts`
- Constants: `SCREAMING_SNAKE` — Env vars: `FLOWCODE_*` — Branches: `type/description`

### Git (Conventional Commits)
`type(scope): description` — types: feat, fix, refactor, docs, test, chore, style, perf
Scopes: canvas, ai, agentic, graph, code-gen, execution, ui, api, quota

## Do NOT
- Use `any`, `enum`, `export default`, `var`, Redux, Context for state, inline styles, UUIDs
- Call AI APIs directly (use AIProvider), put logic in route handlers, hardcode values
- Skip quota checks, inline prompts, write bare TODOs, leave `console.log` in production
