# FlowCode — Phase 1B: AI Integration with Agentic Loop

## Implementation Guide & Context for New Branch

**Version:** 2.1  
**Phase:** 1B — AI Integration with Agentic Loop (Weeks 8–11)  
**Branch:** `feat/phase-1b-ai-integration` (created from latest `main`)  
**Predecessor:** Phase 1A — Core Canvas & Block System (✅ COMPLETE, merged to `main`)  
**Last Updated:** 2026-02-10

---

## 1. What Phase 1A Delivered (Your Starting Point)

Phase 1A delivered a fully interactive visual canvas with no AI. Everything below is working and tested.

### Codebase Stats

| Metric                 | Value                                                                                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| React Components       | 11 (BlockNode, CanvasView, CustomEdge, AppShell, CanvasToolbar, CacheTray, ModuleSearch, PropertyEditor, ParameterField, Toast, ToastContainer) |
| Custom Hooks           | 6 (useAutoSave, useEdgeValidation, useKeyboardShortcuts, useModuleSearch, useUndoableAction, useUndoRedo)                                       |
| Zustand Stores         | 4 (canvas-store, history-store, project-store, ui-store)                                                                                        |
| Graph Engine Functions | 11 exported (validate, traverse, compile)                                                                                                       |
| Module Index           | 50 hardcoded data-science modules                                                                                                               |
| Test Files             | 8                                                                                                                                               |
| Test Cases             | 158 (all passing)                                                                                                                               |
| Build Tasks            | 8/8 passing                                                                                                                                     |
| Lint Errors            | 0                                                                                                                                               |

### Key Features Working

- **Canvas:** Drag modules from sidebar → drop on canvas → BlockNode renders with ports
- **Connections:** Draw edges between ports → type-validated (11-type compat matrix) → toast feedback
- **Edges:** Custom bezier curves, type-colored, validation-aware (ok/warning/error dash patterns), delete button on hover
- **Selection:** Shift+Click multi-select, Ctrl+A select all, box select — ring glow visual, group drag
- **Undo/Redo:** 50-entry history for all mutations (drop, connect, move, delete, duplicate)
- **Keyboard Shortcuts:** Ctrl+Z, Ctrl+Y, Delete, Ctrl+A, Escape, Ctrl+D, F, Ctrl+S
- **Auto-Save:** localStorage persistence, 5s debounce, force-save on Ctrl+S
- **Panels:** Left sidebar (module search + category filter), right sidebar (property editor + parameters), bottom tabs (Cache/Artifacts/Console)
- **Graph Engine:** `@flowcode/graph-engine` — topological sort, cycle detection, dependency resolution, package extraction

### What Phase 1A Left as Placeholders for 1B

| Placeholder                          | File                                             | Purpose                                     |
| ------------------------------------ | ------------------------------------------------ | ------------------------------------------- |
| Empty artifact overlay on BlockNode  | `BlockNode.tsx` — confidence badge slot exists   | Phase 1B populates with AI confidence score |
| Empty Artifacts tab in bottom panel  | `AppShell.tsx` — tab wired, content empty        | Phase 1B shows validation reports here      |
| Hardcoded port definitions           | `apps/web/src/data/module-index.ts` (50 modules) | Phase 1B replaces with AI-generated ports   |
| Quota placeholder in toolbar         | `CanvasToolbar.tsx` — "Quota: --" text           | Phase 1B wires real quota indicator         |
| `apps/web/src/components/artifacts/` | Directory with `.gitkeep`                        | Phase 1B builds artifact display components |

### Skeleton Files Already Created (Phase 0)

These files exist with placeholder exports. Phase 1B implements them for real.

**`@flowcode/agentic` Package:**

| File                                                | Purpose                                        |
| --------------------------------------------------- | ---------------------------------------------- |
| `packages/agentic/src/agent.ts`                     | ReAct loop — `agentLoop()` placeholder         |
| `packages/agentic/src/planner.ts`                   | Plan creation/revision — `Planner` placeholder |
| `packages/agentic/src/executor.ts`                  | Step execution — `Executor` placeholder        |
| `packages/agentic/src/observer.ts`                  | Result observation — `Observer` placeholder    |
| `packages/agentic/src/router.ts`                    | Task routing (rules/local/cloud) placeholder   |
| `packages/agentic/src/tools/tool-registry.ts`       | `ToolRegistry` placeholder                     |
| `packages/agentic/src/tools/create-block.ts`        | `create_block` tool placeholder                |
| `packages/agentic/src/tools/validate-connection.ts` | `validate_connection` tool placeholder         |
| `packages/agentic/src/tools/suggest-fix.ts`         | `suggest_fix` tool placeholder                 |
| `packages/agentic/src/tools/connect-ports.ts`       | `connect_ports` tool placeholder               |
| `packages/agentic/src/tools/disconnect-ports.ts`    | `disconnect_ports` tool placeholder            |
| `packages/agentic/src/tools/remove-block.ts`        | `remove_block` tool placeholder                |
| `packages/agentic/src/tools/update-parameters.ts`   | `update_parameters` tool placeholder           |
| `packages/agentic/src/tools/validate-pipeline.ts`   | `validate_pipeline` tool placeholder           |
| `packages/agentic/src/tools/generate-code.ts`       | `generate_code` tool placeholder               |
| `packages/agentic/src/tools/predict-data-shape.ts`  | `predict_data_shape` tool placeholder          |
| `packages/agentic/src/tools/search-modules.ts`      | `search_modules` tool placeholder              |
| `packages/agentic/src/tools/knowledge-base.ts`      | Knowledge base operations placeholder          |
| `packages/agentic/src/artifacts/`                   | Artifact creation utilities (empty)            |
| `packages/agentic/src/knowledge/`                   | Knowledge base layer (empty)                   |

**`@flowcode/ai-client` Package:**

| File                                                  | Purpose                                                       |
| ----------------------------------------------------- | ------------------------------------------------------------- |
| `packages/ai-client/src/router.ts`                    | Model router (rules/local/cloud selection) placeholder        |
| `packages/ai-client/src/providers/claude-provider.ts` | Claude API provider — `AIProvider` implementation placeholder |
| `packages/ai-client/src/cache/response-cache.ts`      | AI response cache (module name+version keyed) placeholder     |
| `packages/ai-client/src/prompts/`                     | Versioned prompt templates (empty, `.gitkeep`)                |

**Type System (already complete):**

| File                                | Status                                                              |
| ----------------------------------- | ------------------------------------------------------------------- |
| `packages/types/src/ai/provider.ts` | ✅ `AIProvider` interface defined                                   |
| `packages/types/src/tools.ts`       | ✅ `Tool`, `AgentContext` interfaces defined                        |
| `packages/types/src/artifacts.ts`   | ✅ All 6 artifact types + Zod schemas                               |
| `packages/types/src/api/quota.ts`   | ✅ Quota types defined                                              |
| `packages/types/src/errors.ts`      | ✅ All error classes (`AIServiceError`, `QuotaExceededError`, etc.) |
| `packages/types/src/modules.ts`     | ✅ `ModuleDefinition` interface (works for both static + dynamic)   |

---

## 2. Phase 1B Scope — What to Build

**Goal:** Make FlowCode intelligent. The AI generates block definitions, validates connections semantically, produces verification artifacts, and manages per-user API quotas.

**Timeline:** 4 weeks (Weeks 8–11)

### Week 8–9: Agentic Block Generation

| #   | Task                                                                                                                                                                                                                                                    | Package                          | Files to Create/Modify                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------ |
| 31  | **Implement the ReAct loop** — Generic `agentLoop()` that takes a goal, available tools, and context. Iterates reason→plan→act→observe until goal achieved or max 10 iterations reached. 5s timeout per step.                                           | `@flowcode/agentic`              | `agent.ts`, `planner.ts`, `executor.ts`, `observer.ts` |
| 32  | **Implement the Tool System** — Each tool as a typed function with input/output Zod schemas. `ToolRegistry` stores tools by name, validates inputs/outputs, provides discovery.                                                                         | `@flowcode/agentic`              | `tools/tool-registry.ts`, all tool files               |
| 33  | **Build AI block generation tool** — `create_block` tool: module name + pipeline context in → `ModuleDefinition` (ports, types, descriptions) out. System prompt includes graph schema, current state, examples.                                        | `@flowcode/agentic`              | `tools/create-block.ts`                                |
| 34  | **Build the model router** — Routes tasks by complexity: rules engine (instant, ~40%) → local model (<200ms, ~30%) → Claude API (<3s, ~30%). Uses heuristic from pipeline doc §2.4.                                                                     | `@flowcode/ai-client`            | `router.ts`                                            |
| 35  | **Implement Claude provider** — First real `AIProvider` implementation. Calls Anthropic API, handles streaming, extracts token usage metadata.                                                                                                          | `@flowcode/ai-client`            | `providers/claude-provider.ts`                         |
| 36  | **Build confidence score artifact** — Every AI-generated block gets 0–100% confidence. Based on: type stub availability, knowledge base presence, port count vs API surface. Display as colored badge on BlockNode (green ≥80%, yellow ≥50%, red <50%). | `@flowcode/agentic` + `apps/web` | `artifacts/`, `BlockNode.tsx`                          |
| 37  | **Build block generation cache** — Keyed by module name + version. LRU with TTL. Prevents duplicate API calls.                                                                                                                                          | `@flowcode/ai-client`            | `cache/response-cache.ts`                              |
| 38  | **Replace hardcoded ports with AI-generated** — `ModuleSearch` uses static index for Tier 1, falls through to AI for unknown modules.                                                                                                                   | `apps/web`                       | `ModuleSearch.tsx`, `use-module-search.ts`             |
| 39  | **Build versioned prompt templates** — System prompts as `.txt` or `.md` files with variable interpolation. At least: `block-generation.txt`, `connection-validation.txt`.                                                                              | `@flowcode/ai-client`            | `prompts/*.txt`                                        |

### Week 9: PyPI Dynamic Module Discovery (V2.2)

| #   | Task                                                                                                                                                   | Package                                     | Files to Create/Modify                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- | ------------------------------------------ |
| 40  | **PyPI search fallback** — When `ModuleSearch` has no static match, query `https://pypi.org/pypi/{package}/json`. Show "Searching PyPI..." indicator.  | `apps/web`                                  | `use-module-search.ts`, `ModuleSearch.tsx` |
| 41  | **AI module generation from PyPI** — User selects PyPI result → invoke `create_block` tool → AI generates `ModuleDefinition` from package API surface. | `@flowcode/agentic`                         | `tools/create-block.ts`                    |
| 42  | **Cache + knowledge base persistence** — Save AI-generated `ModuleDefinition` in cache (Tier 2) + knowledge base (Tier 3).                             | `@flowcode/ai-client` + `@flowcode/agentic` | `cache/`, `knowledge/`                     |
| 43  | **"Dynamic" badge on PyPI blocks** — Visual distinction from curated static modules.                                                                   | `apps/web`                                  | `BlockNode.tsx`                            |

### Week 10–11: Agentic Connection Validation & Quota

| #   | Task                                                                                                                                                                                           | Package                          | Files to Create/Modify                        |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | --------------------------------------------- |
| 44  | **Agentic connection validator** — `validate_connection` tool uses 3-tier routing: rules engine (simple type match, instant) → local model (ambiguous types) → Claude API (semantic analysis). | `@flowcode/agentic`              | `tools/validate-connection.ts`                |
| 45  | **Validation report artifact** — Produced on every connection validation. Includes result, reasoning, suggested fix. Displayed as edge tooltip + artifact panel.                               | `@flowcode/agentic` + `apps/web` | `artifacts/`, artifact panel components       |
| 46  | **Suggestion engine** — AI suggests fix ("Add LabelEncoder between these blocks") → click triggers mini ReAct loop: create block, connect, re-validate.                                        | `@flowcode/agentic`              | `tools/suggest-fix.ts`                        |
| 47  | **Auto-connect suggestion** — New block placed near existing → AI suggests most likely connection (port types + knowledge base).                                                               | `@flowcode/agentic`              | `tools/connect-ports.ts`                      |
| 48  | **Rate-limiter middleware** — Fastify middleware, checks remaining quota in PostgreSQL (Redis-cached), allows/blocks AI calls.                                                                 | `apps/api`                       | `middleware/rate-limiter.ts`                  |
| 49  | **Quota service** — Token tracking per user. Records actual tokens consumed from Claude response metadata.                                                                                     | `apps/api`                       | `services/quota-service.ts`                   |
| 50  | **Quota UI indicator** — Status bar shows "237/1000 tokens used today" with progress bar. `QuotaExceededError` handled gracefully in frontend.                                                 | `apps/web`                       | `CanvasToolbar.tsx`, new `QuotaBar` component |
| 51  | **Artifact panel components** — Build the artifact display area: plan artifacts, validation reports, confidence scores. Wire into the "Artifacts" tab in bottom panel.                         | `apps/web`                       | `components/artifacts/*.tsx`                  |

---

## 3. Architecture Decisions Already Made

These are locked in from Phase 0 ADRs — do NOT change them in Phase 1B:

| ADR                                                    | Decision                       | Implication for 1B                                      |
| ------------------------------------------------------ | ------------------------------ | ------------------------------------------------------- |
| [001](../docs/adr/001-choose-react-flow.md)            | React Flow (xyflow) for canvas | BlockNode keeps React Flow's `NodeProps` interface      |
| [003](../docs/adr/003-choose-zustand-over-redux.md)    | Zustand for state              | New stores (artifact-store) use Zustand + immer         |
| [005](../docs/adr/005-ai-provider-abstraction.md)      | AIProvider abstraction         | NEVER call Claude API directly — implement `AIProvider` |
| [006](../docs/adr/006-agentic-react-loop.md)           | ReAct loop pattern             | Agent uses reason→plan→act→observe cycle                |
| [007](../docs/adr/007-artifact-verification-system.md) | Artifact verification          | Every AI operation produces a typed artifact            |
| [008](../docs/adr/008-nanoid-over-uuid.md)             | nanoid(10) for IDs             | All new entity IDs use `nanoid(10)`                     |
| [010](../docs/adr/010-quota-management-system.md)      | Quota tiers                    | Free/Pro/Team/Self-Hosted with token tracking           |

---

## 4. New Stores to Create

### `artifact-store.ts`

One store per domain rule. Artifacts need their own store.

```typescript
interface ArtifactState {
  artifacts: Map<string, Artifact>; // keyed by artifact ID
  selectedArtifactId: string | null;
}

interface ArtifactActions {
  createArtifact: (artifact: Artifact) => void;
  removeArtifact: (id: string) => void;
  clearArtifacts: () => void;
  selectArtifact: (id: string | null) => void;
  getArtifactsForNode: (nodeId: string) => Artifact[];
  getArtifactsForEdge: (edgeId: string) => Artifact[];
}
```

### `quota-store.ts`

Frontend quota tracking (synced from API).

```typescript
interface QuotaState {
  tokensUsed: number;
  tokensLimit: number;
  tier: QuotaTier;
  periodEnd: string;
  loading: boolean;
}

interface QuotaActions {
  fetchQuota: () => Promise<void>;
  recordUsage: (tokens: number) => void;
}
```

---

## 5. API Routes to Create

| Route                              | Method | Purpose                                    |
| ---------------------------------- | ------ | ------------------------------------------ |
| `POST /api/ai/generate-block`      | POST   | Generate block definition from module name |
| `POST /api/ai/validate-connection` | POST   | AI-powered connection validation           |
| `POST /api/ai/suggest-fix`         | POST   | Get fix suggestion for invalid connection  |
| `GET /api/quota`                   | GET    | Fetch user's current quota usage           |
| `GET /api/pypi/search/:package`    | GET    | Proxy PyPI API search                      |

---

## 6. Environment Variables Needed

```env
# Add to .env.example
FLOWCODE_ANTHROPIC_API_KEY=sk-ant-...     # Claude API key
FLOWCODE_ANTHROPIC_MODEL=claude-sonnet-4-20250514  # Default model
FLOWCODE_REDIS_URL=redis://localhost:6379  # Redis for quota caching
FLOWCODE_QUOTA_FREE_DAILY=5000             # Free tier daily tokens
FLOWCODE_QUOTA_PRO_DAILY=50000             # Pro tier daily tokens
```

---

## 7. Testing Strategy

| Layer                            | Target                                           | Min Tests |
| -------------------------------- | ------------------------------------------------ | --------- |
| `@flowcode/agentic` — ReAct loop | Mock AI responses, verify plan→act→observe cycle | 15+       |
| `@flowcode/agentic` — Tools      | Each tool with mocked AIProvider                 | 20+       |
| `@flowcode/ai-client` — Router   | Complexity routing decisions                     | 10+       |
| `@flowcode/ai-client` — Cache    | Cache hit/miss, TTL, LRU eviction                | 10+       |
| `apps/api` — Rate limiter        | Quota check, allow/block, 429 response           | 8+        |
| `apps/web` — Artifact store      | CRUD, node/edge artifact queries                 | 8+        |
| **Total target**                 |                                                  | **70+**   |

---

## 8. Phase 1B Success Criteria

From the pipeline doc (§19):

- [ ] Search any top-100 PyPI package → get correct block within 3 seconds
- [ ] Every AI-generated block shows a confidence score badge
- [ ] Connecting incompatible ports shows meaningful error message from AI
- [ ] Validation report artifact appears in the artifact panel
- [ ] PyPI dynamic search works for modules not in static index
- [ ] Quota indicator shows in toolbar, `QuotaExceededError` handled gracefully
- [ ] ReAct loop completes within 10 iterations / 50s total
- [ ] Block generation cache eliminates repeat API calls for same module
- [ ] 70+ new tests passing
- [ ] `pnpm build && pnpm lint && pnpm test` green across entire monorepo

---

## 9. Suggested Implementation Order

This is the recommended sequence — later tasks depend on earlier ones.

### Sprint 1 (Week 8): AI Foundation

1. Implement Claude provider (`ai-client/providers/claude-provider.ts`)
2. Build versioned prompt templates (`ai-client/prompts/`)
3. Implement model router (`ai-client/router.ts`)
4. Implement response cache (`ai-client/cache/response-cache.ts`)
5. Build the ToolRegistry (`agentic/tools/tool-registry.ts`)
6. Implement `create_block` tool (`agentic/tools/create-block.ts`)
7. Write tests for all of the above

### Sprint 2 (Week 9): ReAct Loop & Block Generation

8. Implement ReAct loop core (`agentic/agent.ts`, `planner.ts`, `executor.ts`, `observer.ts`)
9. Build confidence score artifact creation
10. Wire AI block generation into ModuleSearch UI
11. Build PyPI search fallback in `use-module-search.ts`
12. Build "Dynamic" badge on BlockNode
13. Create `artifact-store.ts`
14. Write tests

### Sprint 3 (Week 10): Connection Validation & Artifacts

15. Implement `validate_connection` tool with 3-tier routing
16. Build validation report artifacts
17. Build artifact panel components (`components/artifacts/`)
18. Wire artifacts into bottom panel "Artifacts" tab
19. Implement `suggest_fix` tool + mini ReAct loop
20. Implement auto-connect suggestion
21. Write tests

### Sprint 4 (Week 11): Quota & Polish

22. Build rate-limiter middleware (`apps/api`)
23. Build quota service (`apps/api`)
24. Build quota UI indicator (`QuotaBar` component)
25. Create `quota-store.ts`
26. Wire API routes for AI endpoints
27. End-to-end integration testing
28. Final test pass, lint, build

---

## 10. Files NOT to Modify

These are stable from Phase 0/1A. Avoid changing unless absolutely necessary:

- `packages/types/src/graph.ts` — Graph schema is frozen
- `packages/types/src/artifacts.ts` — Artifact types are frozen
- `packages/types/src/ai/provider.ts` — AIProvider interface is frozen
- `packages/graph-engine/src/validate.ts` — Rules-engine validation stays (AI augments, doesn't replace)
- `apps/web/src/stores/canvas-store.ts` — Canvas store actions stable
- `apps/web/src/stores/history-store.ts` — Undo/redo stable

---

## 11. Known Technical Debt from Phase 1A

Address these as you encounter them during Phase 1B:

| Item                           | Location                                                | Fix                                                |
| ------------------------------ | ------------------------------------------------------- | -------------------------------------------------- |
| `PORT_COLOR` map duplicated 3× | `BlockNode.tsx`, `CustomEdge.tsx`, `PropertyEditor.tsx` | Extract to `apps/web/src/lib/port-colors.ts`       |
| No React component tests       | All `.tsx` files                                        | Add at least smoke tests for BlockNode, CanvasView |
| No hook tests                  | All `use-*.ts` files                                    | Add tests for `use-module-search`, `use-undo-redo` |
| No `project-store` tests       | `stores/project-store.ts`                               | Add localStorage save/load tests                   |
| `apps/web/src/lib/` is empty   | No shared utilities                                     | Extract shared constants and helpers               |

---

## 12. Quick Start for Phase 1B Development

```bash
# 1. Make sure you're on main with Phase 1A merged
git checkout main
git pull origin main

# 2. Create Phase 1B branch
git checkout -b feat/phase-1b-ai-integration

# 3. Install dependencies
pnpm install

# 4. Verify everything works
pnpm build && pnpm test && pnpm lint

# 5. Get an Anthropic API key and add to .env
cp .env.example .env
# Edit .env: FLOWCODE_ANTHROPIC_API_KEY=sk-ant-...

# 6. Start developing!
# Begin with Sprint 1 — Claude provider + model router + tool registry
```
