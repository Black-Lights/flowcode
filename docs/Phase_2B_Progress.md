# FlowCode — Phase 2B: Agentic NL Pipeline Builder — Progress

**Branch:** `feat/phase-2b-nl-pipeline-builder`
**Started:** —
**Completed:** —

---

## Overall Status

| Metric             | Value   |
| ------------------ | ------- |
| Tasks Completed    | 0 / 22  |
| Tests Added        | 0       |
| Cumulative Tests   | 712     |
| Build Status       | ✅ pass |
| Lint Status        | ✅ pass |
| Gate Checks Passed | 0 / 3   |

---

## Week 19: Agentic Infrastructure & Command Bar

| Task | Description                     | Guide Section | Status         | Date |
| ---- | ------------------------------- | ------------- | -------------- | ---- |
| 19.1 | Implement 5 stub tools          | §2 Task 19.1  | ⬜ not started | —    |
| 19.2 | NL prompt templates             | §2 Task 19.2  | ⬜ not started | —    |
| 19.3 | Upgrade planner to AI-powered   | §2 Task 19.3  | ⬜ not started | —    |
| 19.4 | Upgrade observer to AI semantic | §2 Task 19.4  | ⬜ not started | —    |
| 19.5 | Implement AI tier router        | §2 Task 19.5  | ⬜ not started | —    |
| 19.6 | Create agent store (Zustand)    | §2 Task 19.6  | ⬜ not started | —    |
| 19.7 | Build command bar UI            | §2 Task 19.7  | ⬜ not started | —    |
| 19.8 | Agent WebSocket route           | §2 Task 19.8  | ⬜ not started | —    |
| 19.9 | Week 19 gate check              | §2 Task 19.9  | ⬜ not started | —    |

### Week 19 Gate Check

- [ ] `pnpm build` — all workspaces build
- [ ] `pnpm test` — 760+ tests passing (50+ new)
- [ ] `pnpm lint` — 0 errors
- [ ] All 12 agentic tools implemented (no more stubs)
- [ ] AI planner converts NL text to valid `AgentPlan`
- [ ] Command bar opens on `Ctrl+K`, accepts text input
- [ ] Agent store manages session state
- [ ] Agent WebSocket route streams events

---

## Week 20: NL-to-Pipeline Engine & Streaming Execution

| Task | Description                                | Guide Section | Status         | Date |
| ---- | ------------------------------------------ | ------------- | -------------- | ---- |
| 20.1 | Plan approval card (Approve/Modify/Cancel) | §3 Task 20.1  | ⬜ not started | —    |
| 20.2 | Streaming pipeline materialization         | §3 Task 20.2  | ⬜ not started | —    |
| 20.3 | Preview & confirm final state              | §3 Task 20.3  | ⬜ not started | —    |
| 20.4 | Workspace file matching in planner         | §3 Task 20.4  | ⬜ not started | —    |
| 20.5 | End-to-end integration tests               | §3 Task 20.5  | ⬜ not started | —    |
| 20.6 | Week 20 gate check                         | §3 Task 20.6  | ⬜ not started | —    |

### Week 20 Gate Check

- [ ] `pnpm build` — all workspaces build
- [ ] `pnpm test` — 800+ tests passing (40+ new this week)
- [ ] `pnpm lint` — 0 errors
- [ ] NL text → plan → approve → blocks appear on canvas
- [ ] Plan approval card shows steps, cost, action buttons
- [ ] Blocks materialize during streaming execution
- [ ] Workspace files matched in NL descriptions
- [ ] Preview/confirm flow works after completion

---

## Week 21: Refinement, Knowledge Base & Autonomy

| Task | Description                           | Guide Section | Status         | Date |
| ---- | ------------------------------------- | ------------- | -------------- | ---- |
| 21.1 | Follow-up agentic refinement commands | §4 Task 21.1  | ⬜ not started | —    |
| 21.2 | Knowledge base implementation         | §4 Task 21.2  | ⬜ not started | —    |
| 21.3 | Context-aware suggestions             | §4 Task 21.3  | ⬜ not started | —    |
| 21.4 | Prompt template library               | §4 Task 21.4  | ⬜ not started | —    |
| 21.5 | Autonomy settings panel               | §4 Task 21.5  | ⬜ not started | —    |
| 21.6 | Polish & error handling               | §4 Task 21.6  | ⬜ not started | —    |
| 21.7 | Week 21 gate check                    | §4 Task 21.7  | ⬜ not started | —    |

### Week 21 Gate Check

- [ ] `pnpm build` — all workspaces build
- [ ] `pnpm test` — 850+ tests passing (50+ new this week)
- [ ] `pnpm lint` — 0 errors
- [ ] Follow-up refinement commands modify existing pipeline
- [ ] Knowledge base stores and applies user patterns
- [ ] Autonomy settings panel works, affects agent behavior
- [ ] Workflow templates shown in command bar
- [ ] Context-aware suggestions appear after generation
- [ ] All error paths handled gracefully

---

## Success Criteria

| #   | Criterion                                                                    | Met? |
| --- | ---------------------------------------------------------------------------- | ---- |
| S1  | Type "Load CSV, train random forest, evaluate" → see plan appear             | [ ]  |
| S2  | Approve plan → watch 5 blocks materialize on canvas with connections         | [ ]  |
| S3  | Confidence scores on each AI-generated block                                 | [ ]  |
| S4  | Click Run → pipeline works first try                                         | [ ]  |
| S5  | Type "Replace random forest with XGBoost" → agent modifies pipeline in-place | [ ]  |
| S6  | Knowledge base remembers user prefers XGBoost → suggests it next time        | [ ]  |
| S7  | Workspace files auto-referenced: "load my iris data" matches `iris.csv`      | [ ]  |
| S8  | QuotaBar updates with each NL operation (3 credits for Standard)             | [ ]  |
| S9  | Autonomy setting "Full Auto" skips plan approval                             | [ ]  |
| S10 | Autonomy setting "Step-by-Step" pauses after each tool execution             | [ ]  |
| S11 | Context-aware suggestions appear after pipeline generation                   | [ ]  |
| S12 | Workflow templates shown in command bar for quick start                      | [ ]  |
| S13 | Cancel during execution → clean rollback                                     | [ ]  |
| S14 | 140+ new tests passing (850+ cumulative)                                     | [ ]  |
| S15 | `pnpm build && pnpm lint && pnpm test` green                                 | [ ]  |

---

## Deliverables Checklist

- [ ] D1 — 5 stub tools implemented (connect, disconnect, remove, update, search)
- [ ] D2 — 3 NL prompt templates (planner, observer, refinement)
- [ ] D3 — AI-powered planner (hybrid: rules + AI)
- [ ] D4 — AI-powered observer (hybrid: rules + AI)
- [ ] D5 — AI tier router implemented
- [ ] D6 — Agent store (`agent-store.ts`)
- [ ] D7 — Command bar UI + `Ctrl+K` shortcut
- [ ] D8 — Agent WebSocket route (stream + approve/cancel)
- [ ] D9 — Plan approval card (Approve/Modify/Cancel)
- [ ] D10 — Streaming pipeline materialization
- [ ] D11 — Preview/confirm final state flow
- [ ] D12 — Workspace file matching in planner
- [ ] D13 — End-to-end integration tests
- [ ] D14 — Follow-up refinement commands
- [ ] D15 — Knowledge base implementation (PostgreSQL + in-memory)
- [ ] D16 — Pattern extractor + pattern applier
- [ ] D17 — `knowledge_base` tool working
- [ ] D18 — Context-aware suggestions
- [ ] D19 — Prompt template library (6+ templates)
- [ ] D20 — Autonomy settings panel
- [ ] D21 — Error handling polish
- [ ] D22 — 140+ new tests (850+ cumulative)

---

## Notes & Decisions Log

| Date | Decision / Note |
| ---- | --------------- |
| —    | —               |
