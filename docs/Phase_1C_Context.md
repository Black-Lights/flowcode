# FlowCode — Phase 1C: Code Generation & Execution

## Implementation Guide & Context for New Branch

**Version:** 2.1
**Phase:** 1C — Code Generation & Execution (Weeks 12–15)
**Branch:** `feat/phase-1c-code-gen-execution` (create from latest `main` after Phase 1B merge)
**Predecessor:** Phase 1B — AI Integration with Agentic Loop (✅ COMPLETE, ready for merge to `main`)
**Last Updated:** 2026-02-11

---

## 1. What Phase 1B Delivered (Your Starting Point)

Phase 1B delivered the full AI backbone — agentic ReAct loop, block generation, connection validation, artifact system, PyPI discovery, and quota management. Everything below is working and tested.

### Codebase Stats

| Metric                      | Value                                                |
| --------------------------- | ---------------------------------------------------- |
| React Components (.tsx)     | 20 components across 4 directories                   |
| Custom Hooks                | 5 (useAutoSave, useEdgeValidation, useKeyboardShortcuts, useModuleSearch, useUndoRedo) |
| Zustand Stores              | 6 (canvas, history, project, ui, artifact, quota)    |
| Graph Engine Functions      | 11 exported (validate, traverse, compile)            |
| AI Client (providers)       | Claude provider, model router, response cache        |
| Agentic Layer (tools)       | 4 real tools + tool registry (+ 12 placeholder tools) |
| Agentic Layer (artifacts)   | 6 artifact factories (3 tested, 3 factories only)    |
| API Routes                  | 5 real routes (health, AI generate, AI validate, quota, PyPI) |
| Module Index                | 50 curated + dynamic PyPI search                     |
| Test Files                  | 32                                                   |
| Test Cases                  | 382 (all passing)                                    |
| Build Tasks (turbo)         | 13/13 passing                                        |
| Lint Errors                 | 0                                                    |
| Production Bundle           | 474 KB JS (143 KB gzipped), 43 KB CSS                |

### Key Features Working

- **AI Block Generation:** Search any Python module → static index (instant) or PyPI (AI-generated) → block with typed ports
- **ReAct Loop:** Generic agentic loop with planner, executor, observer — max 10 iterations, 5s per step
- **Connection Validation:** 3-tier routing — rules engine (instant) → cloud AI (semantic) → validation report artifact
- **Confidence Badges:** Every AI-generated block shows green/yellow/red confidence score
- **"Dynamic" Badge:** PyPI-generated blocks visually distinguished from curated static modules
- **Artifact System:** Full CRUD artifact store, display panel with validation reports + confidence scores
- **Quota Management:** Per-user token tracking, rate limiter middleware, QuotaBar in toolbar, tier system
- **Tool System:** Typed tool registry with Zod input/output validation, timing, error handling
- **Response Cache:** LRU cache with TTL for AI block generation (eliminates repeat API calls)
- **Prompt Templates:** Versioned `.txt` files with variable interpolation (`block-generation.txt`, `connection-validation.txt`, `suggest-fix.txt`)
- **Canvas (from Phase 1A):** Drag-drop, type-validated connections (11-type compat matrix), undo/redo (50-entry), auto-save, keyboard shortcuts, selection, custom bezier edges
- **Error Boundary:** Wraps app root and bottom panel — catches render crashes gracefully
- **Dark Theme:** Full Tailwind v4 `@theme` design tokens (Catppuccin Mocha inspired)

### What Phase 1B Left as Placeholders for 1C

| Placeholder                          | File                                                       | Purpose                                                     |
| ------------------------------------ | ---------------------------------------------------------- | ----------------------------------------------------------- |
| `@flowcode/code-gen` package         | `packages/code-gen/src/` — all 4 files are stubs           | Phase 1C implements the graph-to-Python transpiler           |
| `generate_code` tool                 | `packages/agentic/src/tools/generate-code.ts`              | Phase 1C implements AI glue-code generation                  |
| `predict_data_shape` tool            | `packages/agentic/src/tools/predict-data-shape.ts`         | Phase 1C implements data shape prediction                    |
| `validate_pipeline` tool             | `packages/agentic/src/tools/validate-pipeline.ts`          | Phase 1C implements full pipeline validation                 |
| `execution-service.ts`               | `apps/api/src/services/execution-service.ts`               | Phase 1C implements Docker sandbox execution                 |
| `execution.ts` routes                | `apps/api/src/routes/execution.ts`                         | Phase 1C implements execution API endpoints                  |
| Code Viewer panel                    | Not yet created                                            | Phase 1C adds Monaco-based code viewer                       |
| Console output panel                 | Bottom panel "Console" tab — empty                         | Phase 1C wires real execution stdout/stderr                  |
| Run button                           | `CanvasToolbar.tsx`                                        | Phase 1C adds Run All / Run Selected / Run From Here         |
| Code preview artifact                | Factory `createCodePreviewArtifact` exists, not used       | Phase 1C produces these before execution                     |
| Execution summary artifact           | Factory `createExecutionSummary` exists, not used          | Phase 1C produces these after execution                      |
| `FLOWCODE_ENABLE_EXECUTION` env flag | `EnvSchema` in `packages/types/src/config.ts`              | Already defined — toggle execution features                  |
| WebSocket message types              | `WS_MESSAGE_TYPE` in `packages/types/src/api/contracts.ts` | Already defined (`execution:start/output/error/complete`)    |
| `@fastify/websocket` dependency      | `apps/api/package.json`                                    | Already installed — ready for streaming execution output     |

---

## 2. Phase 1C Scope — What to Build

**Goal:** Turn FlowCode from a visual AI tool into a **working development environment**. The graph-to-Python transpiler generates executable code, the Docker sandbox runs it, and execution summary artifacts show per-block timing and data shapes.

**Timeline:** 4 weeks (Weeks 12–15)

> **The Golden Rule (from Dev Pipeline):**
> After Phase 1C, you have a **COMPLETE working product**. Everything after that is enhancement. You could launch at Phase 1C. The agentic features make it better, but the core product works without them.

### Week 12–13: Code Generation Engine

| #  | Task                                    | Package            | Files to Create/Modify                             |
| -- | --------------------------------------- | ------------------ | -------------------------------------------------- |
| 53 | **Graph-to-code transpiler**            | `@flowcode/code-gen` | `transpiler.ts` — walks DAG in topological order, generates Python per block |
| 54 | **Smart import resolution**             | `@flowcode/code-gen` | `imports.ts` — collect, deduplicate, place at top |
| 55 | **Readable variable naming**            | `@flowcode/code-gen` | `naming.ts` — `df_read_csv_1`, `model_random_forest_1` |
| 56 | **Code viewer panel (Monaco)**          | `apps/web`         | NEW components in `components/panels/CodeViewer.tsx` |
| 57 | **Canvas-to-code sync (one-way)**       | `apps/web`         | Click block → highlight code, click code → highlight block |
| 58 | **Agentic glue code generation**        | `@flowcode/agentic`  | `tools/generate-code.ts` — when transpiler hits unusual connection, AI writes conversion glue |
| 59 | **Code preview artifact**               | `@flowcode/agentic`  | Wire `createCodePreviewArtifact` — produced before execution, maps block IDs to line ranges |

### Week 14–15: Sandboxed Execution

| #  | Task                                    | Package            | Files to Create/Modify                             |
| -- | --------------------------------------- | ------------------ | -------------------------------------------------- |
| 60 | **Docker sandbox setup**                | `apps/api`         | Docker container config: Python 3.11 + common packages, per-user isolation |
| 61 | **Execution API with WebSocket streaming** | `apps/api`      | `routes/execution.ts`, `services/execution-service.ts` — real-time stdout/stderr |
| 62 | **Output console panel**                | `apps/web`         | Wire Console tab in bottom panel — ANSI color support |
| 63 | **Inline output display**               | `apps/web`         | Blocks that produce visual output show preview thumbnails |
| 64 | **Run button (3 modes)**                | `apps/web`         | `CanvasToolbar.tsx` — Run All, Run Selected, Run From Here |
| 65 | **pip install for missing packages**    | `apps/api`         | Detect missing packages, auto-install in sandbox   |
| 66 | **Export to `.py` + `requirements.txt`** | `apps/web`        | Export dialog → download files                     |
| 67 | **Execution summary artifact**          | `@flowcode/agentic`  | Wire `createExecutionSummary` — per-block timing, memory, data shapes, success/failure |
| 68 | **Feed results to knowledge base**      | `@flowcode/agentic`  | Store execution patterns (actual data shapes) for future predictions |

---

## 3. Architecture Decisions Already Made

These are locked in from Phase 0 ADRs — do NOT change them in Phase 1C:

| ADR                                                    | Decision                       | Implication for 1C                                            |
| ------------------------------------------------------ | ------------------------------ | ------------------------------------------------------------- |
| [001](adr/001-choose-react-flow.md)                    | React Flow (xyflow) for canvas | Block highlighting during code sync uses React Flow selection |
| [003](adr/003-choose-zustand-over-redux.md)            | Zustand for state              | Execution state lives in new store or extends existing stores |
| [005](adr/005-ai-provider-abstraction.md)              | AIProvider abstraction         | Glue code generation goes through `AIProvider` interface      |
| [006](adr/006-agentic-react-loop.md)                   | ReAct loop pattern             | `generate_code` tool integrates with existing agentic loop    |
| [007](adr/007-artifact-verification-system.md)         | Artifact verification          | Code preview + execution summary are artifacts                |
| [008](adr/008-nanoid-over-uuid.md)                     | nanoid(10) for IDs             | All new entity IDs use `nanoid(10)`                           |
| [010](adr/010-quota-management-system.md)              | Quota tiers                    | Execution may have separate quota or share with AI calls      |

---

## 4. Existing Infrastructure to Build On

### 4.1 Graph Engine (Ready)

`@flowcode/graph-engine` already provides everything needed for the transpiler:

| Function                        | What It Does                                          | Used By Code-Gen |
| ------------------------------- | ----------------------------------------------------- | ----------------- |
| `topologicalSort(nodes, edges)` | Returns execution order for DAG                       | **Yes — core**    |
| `findCycles(nodes, edges)`      | Detects cycles (invalid for execution)                | **Yes — pre-check** |
| `resolveNodeDependencies()`     | All upstream nodes for a given node                   | **Yes — partial execution** |
| `resolvePackageDependencies()`  | All Python packages needed by a set of nodes          | **Yes — requirements.txt** |
| `getExecutionOrder()`           | Flat ordered list for sequential execution            | **Yes — core**    |
| `validateGraph(nodes, edges)`   | Full graph validation with edge/port checks           | **Yes — pre-execution** |

### 4.2 Artifact Types (Ready)

Both key artifact types have full TypeScript interfaces, Zod schemas, and factory functions:

**`CodePreviewArtifact`** — `packages/types/src/artifacts.ts`:
```typescript
interface CodePreviewArtifact extends BaseArtifact {
  type: 'code-preview';
  data: {
    code: string;
    language: string;
    blockMappings: Array<{ nodeId: string; startLine: number; endLine: number }>;
  };
}
```

**`ExecutionSummaryArtifact`** — `packages/types/src/artifacts.ts`:
```typescript
interface ExecutionSummaryArtifact extends BaseArtifact {
  type: 'execution-summary';
  data: {
    totalDurationMs: number;
    blocks: Array<{
      nodeId: string;
      durationMs: number;
      memoryMb: number;
      status: 'success' | 'error' | 'skipped';
      error?: string;
    }>;
    actualDataShapes: Array<{
      edgeId: string;
      actualType: string;
      matchesPrediction: boolean;
    }>;
  };
}
```

Factories in `packages/agentic/src/artifacts/`:
- `createCodePreviewArtifact(args)` — exists, untested
- `createExecutionSummary(args)` — exists, untested

### 4.3 WebSocket Message Types (Ready)

`packages/types/src/api/contracts.ts`:
```typescript
export const WS_MESSAGE_TYPE = {
  EXECUTION_START: 'execution:start',
  EXECUTION_OUTPUT: 'execution:output',
  EXECUTION_ERROR: 'execution:error',
  EXECUTION_COMPLETE: 'execution:complete',
  AGENT_STEP: 'agent:step',
  AGENT_ARTIFACT: 'agent:artifact',
  AGENT_COMPLETE: 'agent:complete',
} as const;
```

`@fastify/websocket` (v11.x) is already in `apps/api/package.json`.

### 4.4 Environment Configuration (Ready)

`packages/types/src/config.ts`:
```typescript
export const EnvSchema = z.object({
  FLOWCODE_API_URL: z.string().url().default('http://localhost:3001'),
  FLOWCODE_API_PORT: z.coerce.number().default(3001),
  FLOWCODE_ENABLE_AI_BLOCKS: z.coerce.boolean().default(false),
  FLOWCODE_ENABLE_EXECUTION: z.coerce.boolean().default(false),  // ← Toggle for Phase 1C
  FLOWCODE_ENABLE_LOCAL_AI: z.coerce.boolean().default(false),
});
```

### 4.5 Prisma Schema (Ready — May Need Extension)

Current models: `Project`, `UserQuota`, `KnowledgePattern`. Phase 1C may need:
- **ExecutionRun** model: `id`, `projectId`, `status`, `startedAt`, `completedAt`, `outputLog`, `artifactId`
- Or store execution data as part of Project's `graphJson` — decide based on persistence needs.

---

## 5. Package Inventory — What Exists vs What to Build

### `@flowcode/code-gen` — ENTIRE PACKAGE TO IMPLEMENT

| File          | Current State      | Phase 1C Implementation                                                         |
| ------------- | ------------------ | ------------------------------------------------------------------------------- |
| `transpiler.ts` | Placeholder type  | `transpileGraph(graph)`: Walk DAG in topological order, emit Python per block   |
| `imports.ts`    | Placeholder type  | `resolveImports(graph)`: Collect all imports, deduplicate, sort, format at top  |
| `naming.ts`     | Placeholder type  | `generateVariableName(node)`: `df_read_csv_1`, `sanitizeName()`: clean strings |
| `index.ts`      | Barrel re-exports | Update to export real functions                                                  |
| Tests           | None              | **Target: 25+ tests** for transpiler, imports, naming                            |

Dependencies already declared: `@flowcode/types`, `@flowcode/graph-engine`.

### `@flowcode/agentic` — Tools to Implement

| Tool File              | Current State    | Phase 1C Implementation                              |
| ---------------------- | ---------------- | ----------------------------------------------------- |
| `generate-code.ts`     | Rejects with error | AI-powered glue code for unusual type connections    |
| `predict-data-shape.ts`| Rejects with error | Predict output shape at each edge (for artifacts)    |
| `validate-pipeline.ts` | Rejects with error | Full pipeline validation before execution            |

### `apps/api` — Execution Backend

| File                     | Current State     | Phase 1C Implementation                               |
| ------------------------ | ----------------- | ------------------------------------------------------ |
| `routes/execution.ts`    | Comment only      | `POST /api/v1/execute` — trigger pipeline execution    |
| `services/execution-service.ts` | Comment only | Docker container management, code writing, execution, streaming |

### `apps/web` — Frontend Components

| Component                | Status       | Phase 1C Implementation                               |
| ------------------------ | ------------ | ------------------------------------------------------ |
| `CodeViewer.tsx`         | Does not exist | Monaco Editor panel with syntax highlighting          |
| Console tab content      | Empty        | Wire stdout/stderr from WebSocket                      |
| Run button(s)            | Not present  | Add to `CanvasToolbar.tsx` with 3 modes                |
| Export dialog            | Not present  | `.py` + `requirements.txt` download                    |
| Execution status on blocks | Not present | Visual indicator while pipeline is running             |

---

## 6. Current Stores

All in `apps/web/src/stores/`, all use Zustand + Immer:

| Store            | File                | Key State & Actions                                                   |
| ---------------- | ------------------- | --------------------------------------------------------------------- |
| `useCanvasStore` | `canvas-store.ts`   | `nodes`, `edges`, `selectedNodeIds`, `cachedNodes` — full CRUD        |
| `useHistoryStore`| `history-store.ts`  | `past[]`, `future[]` — `pushSnapshot`, `undo`, `redo` (50 entries)    |
| `useProjectStore`| `project-store.ts`  | `projectId`, `projectName`, `isDirty` — `saveToLocal`, `loadFromLocal` |
| `useUiStore`     | `ui-store.ts`       | `toasts[]`, `canvasLocked` — `addToast`, `toggleCanvasLock`           |
| `useArtifactStore` | `artifact-store.ts` | `artifacts: Map`, `selectedArtifactId` — `createArtifact`, `getArtifactsForNode` |
| `useQuotaStore`  | `quota-store.ts`    | `tokensUsed`, `tokensLimit`, `tier` — `fetchQuota`, `recordUsage`     |

**Phase 1C may need:**
- **`execution-store.ts`** — execution state: `isRunning`, `currentBlockId`, `output: string[]`, `runMode: 'all' | 'selected' | 'from-here'`, `executionId`, `blockStatuses: Map<nodeId, 'pending' | 'running' | 'done' | 'error'>`

---

## 7. Current API Routes

| Method | Route                            | Status    | Purpose                      |
| ------ | -------------------------------- | --------- | ---------------------------- |
| GET    | `/api/v1/health`                 | Real      | Health check                 |
| POST   | `/api/v1/ai/generate-block`      | Real      | AI block generation          |
| POST   | `/api/v1/ai/validate-connection` | Real      | AI connection validation     |
| GET    | `/api/v1/quota`                  | Real      | Fetch quota usage            |
| GET    | `/api/v1/pypi/search/:package`   | Real      | PyPI proxy                   |

**Phase 1C new routes:**

| Method | Route                            | Purpose                                |
| ------ | -------------------------------- | -------------------------------------- |
| POST   | `/api/v1/execute`                | Start pipeline execution               |
| WS     | `/api/v1/execute/stream`         | WebSocket for real-time output         |
| POST   | `/api/v1/execute/stop`           | Stop running execution                 |
| GET    | `/api/v1/execute/:id/status`     | Get execution status                   |
| POST   | `/api/v1/code/generate`          | Generate Python code from graph        |
| POST   | `/api/v1/code/export`            | Export `.py` + `requirements.txt`      |

---

## 8. Environment Variables Needed

```env
# Existing (from Phase 1B)
FLOWCODE_API_URL=http://localhost:3001
FLOWCODE_API_PORT=3001
FLOWCODE_ENABLE_AI_BLOCKS=true
FLOWCODE_ENABLE_EXECUTION=true           # ← Flip to true for Phase 1C
FLOWCODE_ENABLE_LOCAL_AI=false
FLOWCODE_ANTHROPIC_API_KEY=sk-ant-...
FLOWCODE_ANTHROPIC_MODEL=claude-sonnet-4-20250514
FLOWCODE_REDIS_URL=redis://localhost:6379
FLOWCODE_QUOTA_FREE_DAILY=5000
FLOWCODE_QUOTA_PRO_DAILY=50000

# NEW for Phase 1C
FLOWCODE_DOCKER_IMAGE=flowcode-sandbox:python3.11
FLOWCODE_EXECUTION_TIMEOUT_MS=120000     # 2 min max per execution
FLOWCODE_EXECUTION_MEMORY_MB=512         # Max memory per sandbox
FLOWCODE_EXECUTION_CPU_QUOTA=50          # 50% CPU max
```

---

## 9. Testing Strategy

| Layer                              | Target                                         | Min Tests |
| ---------------------------------- | ---------------------------------------------- | --------- |
| `@flowcode/code-gen` — transpiler  | Python output for various graph shapes          | 15+       |
| `@flowcode/code-gen` — imports     | Import collection, dedup, ordering              | 8+        |
| `@flowcode/code-gen` — naming      | Variable name generation, sanitization          | 5+        |
| `@flowcode/agentic` — generate_code | Glue code for type mismatches                  | 6+        |
| `@flowcode/agentic` — predict_data_shape | Shape prediction for edges                | 5+        |
| `@flowcode/agentic` — validate_pipeline | Full pipeline validation                   | 5+        |
| `apps/api` — execution routes      | Start, stop, status, WebSocket streaming        | 10+       |
| `apps/api` — execution service     | Docker management, code writing, streaming      | 8+        |
| `apps/web` — code viewer           | Monaco rendering, block↔code sync               | 5+        |
| `apps/web` — execution store       | Run state management, output collection         | 8+        |
| `apps/web` — export functionality  | `.py` generation, requirements.txt              | 5+        |
| **Total target**                   |                                                 | **80+**   |
| **Cumulative (with Phase 0+1A+1B)** |                                               | **462+**  |

---

## 10. Phase 1C Success Criteria

From the Dev Pipeline (§19):

- [ ] Build 5-block ML pipeline, click Run, see correct output
- [ ] Export as `.py` file, run outside FlowCode, works
- [ ] Execution summary artifact shows per-block timing and data shapes
- [ ] Predicted data shapes match actual shapes within 10% margin
- [ ] At least 3 external testers have tried it and given feedback
- [ ] Code preview artifact maps blocks to code lines (click block → scroll to code)
- [ ] Console panel streams real-time stdout/stderr during execution
- [ ] Run button has 3 modes: Run All, Run Selected, Run From Here
- [ ] Missing pip packages auto-install in sandbox
- [ ] Export produces `.py` + `requirements.txt` that works standalone
- [ ] 80+ new tests passing (462+ cumulative)
- [ ] `pnpm build && pnpm lint && pnpm test` green across entire monorepo

---

## 11. Suggested Implementation Order

### Sprint 1 (Week 12): Code-Gen Engine

1. Implement `naming.ts` — `generateVariableName(nodeType, index)`, `sanitizeName(str)` — pure functions, easy to test
2. Implement `imports.ts` — `resolveImports(nodes)`, `deduplicateImports(imports)`, `formatImportBlock(imports)`
3. Implement `transpiler.ts` — `transpileGraph(graph)` using topological sort from graph-engine, calls naming + imports
4. Write 25+ tests for code-gen package
5. Implement `generate_code` tool in `@flowcode/agentic` — AI glue code for unusual connections
6. Implement `validate_pipeline` tool — pre-execution validation
7. Wire code generation API route `POST /api/v1/code/generate`

### Sprint 2 (Week 13): Code Viewer & Preview

8. Build `CodeViewer.tsx` — Monaco Editor component with Python syntax highlighting
9. Wire code viewer into AppShell layout (new panel or tab)
10. Implement canvas-to-code sync: select block → highlight code lines, click code → select block
11. Build code preview artifact production — `createCodePreviewArtifact` with block→line mappings
12. Implement export functionality: `.py` + `requirements.txt` download

### Sprint 3 (Week 14): Execution Backend

13. Set up Docker sandbox configuration (Dockerfile for `flowcode-sandbox:python3.11`)
14. Implement `execution-service.ts` — container lifecycle, code injection, process management
15. Implement `routes/execution.ts` — `POST /execute`, `POST /execute/stop`, `GET /execute/:id/status`
16. Implement WebSocket streaming — real-time stdout/stderr via `@fastify/websocket`
17. Implement `predict_data_shape` tool
18. Implement pip install detection for missing packages

### Sprint 4 (Week 15): Execution Frontend & Polish

19. Build `execution-store.ts` — run state, block statuses, output buffer
20. Wire Console tab — connect to WebSocket, render output with ANSI colors
21. Add Run button to `CanvasToolbar.tsx` with 3-mode dropdown (All, Selected, From Here)
22. Add visual execution status on block nodes (spinning/done/error indicators)
23. Build execution summary artifact production — per-block timing + data shapes
24. Feed execution results to knowledge base
25. Inline output display — blocks with visual output show preview thumbnails
26. End-to-end integration testing
27. Final test pass, lint, build

---

## 12. Files NOT to Modify

These are stable from Phase 0/1A/1B. Avoid changing unless absolutely necessary:

- `packages/types/src/graph.ts` — Graph schema is frozen
- `packages/types/src/artifacts.ts` — Artifact types are frozen (you USE them, don't change)
- `packages/types/src/ai/provider.ts` — AIProvider interface is frozen
- `packages/graph-engine/src/validate.ts` — Rules-engine validation stays
- `packages/graph-engine/src/traverse.ts` — Traversal algorithms stable
- `packages/graph-engine/src/compile.ts` — Dependency resolution stable
- `apps/web/src/stores/canvas-store.ts` — Canvas store actions stable (extend, don't rewrite)
- `apps/web/src/stores/history-store.ts` — Undo/redo stable
- `packages/ai-client/src/` — AI client layer stable (use it, don't modify)
- `packages/agentic/src/agent.ts` — ReAct loop stable (tools integrate with it)
- `packages/agentic/src/tools/tool-registry.ts` — Tool registry stable (register new tools)

---

## 13. Current Component Tree

```
App.tsx
└── ErrorBoundary (label="FlowCode")
    └── ReactFlowProvider
        └── AppShell
            ├── Left Sidebar
            │   └── ModuleSearch (with category filter chips)
            ├── Canvas Area
            │   └── CanvasView
            │       ├── BlockNode[] (with ConfidenceBadge)
            │       └── CustomEdge[]
            ├── Right Sidebar
            │   └── PropertyEditor → ParameterField[]
            ├── Toolbar
            │   └── CanvasToolbar (undo, redo, select all, fit view, lock, QuotaBar)
            └── Bottom Panel (tabs)
                └── ErrorBoundary (label="bottom panel")
                    ├── Tab: Cache → CacheTray
                    ├── Tab: Artifacts → ArtifactPanel → ArtifactList → [ValidationReportCard, ConfidenceScoreCard]
                    └── Tab: Console → (empty — Phase 1C)
```

**Phase 1C adds:**
- `CodeViewer` panel (new tab or split view)
- Console tab content (WebSocket output)
- Run button(s) in CanvasToolbar
- Execution status indicators on BlockNodes
- Export dialog

---

## 14. Key Dependencies & Versions

| Package              | Version | Note                                 |
| -------------------- | ------- | ------------------------------------ |
| React                | 18.x    |                                      |
| React Flow (xyflow)  | 12.x    |                                      |
| Zustand              | 5.x     | With immer middleware                |
| Fastify              | 5.x     |                                      |
| @fastify/websocket   | 11.x    | Already installed                    |
| Prisma               | 7.3.0   |                                      |
| Vite                 | 6.x     | With @tailwindcss/vite               |
| Tailwind CSS         | 4.x     |                                      |
| TypeScript           | 5.x     | Strict mode, ESNext modules          |
| Vitest               | 2.x     | Testing framework                    |
| Zod                  | 3.x     | Schema validation                    |
| Docker               | —       | **Needed for execution sandbox**     |
| Monaco Editor        | TBD     | **New dependency for code viewer**   |

**New dependencies to add in Phase 1C:**
- `@monaco-editor/react` — React wrapper for Monaco Editor (code viewer)
- `dockerode` or `child_process` — Docker container management (API)
- `ansi-to-html` or similar — ANSI color rendering in console (web)
- `archiver` or `jszip` — Export zip generation (web)

---

## 15. Runtime Architecture Notes

### Browser-Safe Imports (Critical)

In Phase 1B, we discovered that **Vite dev mode does NOT tree-shake barrel imports**. Importing `@flowcode/agentic` or `@flowcode/ai-client` in browser code eagerly evaluates ALL re-exported modules, causing crashes from Node.js APIs (`node:fs`, etc.).

**Rules for Phase 1C:**
- `@flowcode/code-gen` is a **server-side package** — NEVER import it in `apps/web` browser code
- The generated Python code string should be passed to the frontend via API response, NOT by importing code-gen in the browser
- `@flowcode/ai-client` has two entry points:
  - `index.ts` — browser-safe (router, cache, task classification)
  - `server.ts` — server-only (Claude provider, prompt loader)
- If browser code needs a utility from a server package, create a local copy in `apps/web/src/lib/` (like we did with `confidence-colors.ts`)

### ESM Module Resolution

All 6 library packages have `"type": "module"` in their `package.json`. This was added in Phase 1B to fix runtime ESM import resolution. Any new packages must also include this.

---

## 16. Known Technical Debt

| Item                              | Location                                            | Impact     |
| --------------------------------- | --------------------------------------------------- | ---------- |
| Several agentic tools still placeholder | `connect-ports`, `disconnect-ports`, `remove-block`, `update-parameters`, `search-modules`, `knowledge-base` | Low — not needed for Phase 1C |
| `@flowcode/agentic` barrel exports 30+ modules | `packages/agentic/src/index.ts` | Can cause HMR storms if imported in browser |
| `@flowcode/types` barrel exports test factories | `packages/types/src/index.ts` | Minor bundle bloat in browser |
| No Storybook setup               | Deferred since Phase 0                              | Non-blocking |
| No PostgreSQL running locally     | Prisma schema defined but not pushed                | Phase 1C exec may need DB |
| `selectTier` in agentic router throws unconditionally | `packages/agentic/src/router.ts` | Only hits if called directly |
| Pre-commit hook times out on full test suite | Husky + lint-staged | Use `--no-verify` when confident |

---

## 17. Quick Start for Phase 1C Development

```bash
# 1. Merge Phase 1B to main first
git checkout main
git merge feat/phase-1b-ai-integration
git tag v0.3.0  # Phase 1B complete

# 2. Create Phase 1C branch
git checkout -b feat/phase-1c-code-gen-execution

# 3. Install dependencies
pnpm install

# 4. Verify everything works
pnpm build && pnpm test && pnpm lint
# Expected: 382 tests, 13/13 turbo tasks, 0 lint errors

# 5. Install Docker Desktop (if not already)
# Docker is required for the execution sandbox

# 6. Start developing!
# Begin with Sprint 1 — @flowcode/code-gen transpiler
# Start with naming.ts (pure functions, easy to test)
# Then imports.ts (depends on graph types)
# Then transpiler.ts (depends on graph-engine + naming + imports)
```

---

## 18. Phase 1C Deliverables Checklist

| #  | Deliverable                                                          | Status |
| -- | -------------------------------------------------------------------- | ------ |
| D1 | `@flowcode/code-gen` — graph-to-Python transpiler                    | [ ]    |
| D2 | `@flowcode/code-gen` — import resolution + deduplication             | [ ]    |
| D3 | `@flowcode/code-gen` — readable variable naming                      | [ ]    |
| D4 | `generate_code` agentic tool — AI glue code for unusual connections  | [ ]    |
| D5 | `predict_data_shape` agentic tool — data shape prediction            | [ ]    |
| D6 | `validate_pipeline` agentic tool — full pipeline validation          | [ ]    |
| D7 | Code viewer panel with Monaco Editor + syntax highlighting           | [ ]    |
| D8 | Canvas-to-code sync (click block → highlight code)                   | [ ]    |
| D9 | Code preview artifact produced before execution                      | [ ]    |
| D10 | Docker sandbox setup + execution service                            | [ ]    |
| D11 | Execution API routes (start, stop, status, WebSocket streaming)     | [ ]    |
| D12 | Console panel with real-time stdout/stderr + ANSI colors            | [ ]    |
| D13 | Run button with 3 modes (All, Selected, From Here)                  | [ ]    |
| D14 | Visual execution status on block nodes                              | [ ]    |
| D15 | pip install for missing packages in sandbox                         | [ ]    |
| D16 | Export to `.py` + `requirements.txt`                                | [ ]    |
| D17 | Execution summary artifact (per-block timing + data shapes)         | [ ]    |
| D18 | Knowledge base fed with execution results                           | [ ]    |
| D19 | 80+ new tests (462+ cumulative)                                     | [ ]    |
| D20 | `pnpm build && pnpm lint && pnpm test` green                       | [ ]    |

---

## 19. What Happens After Phase 1C

### Phase 2A: Agentic NL Pipeline Builder (Weeks 13–15)

Phase 2A is the "magic" phase — type a sentence, get a full pipeline. The NL builder is a full agentic system: it plans, shows the plan as an artifact, streams execution, and allows the user to steer the agent in real-time.

**What Phase 1C delivers to Phase 2A:**
- The transpiler can generate code for any pipeline → NL builder uses it
- The execution sandbox can run any pipeline → NL builder can test its output
- Artifact infrastructure is complete → NL builder produces plan artifacts
- The ReAct loop is proven → NL builder extends it for multi-block creation

> **After Phase 1C, you have a product.**
> **After Phase 2A, you have a product that feels like magic.**
> **After Phase 3, you have a platform.**
