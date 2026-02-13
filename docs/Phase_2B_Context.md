# FlowCode — Phase 2B: Agentic NL Pipeline Builder

## Implementation Guide & Context for New Branch

**Version:** 2.1
**Phase:** 2B — Agentic NL Pipeline Builder (Weeks 19–21)
**Branch:** `feat/phase-2b-nl-pipeline-builder` (create from `feat/phase-2a-auth-workspace`)
**Predecessor:** Phase 2A — Authentication, Workspace & File System (✅ COMPLETE)
**Last Updated:** 2026-02-13

---

## 1. What Phase 2A Delivered (Your Starting Point)

Phase 2A delivered real authentication, quota enforcement, BYOK support, workspace file storage, and a credit-based billing model. FlowCode is now an authenticated product with real data support. Phase 2B builds the "magic" NL pipeline builder on top of this foundation.

### Codebase Stats

| Metric                    | Value                                                                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React Components (.tsx)   | 30+ components across 8 directories                                                                                                                                        |
| Custom Hooks              | 12+ (useAutoSave, useEdgeValidation, useKeyboardShortcuts, useModuleSearch, useUndoRedo, useCodeGeneration, useExecution, useExecutionArtifacts, useResizeHandle, useAuth) |
| Zustand Stores            | 9 (canvas, history, project, ui, artifact, quota, execution, auth, workspace)                                                                                              |
| Graph Engine Functions    | 11 exported (validate, traverse, compile)                                                                                                                                  |
| AI Client (providers)     | Claude provider, model router, response cache, 3 prompt templates                                                                                                          |
| Agentic Layer (tools)     | 7 real tools + 5 stub tools, tool registry                                                                                                                                 |
| Agentic Layer (artifacts) | 6 artifact factories (all tested)                                                                                                                                          |
| Code-Gen                  | Full transpiler, imports, naming — graph-to-Python                                                                                                                         |
| API Routes                | 22+ real routes (health, AI, auth, api-keys, quota, files, PyPI, code-gen, execution)                                                                                      |
| Module Index              | 50 curated + dynamic PyPI search                                                                                                                                           |
| Test Cases                | 712 (all passing)                                                                                                                                                          |
| Build Tasks (turbo)       | All passing                                                                                                                                                                |
| Lint Errors               | 0                                                                                                                                                                          |

### Key Features Working

- **Authentication:** GitHub + Google OAuth via Better Auth, session management, auth guard
- **BYOK:** Encrypted API key storage (AES-256-GCM), auto-routing, quota bypass
- **Quota System:** Credit-based (Light=1, Standard=3, Heavy=10), BullMQ priority queues
- **Workspace Files:** S3/MinIO storage, upload/download/preview, Docker mounting, file picker
- **Per-project Persistence:** .fc files save/restore execution output, artifacts, canvas state
- **Code Generation:** Graph-to-Python transpiler, Monaco editor, bidirectional sync
- **Docker Execution:** Real-time WebSocket streaming, console panel, 3 run modes
- **Canvas:** 25+ components, drag-drop, type-validated connections, undo/redo, auto-save
- **Resizable Panels:** Drag-to-resize left sidebar, right sidebar, bottom panel
- **AI Block Generation:** Static index + PyPI + confidence badges
- **ReAct Loop:** Generic agentic loop with 7 working tools
- **Artifact System:** 6 types with full CRUD, validation reports, confidence scores

---

## 2. Phase 2B Scope — What to Build

**Goal:** Transform FlowCode from a manual visual builder into an AI-powered pipeline generator. Users type natural language descriptions and watch complete pipelines materialize on the canvas. The AI planner shows a step-by-step plan, the user approves (or modifies), and the agent builds the pipeline with real-time visual feedback.

**Timeline:** 3 weeks (Weeks 19–21)

> **Why This Phase is Critical:**
> This is the FlowCode differentiator. Every pipeline builder lets users drag blocks. Only FlowCode lets users TYPE what they want and WATCH it build itself. The agentic infrastructure from Phase 1B (ReAct loop, tools, artifacts) finally gets connected to real AI and real user input.

### Week 19: Agentic Infrastructure & Command Bar

- Implement 5 stub tools (connect_ports, disconnect_ports, remove_block, update_parameters, search_modules)
- Create NL prompt templates (planner, observer, refinement)
- Upgrade planner from rule-based to AI-powered (hybrid)
- Upgrade observer from rule-based to AI semantic evaluation (hybrid)
- Implement AI tier router (rules → local → cloud)
- Create agent store (Zustand) for NL session state
- Build command bar UI (Ctrl+K floating input)
- Build agent WebSocket route for streaming progress

### Week 20: NL-to-Pipeline Engine & Streaming Execution

- Build plan approval card (Approve/Modify/Cancel UI)
- Implement streaming pipeline materialization (blocks appear in real-time)
- Build preview/confirm final state flow
- Workspace file matching in planner ("load my sales data" → matches file)
- End-to-end integration tests

### Week 21: Refinement, Knowledge Base & Autonomy

- Follow-up agentic commands (modify pipeline, not rebuild)
- Knowledge base implementation (PostgreSQL + in-memory)
- Pattern extractor + pattern applier
- Context-aware suggestions after generation
- Prompt template library for common workflows
- Autonomy settings panel (Full Auto, Review Plan, Step-by-Step, Manual)

---

## 3. Architecture Decisions Already Made

These are locked in from ADRs — do NOT change them in Phase 2B:

| ADR                                              | Decision               | Implication for 2B                                               |
| ------------------------------------------------ | ---------------------- | ---------------------------------------------------------------- |
| [001](adr/001-choose-react-flow.md)              | React Flow for canvas  | Agent adds blocks via store actions, not DOM manipulation        |
| [003](adr/003-choose-zustand-over-redux.md)      | Zustand for state      | New `agent-store.ts`, one store per domain                       |
| [005](adr/005-ai-provider-abstraction.md)        | AIProvider abstraction | NL planner calls AI through AIProvider, never Claude directly    |
| [006](adr/006-agentic-react-loop.md)             | ReAct loop             | All complex operations use reason→plan→act→observe→iterate       |
| [007](adr/007-artifact-verification-system.md)   | Artifact system        | Every agent operation produces verification artifacts            |
| [008](adr/008-nanoid-over-uuid.md)               | nanoid(10) for IDs     | Sessions, plans, steps all use nanoid(10)                        |
| [010](adr/010-quota-management-system.md)        | Quota tiers            | NL pipeline = Standard (3 credits), complex = Heavy (10 credits) |
| [011](adr/011-unified-auth-quota-scalability.md) | BullMQ queues          | NL requests queued with priority (Pro > Free)                    |

---

## 4. Existing Agentic Infrastructure (What You're Building On)

### 4.1 ReAct Loop (`packages/agentic/src/agent.ts`)

**Status:** Fully implemented and tested.

```typescript
runReActLoop({ goal, tools, context }) → AgentLoopResult
```

- MAX_ITERATIONS = 10, STEP_TIMEOUT_MS = 5000
- Returns: `{ success, iterations, artifacts, toolResults, finalOutput, error? }`
- Calls `createPlan()` → loops through `executeStep()` → observes each with `observe()`
- Handles timeouts, retries, graceful fallback

**Phase 2B upgrade:** The loop itself stays the same. The planner and observer get upgraded to use AI. The loop gains WebSocket event emission for streaming.

### 4.2 Planner (`packages/agentic/src/planner.ts`)

**Status:** Rule-based only. 105 lines. Handles 3 patterns: "generate block", "validate connection", "fix".

**Phase 2B upgrade:** Hybrid planner — rule-based for known patterns (instant), AI-powered for NL requests (3 credits). New `createAIPlan()` function alongside existing `createRuleBasedPlan()`.

### 4.3 Observer (`packages/agentic/src/observer.ts`)

**Status:** Rule-based only. 57 lines. Classifies errors as transient/permanent.

**Phase 2B upgrade:** Hybrid observer — rule-based for simple error classification, AI for semantic evaluation in NL builder context.

### 4.4 Tool Registry (`packages/agentic/src/tools/tool-registry.ts`)

**Status:** Fully implemented. Handles registration, lookup, execution with Zod validation.

**12 registered tools:**

| Tool                  | Status     | Phase 2B Action  |
| --------------------- | ---------- | ---------------- |
| `create_block`        | ✅ Working | No change needed |
| `validate_connection` | ✅ Working | No change needed |
| `suggest_fix`         | ✅ Working | No change needed |
| `generate_code`       | ✅ Working | No change needed |
| `predict_data_shape`  | ✅ Working | No change needed |
| `validate_pipeline`   | ✅ Working | No change needed |
| `connect_ports`       | ❌ Stub    | **Implement**    |
| `disconnect_ports`    | ❌ Stub    | **Implement**    |
| `remove_block`        | ❌ Stub    | **Implement**    |
| `update_parameters`   | ❌ Stub    | **Implement**    |
| `search_modules`      | ❌ Stub    | **Implement**    |
| `knowledge_base`      | ❌ Stub    | **Implement**    |

### 4.5 Artifact System

**6 artifact types, all implemented:**

| Type                | Factory                       | Usage                                      |
| ------------------- | ----------------------------- | ------------------------------------------ |
| `plan`              | `createPlanArtifact()`        | Step-by-step plan shown before building    |
| `validation-report` | `createValidationReport()`    | Connection/pipeline validation results     |
| `data-shape`        | `createDataShapeArtifact()`   | Predicted data shapes at connection points |
| `code-preview`      | `createCodePreviewArtifact()` | Generated Python code preview              |
| `execution-summary` | `createExecutionSummary()`    | Post-execution timing and results          |
| `confidence-score`  | `createConfidenceScore()`     | AI confidence on generated blocks          |

### 4.6 Knowledge Base

| Component                        | Status                                              |
| -------------------------------- | --------------------------------------------------- |
| `KnowledgeStore` interface       | ✅ Defined — `get`, `list`, `upsert`, `remove`      |
| `createKnowledgeStore()` factory | ❌ Stub — all methods reject with "Phase 2B"        |
| `createInMemoryKnowledgeStore()` | ✅ Working — in-memory Map (from execution-feed.ts) |
| `feedExecutionResults()`         | ✅ Working — stores module outputs, timing, params  |
| `extractPatterns()`              | ❌ Stub — "Not implemented — Phase 2B"              |
| `applyPatterns()`                | ❌ Stub — "Not implemented — Phase 2B"              |

### 4.7 WebSocket Infrastructure

**Message types in `WS_MESSAGE_TYPE`:**

| Type                 | Constant             | Status                      |
| -------------------- | -------------------- | --------------------------- |
| `execution:start`    | `EXECUTION_START`    | ✅ Used by execution engine |
| `execution:output`   | `EXECUTION_OUTPUT`   | ✅ Used by execution engine |
| `execution:error`    | `EXECUTION_ERROR`    | ✅ Used by execution engine |
| `execution:complete` | `EXECUTION_COMPLETE` | ✅ Used by execution engine |
| `agent:step`         | `AGENT_STEP`         | ❌ Typed but not wired      |
| `agent:artifact`     | `AGENT_ARTIFACT`     | ❌ Typed but not wired      |
| `agent:complete`     | `AGENT_COMPLETE`     | ❌ Typed but not wired      |

Phase 2B wires the 3 agent message types to the real WebSocket route for streaming agent progress to the UI.

### 4.8 Frontend Placeholder

**Ctrl+K keyboard shortcut** in `apps/web/src/hooks/use-keyboard-shortcuts.ts`:

```typescript
// Phase 2A — command palette will be wired here
// Currently: just preventDefault, no action
```

---

## 5. Current Stores (9 total)

All in `apps/web/src/stores/`, all use Zustand + Immer:

| Store               | File                 | Key State & Actions                                                          |
| ------------------- | -------------------- | ---------------------------------------------------------------------------- |
| `useCanvasStore`    | `canvas-store.ts`    | `nodes`, `edges`, `selectedNodeIds` — full CRUD                              |
| `useHistoryStore`   | `history-store.ts`   | `past[]`, `future[]` — `pushSnapshot`, `undo`, `redo`                        |
| `useProjectStore`   | `project-store.ts`   | `projectId`, `projectName`, `isDirty` — save/load with execution + artifacts |
| `useUiStore`        | `ui-store.ts`        | `toasts[]`, `canvasLocked` — `addToast`, `toggleCanvasLock`                  |
| `useArtifactStore`  | `artifact-store.ts`  | `artifacts: Map`, `selectedArtifactId` — create/remove/query artifacts       |
| `useQuotaStore`     | `quota-store.ts`     | `creditsUsed`, `creditsLimit`, `tier` — `fetchQuota`, `recordUsage`          |
| `useExecutionStore` | `execution-store.ts` | `isRunning`, `blockStatuses`, `output[]` — run/stop/stream                   |
| `useAuthStore`      | `auth-store.ts`      | `user`, `isAuthenticated` — login/logout/session                             |
| `useWorkspaceStore` | `workspace-store.ts` | `files[]`, `storageUsed` — upload/delete/refresh                             |

**Phase 2B adds:**

- **`agent-store.ts`** — `sessionId`, `plan`, `planStatus`, `executionStatus`, `completedSteps`, `autonomyLevel`, `commandHistory`

---

## 6. Current API Routes

| Method   | Route                            | Status | Purpose                    |
| -------- | -------------------------------- | ------ | -------------------------- |
| GET      | `/api/v1/health`                 | Real   | Health check               |
| POST     | `/api/v1/ai/generate-block`      | Real   | AI block generation        |
| POST     | `/api/v1/ai/validate-connection` | Real   | AI connection validation   |
| GET      | `/api/v1/quota`                  | Real   | Fetch quota usage          |
| GET      | `/api/v1/pypi/search/:package`   | Real   | PyPI proxy                 |
| POST     | `/api/v1/code/generate`          | Real   | Generate Python from graph |
| POST     | `/api/v1/code/export`            | Real   | Export .py + requirements  |
| POST     | `/api/v1/execute`                | Real   | Start pipeline execution   |
| WS       | `/api/v1/execute/stream`         | Real   | WebSocket execution output |
| POST     | `/api/v1/execute/stop`           | Real   | Stop running execution     |
| GET      | `/api/v1/execute/:id/status`     | Real   | Get execution status       |
| GET/POST | `/api/auth/*`                    | Real   | Better Auth handler        |
| GET      | `/api/v1/user/me`                | Real   | Current authenticated user |
| PUT      | `/api/v1/user/me`                | Real   | Update profile             |
| GET      | `/api/v1/user/api-keys`          | Real   | List BYOK API keys         |
| POST     | `/api/v1/user/api-keys`          | Real   | Add API key                |
| DELETE   | `/api/v1/user/api-keys/:id`      | Real   | Delete API key             |
| GET      | `/api/v1/files`                  | Real   | List workspace files       |
| POST     | `/api/v1/files/upload`           | Real   | Upload file (multipart)    |
| GET      | `/api/v1/files/:id`              | Real   | Download file              |
| DELETE   | `/api/v1/files/:id`              | Real   | Delete file                |
| GET      | `/api/v1/files/:id/preview`      | Real   | Preview file content       |

**Phase 2B new routes:**

| Method | Route                   | Purpose                                         |
| ------ | ----------------------- | ----------------------------------------------- |
| POST   | `/api/v1/agent/run`     | Start NL agent session (accepts goal + context) |
| WS     | `/api/v1/agent/stream`  | WebSocket for agent progress streaming          |
| POST   | `/api/v1/agent/approve` | Approve pending plan                            |
| POST   | `/api/v1/agent/modify`  | Modify pending plan                             |
| POST   | `/api/v1/agent/cancel`  | Cancel running agent session                    |

---

## 7. New Types for Phase 2B

### Types to add in `@flowcode/types`

| Area                | Types/Interfaces                                                  | File                                 |
| ------------------- | ----------------------------------------------------------------- | ------------------------------------ |
| Agent session       | `AgentSession`, `AgentSessionStatus`                              | `src/ai/agent.ts` (extend or create) |
| Autonomy            | `AutonomyLevel`, `AUTONOMY_LEVELS`                                | `src/ai/agent.ts`                    |
| Plan response       | `PlanResponse`, `PlanResponseSchema` (Zod)                        | `src/ai/agent.ts`                    |
| Agent WS messages   | `AgentApproveMessage`, `AgentModifyMessage`, `AgentCancelMessage` | `src/api/contracts.ts` (extend)      |
| Agent API contracts | `StartAgentRequest`, `StartAgentResponse`                         | `src/api/contracts.ts` (extend)      |

---

## 8. Component Tree After Phase 2B

```
App.tsx
└── BrowserRouter
    ├── /login → LoginPage
    ├── /settings → SettingsPage
    │   ├── ProfileSection
    │   ├── ApiKeysSection
    │   ├── UsageSection
    │   ├── AutonomySection (NEW)       ← Agent autonomy level config
    │   └── LogoutButton
    │
    └── / → AuthGuard
        └── ErrorBoundary
            └── ReactFlowProvider
                └── AppShell
                    ├── CommandBar (NEW)            ← Floating NL input (Ctrl+K)
                    │   ├── Input field
                    │   ├── CommandHistory (NEW)
                    │   └── WorkflowTemplateList (NEW)
                    │
                    ├── AgentProgressOverlay (NEW)  ← Shows step progress during execution
                    ├── PipelinePreview (NEW)        ← Confirm/undo after agent completes
                    │
                    ├── Left Sidebar
                    │   ├── ModuleSearch
                    │   └── FileBrowser
                    ├── Canvas Area
                    │   └── CanvasView
                    │       ├── BlockNode[] (new ones appear during streaming)
                    │       ├── DataSourceNode
                    │       └── CustomEdge[]
                    ├── Right Sidebar
                    │   └── PropertyEditor
                    ├── Toolbar
                    │   └── CanvasToolbar
                    │       ├── AgentButton (NEW)    ← "AI Build" button
                    │       └── QuotaBar
                    └── Bottom Panel (tabs)
                        ├── Tab: Cache → CacheTray
                        ├── Tab: Artifacts → ArtifactPanel
                        │   └── PlanApprovalCard (NEW) ← Interactive plan with actions
                        │   └── SuggestionPanel (NEW)  ← Post-generation suggestions
                        ├── Tab: Console → ConsolePanel
                        └── Tab: Code → CodeViewer
```

---

## 9. Testing Strategy

| Layer                                   | Target                                      | Min Tests |
| --------------------------------------- | ------------------------------------------- | --------- |
| `@flowcode/agentic` — connect_ports     | Edge creation, validation, duplicates       | 6+        |
| `@flowcode/agentic` — disconnect_ports  | Edge removal, not found                     | 4+        |
| `@flowcode/agentic` — remove_block      | Node removal, cascade edges                 | 5+        |
| `@flowcode/agentic` — update_parameters | Param update, validation, not found         | 5+        |
| `@flowcode/agentic` — search_modules    | Static search, PyPI search, empty results   | 6+        |
| `@flowcode/agentic` — knowledge_base    | CRUD, query by type                         | 6+        |
| `@flowcode/agentic` — AI planner        | NL→plan, validation, fallback to rules      | 8+        |
| `@flowcode/agentic` — AI observer       | Semantic eval, fallback to rules            | 6+        |
| `@flowcode/agentic` — AI tier router    | Task classification, routing logic          | 6+        |
| `@flowcode/agentic` — pattern extractor | Pattern extraction from pipeline executions | 6+        |
| `@flowcode/agentic` — pattern applier   | Apply patterns to plan generation           | 6+        |
| `@flowcode/agentic` — knowledge store   | PostgreSQL + in-memory CRUD                 | 8+        |
| `apps/api` — agent routes               | Run, approve, cancel, WebSocket             | 10+       |
| `apps/api` — agent integration          | NL→plan→execute→result end-to-end           | 10+       |
| `apps/web` — agent store                | State transitions, plan approval flow       | 10+       |
| `apps/web` — command bar                | Render, submit, keyboard, history           | 6+        |
| `apps/web` — plan approval card         | Render, approve, modify, cancel, autonomy   | 8+        |
| `apps/web` — agent stream hook          | WS messages → store updates                 | 8+        |
| `apps/web` — autonomy settings          | Level selection, persistence                | 4+        |
| `apps/web` — workflow templates         | Render, selection, fill                     | 4+        |
| **Total target**                        |                                             | **140+**  |
| **Cumulative (with Phase 0→2A)**        |                                             | **850+**  |

---

## 10. Files NOT to Modify

These are stable from previous phases. Avoid changing unless absolutely necessary:

- `packages/types/src/graph.ts` — Graph schema is frozen
- `packages/types/src/artifacts.ts` — Artifact types are frozen (extend only)
- `packages/graph-engine/src/` — All graph engine functions stable
- `packages/code-gen/src/` — Transpiler stable
- `apps/web/src/stores/canvas-store.ts` — extend if needed, don't rewrite
- `apps/web/src/stores/history-store.ts` — Undo/redo stable
- `apps/web/src/components/canvas/` — Canvas components stable
- `apps/web/src/components/auth/` — Auth components stable
- `apps/api/src/middleware/auth.ts` — Auth middleware stable
- `apps/api/src/services/auth-service.ts` — Auth service stable
- `apps/api/src/services/file-service.ts` — File service stable

---

## 11. Known Technical Debt (Pre-2B)

| Item                         | Location                                       | Impact for 2B                                                |
| ---------------------------- | ---------------------------------------------- | ------------------------------------------------------------ |
| 5 stub tools                 | `packages/agentic/src/tools/`                  | **HIGH** — must implement for NL builder to work             |
| Rule-based planner           | `packages/agentic/src/planner.ts`              | **HIGH** — must upgrade to AI-powered                        |
| Rule-based observer          | `packages/agentic/src/observer.ts`             | **HIGH** — must upgrade for semantic evaluation              |
| Tier router throws           | `packages/agentic/src/router.ts`               | **HIGH** — must implement for intelligent routing            |
| Knowledge base stubs         | `packages/agentic/src/knowledge/`              | **HIGH** — pattern extraction/application needed             |
| Agent WS messages unused     | `packages/types/src/api/contracts.ts`          | **MEDIUM** — types exist but no handler code                 |
| Ctrl+K placeholder           | `apps/web/src/hooks/use-keyboard-shortcuts.ts` | **MEDIUM** — wire to command bar                             |
| No agent-specific API routes | `apps/api/src/routes/`                         | **HIGH** — must create agent run/stream/approve routes       |
| No agent store               | `apps/web/src/stores/`                         | **HIGH** — needed for NL session state management            |
| ReAct loop is synchronous    | `packages/agentic/src/agent.ts`                | **MEDIUM** — needs WebSocket event emission during execution |

---

## 12. Quick Start for Phase 2B Development

```bash
# 1. Create Phase 2B branch from current state
git checkout feat/phase-2a-auth-workspace
git checkout -b feat/phase-2b-nl-pipeline-builder

# 2. Verify everything works
pnpm build && pnpm test && pnpm lint
# Expected: 712 tests, all builds green, 0 lint errors

# 3. Ensure local infrastructure is running
# PostgreSQL (flowcode-db) on port 5433
# MinIO (flowcode-minio) on ports 9000/9001
# Redis if using BullMQ
docker ps  # verify containers

# 4. Start developing!
# Begin with Week 19 — Stub tool implementations first, then planner upgrade
# See Phase_2B_Implementation_Guide.md for detailed task-by-task instructions
```

---

## 13. What Happens After Phase 2B

### Phase 2C: Advanced Export + Pipeline Health (Weeks 22–25)

Phase 2C makes FlowCode production-ready:

- Full Python package export (src/, tests, pyproject.toml)
- AI-powered code restructuring (functions, classes, docstrings)
- Jupyter Notebook export, Docker export, API export
- Pipeline health analyzer (traffic-light indicator per block)
- Data shape predictions on every edge (hover tooltips)
- Self-healing suggestions (auto-fix detected issues)

**What Phase 2B delivers to Phase 2C:**

- **Working NL builder** → Health analyzer can auto-fix by re-running the agent
- **Knowledge base** → Export uses patterns for smarter code structuring
- **Artifact system** → Health reports use the same infrastructure
- **12 working tools** → Health analyzer uses validate_pipeline, suggest_fix
- **Streaming UI** → Health fixes visualized with same feedback as NL building

> **After Phase 1C, you have a product.**
> **After Phase 2A, you have an authenticated product with real data.**
> **After Phase 2B, you have a product that feels like magic.**
> **After Phase 2C, you have a production-ready platform.**
> **After Phase 3, you have a cross-platform ecosystem.**

---

_Created: February 13, 2026_
