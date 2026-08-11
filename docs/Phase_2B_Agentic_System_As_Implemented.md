# FlowCode Phase 2B — Agentic System (As Implemented)

**Date:** 2026-02-15  
**Branch context:** `fix/phase-2b-fixes`  
**Scope:** End-to-end review of how the agentic system is currently implemented across `apps/web`, `apps/api`, `packages/agentic`, `packages/ai-client`, and `packages/types`.

---

## 1) Executive Summary

The codebase contains a strong **agentic library foundation** (`@flowcode/agentic`) with planner/executor/observer, typed tools, artifacts, and knowledge utilities.  
However, the **runtime path used by the app today** is primarily a streamed, event-driven simulation in `apps/api/src/services/agent-service.ts`, not the `runReActLoop()` pipeline.

In short:

- The frontend agent UX (command bar, plan card, progress overlay, streamed block creation) is wired and functional.
- The backend `/api/v1/agent/*` routes are wired and stream events.
- The core ReAct loop exists and is tested, but is not currently invoked by API routes.
- AI-powered planner/observer/refinement capabilities exist in package code, but are only partially integrated into live routes.
- There is a refinement hook on the frontend that calls `/api/v1/agent/refine`, but that route is not present in current API route registration.

---

## 2) System Topology (Current)

```mermaid
flowchart LR
  U[User] --> CB[CommandBar]
  CB --> AS[agent-store\nZustand + persist + immer]
  CB --> ARUN[POST /api/v1/agent/run]

  ARUN --> ARoute[apps/api route: agent.ts]
  ARoute --> AService[agent-service.ts\nin-memory session + EventEmitter]

  AService -->|agent:plan / step / complete| AWS[WS /api/v1/agent/stream]
  AWS --> AHook[use-agent-stream]
  AHook --> Canvas[canvas-store\naddNode/addEdge]
  AHook --> ArtifactStore[artifact-store]
  AHook --> AS

  subgraph Libraries
    Agentic[@flowcode/agentic\nrunReActLoop, planner, observer, tools, artifacts]
    AIClient[@flowcode/ai-client\nprovider router + prompts + cache]
    Types[@flowcode/types\nTool/AgentContext/WS/Artifacts contracts]
  end

  ARoute -. currently not invoking .-> Agentic
  Agentic --> AIClient
  Agentic --> Types
  ARoute --> Types
  AHook --> Types
```

---

## 3) Runtime Flow Used by the App

### 3.1 NL request and stream lifecycle

```mermaid
sequenceDiagram
  participant User
  participant Web as AppShell + CommandBar
  participant API as /api/v1/agent/run
  participant Svc as agent-service
  participant WS as /api/v1/agent/stream
  participant Hook as use-agent-stream
  participant Canvas as canvas-store

  User->>Web: Submit NL command
  Web->>Web: agentStore.startSession(goal)
  Web->>API: POST run(goal, autonomyLevel)
  API->>Svc: startSession(...)
  Svc-->>API: {sessionId, status: planning}
  API-->>Web: success response
  Web->>Web: agentStore.setSessionId(sessionId)

  Web->>WS: Open WS with sessionId
  WS->>Svc: getSession + drainBuffer
  Svc-->>WS: agent:step(plan_generation running/completed)
  Svc-->>WS: agent:plan
  WS-->>Hook: agent:plan
  Hook->>Web: setPlan(...)

  User->>Web: Approve plan
  Web->>WS: agent:approve
  WS->>Svc: approvePlan(sessionId)
  Svc-->>WS: simulated agent:step create_block/connect_ports
  WS-->>Hook: step events
  Hook->>Canvas: addNode / addEdge

  Svc-->>WS: agent:complete
  WS-->>Hook: complete
  Hook->>Web: setExecutionStatus + endSession
```

### 3.2 Frontend pieces actively participating

- `AppShell` starts sessions via `POST /api/v1/agent/run` and opens stream via `useAgentStream(sessionId)`.
- `useAgentStream` handles `agent:step`, `agent:plan`, `agent:artifact`, `agent:complete` and mutates stores.
- `agent-store` tracks session/plan/execution/autonomy state.
- `PlanApprovalCard`, `AgentProgressOverlay`, and `PipelinePreview` render this state.
- `useAgentErrors` adds timeout/failure/success toasts around execution status transitions.

---

## 4) Agentic Package Architecture (Library Layer)

### 4.1 ReAct loop contract

`packages/agentic/src/agent.ts` provides:

- `MAX_ITERATIONS = 10`
- `STEP_TIMEOUT_MS = 5000`
- `runReActLoop({ goal, tools, context })`

Loop behavior:

1. `createPlan(...)`
2. execute each step with timeout (`executeStep`)
3. observe each result (`observe`)
4. retry or fail based on observation
5. return `AgentLoopResult`

### 4.2 Planner / Observer / Executor responsibilities

```mermaid
flowchart TD
  A[runReActLoop] --> B[createPlan]
  B -->|rule match| B1[createRuleBasedPlan]
  B -->|no rule + aiProvider| B2[createAIPlan]

  A --> C[executeStep]
  C --> C1[executeToolSafe]
  C1 --> C2[input schema parse]
  C1 --> C3[tool execute]
  C1 --> C4[output schema parse]

  A --> D[observe]
  D -->|success / no ai context| D1[observeRuleBased]
  D -->|failure + aiProvider + plan| D2[observeAI]
```

Key note:

- `runReActLoop` currently calls `createPlan(goal, context, tools)` **without** an `aiProvider` argument, so in that path planning remains rule-based.
- `observe(...)` supports AI mode, but AI observation requires both `plan` and `aiProvider` arguments.

### 4.3 Tool system

`tool-registry.ts` provides global registration, lookup, clear/remove, and `executeToolSafe` with:

- input Zod validation
- output Zod validation
- error-to-`ToolResult` normalization (no throw)
- duration measurement (`durationMs`)

Representative tool behavior:

- `connect_ports`: validates node/port existence, blocks self-links, de-duplicates edge IDs via `createEdgeId`, mutates `context.graph.edges`.
- `validate_connection`: rules-first via `classifyConnectionTask`, cloud fallback.
- `create_block`: static module index → cache → AI generation, confidence scoring.
- `search_modules`: static index scoring, optional PyPI fallback.
- `knowledge_base`: CRUD façade over `KnowledgeStore`.

---

## 5) AI Routing and Prompting

There are two routing surfaces:

1. `packages/ai-client/src/router.ts` (`AI_TASK`, `AI_TIER`) used by API AI services.
2. `packages/agentic/src/router.ts` (`AI_TASK_TYPE`, `AI_TIER`) for agentic-layer task routing.

Both support rules/local/cloud concepts, but they are separate modules and not yet unified.

Prompt templates are versioned and schema-backed:

- `nl-planner.ts` + `PlannerResponseSchema`
- `nl-observer.ts` + `ObserverResponseSchema`
- `nl-refinement.ts` + `RefinementResponseSchema`

All are consistent with “prompt templates in files + Zod validation” architecture requirements.

---

## 6) Artifact and Contract Layer

`@flowcode/types` defines the cross-boundary contracts used by both app and packages:

- `AgentContext`, `Tool`, `ToolResult` (`src/tools.ts`)
- `WS_MESSAGE_TYPE` (`src/api/contracts.ts`)
- Artifact union (`AnyArtifact`) and specific artifact types (`src/artifacts.ts`)
- ID helpers (`createArtifactId`, `createEdgeId`, etc.) in `src/graph.ts`

`@flowcode/agentic` artifact creators include:

- `createPlanArtifact`
- `createValidationReport`
- `createDataShapeArtifact`
- `createCodePreviewArtifact`
- `createExecutionSummary`
- `createConfidenceScore`

Frontend currently uses at least `createExecutionSummary` directly in `useExecutionArtifacts`.

---

## 7) Knowledge System Status

Implemented in package code:

- `KnowledgeStore` interface + in-memory default store
- `feedExecutionResults` for storing output/timing/parameter patterns
- `extractPatterns(graph)` for module preference, pipeline structure, parameter defaults
- `applyPatterns(graph, patterns)` for suggestion projection

Current runtime integration status:

- Knowledge utilities exist and are tested at package level.
- There is no clear live API route wiring that executes full extract/apply flows during `/api/v1/agent/*` runtime sessions.

---

## 8) Implemented vs Integrated Matrix

| Capability                                            | Package/Code Present | Wired in Runtime Path | Notes                                                                |
| ----------------------------------------------------- | -------------------: | --------------------: | -------------------------------------------------------------------- |
| Agent command bar UX + plan card + stream overlays    |                   ✅ |                    ✅ | Driven by `agent-store` + `useAgentStream`                           |
| `/api/v1/agent/run`, `/approve`, `/cancel`, `/stream` |                   ✅ |                    ✅ | Route exists and is registered in API boot                           |
| Event streaming contract (`agent:*`)                  |                   ✅ |                    ✅ | WS events parsed and applied in web hook                             |
| `runReActLoop` execution in live API                  |                   ✅ |                    ❌ | Only referenced in tests right now                                   |
| AI planner (`createAIPlan`)                           |                   ✅ |            ⚠️ Partial | Present + tested, not used in agent route runtime flow               |
| AI observer (`observeAI`)                             |                   ✅ |            ⚠️ Partial | Requires provider + plan; not wired in live stream flow              |
| Refinement endpoint `/api/v1/agent/refine`            |                   ❌ |                    ❌ | Frontend hook calls it, route absent                                 |
| Tool registry and typed tool execution                |                   ✅ |            ⚠️ Partial | Strong package implementation, not yet central in agent-service flow |
| Knowledge extraction/application in live session loop |                   ✅ |            ⚠️ Partial | Package-level available, runtime wiring not obvious                  |

---

## 9) Critical Integration Gaps for Phase 2B Fixes

1. **Live agent path bypasses ReAct core**  
   API `agent-service` currently emits simulated steps instead of running `runReActLoop()` with real tool execution.

2. **Planner AI path not active in main loop**  
   `runReActLoop` does not currently pass `aiProvider` into `createPlan(...)`.

3. **Refinement route mismatch**  
   Web hook posts to `/api/v1/agent/refine`, but route is not implemented in `apps/api/src/routes/agent.ts`.

4. **Dual router drift risk**  
   `@flowcode/agentic/router` and `@flowcode/ai-client/router` encode overlapping concepts with different task enums.

5. **Quota middleware coverage**  
   API rate limiting is currently targeted at `/api/v1/ai/*`; `/api/v1/agent/*` path quota enforcement should be reviewed.

---

## 10) Recommended Fix Order (Phase 2B Stabilization)

```mermaid
flowchart TD
  A[1. Wire real agent execution in API service] --> B[2. Inject AIProvider into createPlan/observe path]
  B --> C[3. Implement /api/v1/agent/refine route]
  C --> D[4. Unify or bridge ai-client and agentic routers]
  D --> E[5. Add quota checks for /api/v1/agent/*]
  E --> F[6. Emit plan/validation/data-shape artifacts in live loop]
  F --> G[7. Expand integration tests for end-to-end NL/refinement]
```

---

## 11) Primary Files Reviewed

### Frontend

- `apps/web/src/components/layout/AppShell.tsx`
- `apps/web/src/hooks/use-agent-stream.ts`
- `apps/web/src/hooks/use-pipeline-refinement.ts`
- `apps/web/src/hooks/use-agent-errors.ts`
- `apps/web/src/stores/agent-store.ts`

### API

- `apps/api/src/index.ts`
- `apps/api/src/routes/agent.ts`
- `apps/api/src/services/agent-service.ts`
- `apps/api/src/services/ai-service.ts`

### Agentic package

- `packages/agentic/src/agent.ts`
- `packages/agentic/src/planner.ts`
- `packages/agentic/src/executor.ts`
- `packages/agentic/src/observer.ts`
- `packages/agentic/src/tools/*`
- `packages/agentic/src/knowledge/*`
- `packages/agentic/src/artifacts/*`

### Shared contracts + AI prompts

- `packages/types/src/tools.ts`
- `packages/types/src/artifacts.ts`
- `packages/types/src/api/contracts.ts`
- `packages/types/src/ai/provider.ts`
- `packages/ai-client/src/router.ts`
- `packages/ai-client/src/prompts/nl-planner.ts`
- `packages/ai-client/src/prompts/nl-observer.ts`
- `packages/ai-client/src/prompts/nl-refinement.ts`

---

## 12) Notes on Existing Docs vs Current Code

Some existing Phase 2B progress docs report end-to-end completion. Current runtime code indicates partial integration in key paths (notably ReAct loop runtime invocation and refine route availability). This document should be treated as the **as-implemented baseline** for upcoming fix work on this branch.
