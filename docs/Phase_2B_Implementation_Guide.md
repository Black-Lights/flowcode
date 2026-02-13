# FlowCode — Phase 2B: Agentic NL Pipeline Builder — Implementation Guide

### The Complete Step-by-Step Blueprint for Weeks 19–21

**Version 2.1 — February 2026**

---

## WHY THIS DOCUMENT EXISTS

Phase 2B transforms FlowCode from a visual builder where users manually drag blocks into an **AI-powered pipeline generator** where users type natural language and watch pipelines materialize on the canvas. This is the "magic" phase — the reason FlowCode exists.

After Phase 2A, FlowCode has real authentication, quota enforcement, BYOK support, workspace files, and a credit-based billing model. The infrastructure is ready for heavy AI usage. Phase 2B builds the NL pipeline builder on top of all of this.

The agentic infrastructure already exists from Phase 1B — a ReAct loop, tool registry, planner, executor, observer, 7 working tools, 6 artifact types, and a knowledge base skeleton. Phase 2B upgrades these from rule-based stubs into an AI-powered agentic system.

This document turns the high-level Phase 2B description (Dev Pipeline §11), the existing agentic codebase, and the Phase 2A infrastructure into **exact, actionable tasks** with file paths, code patterns, acceptance criteria, and the order they must be done in.

**Companion documents:**

- `Phase_2B_Context.md` — scope overview, placeholder inventory, architecture decisions
- `Phase_2B_Progress.md` — task-by-task progress tracker
- `FlowCode_Dev_Pipeline_V2.1_Agentic_v2.md` — master pipeline doc (§11 for Phase 2B)
- `FlowCode_Coding_Standards.md` — coding conventions that apply to all code

---

## TABLE OF CONTENTS

1. [Prerequisites & Starting State](#1-prerequisites--starting-state)
2. [Week 19: Agentic Infrastructure & Command Bar](#2-week-19-agentic-infrastructure--command-bar)
3. [Week 20: NL-to-Pipeline Engine & Streaming Execution](#3-week-20-nl-to-pipeline-engine--streaming-execution)
4. [Week 21: Refinement, Knowledge Base & Autonomy](#4-week-21-refinement-knowledge-base--autonomy)
5. [Phase 2B Deliverables Checklist](#5-phase-2b-deliverables-checklist)
6. [Phase 2B Success Metrics](#6-phase-2b-success-metrics)
7. [What Happens After Phase 2B](#7-what-happens-after-phase-2b)

---

## 1. Prerequisites & Starting State

### 1.1 Where Phase 2A Left Off

**Branch:** `feat/phase-2b-nl-pipeline-builder` (create from current `feat/phase-2a-auth-workspace`)
**Build status:** Green — `pnpm build`, `pnpm lint`, `pnpm test` all pass

**What exists and works (from Phases 0 → 2A):**

| Component                   | Location                           | Status                                                                            |
| --------------------------- | ---------------------------------- | --------------------------------------------------------------------------------- |
| **Canvas + Blocks**         | `apps/web/src/components/canvas/`  | 25+ components, drag-drop, expand/collapse, confidence badges, execution status   |
| **Graph Engine**            | `packages/graph-engine/src/`       | 11 functions: validate, traverse, compile, topological sort, cycle detection      |
| **AI Client**               | `packages/ai-client/src/`          | Claude provider, model router, response cache, 3 prompt templates                 |
| **Agentic Layer**           | `packages/agentic/src/`            | ReAct loop, planner/executor/observer, tool registry, 7 real tools + 5 stubs      |
| **Code-Gen**                | `packages/code-gen/src/`           | Full transpiler, imports resolver, naming strategy — graph-to-Python              |
| **Artifact System**         | `artifact-store.ts` + UI + 6 types | Full CRUD, validation reports, confidence scores, code preview, execution summary |
| **Auth System**             | Better Auth + middleware           | GitHub/Google OAuth, sessions, auth guard, protected routes                       |
| **Quota System**            | Credit-based + BullMQ              | Per-user credits, BYOK bypass, rate limiter, priority queues                      |
| **Workspace Files**         | S3/MinIO + file browser            | Upload, download, preview, Data Source block, Docker mounting                     |
| **Execution**               | Docker sandbox + WebSocket         | Real-time streaming, console panel, 3 run modes                                   |
| **Stores (9)**              | `apps/web/src/stores/`             | canvas, history, project, ui, artifact, quota, execution, auth, workspace         |
| **API Routes (22+)**        | `apps/api/src/routes/`             | health, AI, auth, quota, api-keys, files, PyPI, code-gen, execution               |
| **Types**                   | `packages/types/src/`              | Graph, artifacts, AI provider, tools, errors, auth, files, quota, WebSocket       |
| **Per-project Persistence** | `project-store.ts`                 | .fc files save/restore execution output, artifacts, canvas state                  |

### 1.2 What Exists as Phase 2B Placeholders (to implement now)

| Stub / Gap                         | Location                                                | Phase 2B Action                                             |
| ---------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------- |
| Rule-based planner                 | `packages/agentic/src/planner.ts`                       | Upgrade to AI-powered NL→plan conversion                    |
| Rule-based observer                | `packages/agentic/src/observer.ts`                      | Upgrade to AI semantic observation                          |
| Tier router stub                   | `packages/agentic/src/router.ts`                        | Implement rules→local→cloud routing                         |
| `connect_ports` tool               | `packages/agentic/src/tools/connect-ports.ts`           | Implement: create edge in graph context                     |
| `disconnect_ports` tool            | `packages/agentic/src/tools/disconnect-ports.ts`        | Implement: remove edge from graph                           |
| `remove_block` tool                | `packages/agentic/src/tools/remove-block.ts`            | Implement: remove node + connected edges                    |
| `update_parameters` tool           | `packages/agentic/src/tools/update-parameters.ts`       | Implement: update block parameters                          |
| `search_modules` tool              | `packages/agentic/src/tools/search-modules.ts`          | Implement: search module index + PyPI                       |
| `knowledge_base` tool              | `packages/agentic/src/tools/knowledge-base.ts`          | Implement: query/store user patterns                        |
| Knowledge store factory            | `packages/agentic/src/knowledge/knowledge-store.ts`     | Replace stub with PostgreSQL/in-memory adapter              |
| Pattern extractor                  | `packages/agentic/src/knowledge/pattern-extractor.ts`   | Implement: extract reusable patterns from executions        |
| Pattern applier                    | `packages/agentic/src/knowledge/pattern-applier.ts`     | Implement: apply learned patterns to new plans              |
| Ctrl+K placeholder                 | `apps/web/src/hooks/use-keyboard-shortcuts.ts` line 101 | Wire to command bar UI                                      |
| No command bar UI                  | N/A                                                     | Build floating command bar component                        |
| No agent store                     | N/A                                                     | Create `agent-store.ts` for NL session state                |
| No plan approval UI                | N/A                                                     | Build plan artifact card with Approve/Modify/Cancel         |
| No streaming agent UI              | N/A                                                     | Build real-time pipeline materialization with step tracking |
| No autonomy settings               | N/A                                                     | Build autonomy level selector in settings                   |
| No NL prompt templates             | `packages/ai-client/src/prompts/`                       | Create planner, observer, refinement prompt templates       |
| Agent WS messages typed but unused | `packages/types/src/api/contracts.ts`                   | Wire `AGENT_STEP/ARTIFACT/COMPLETE` to real WebSocket flow  |

### 1.3 Phase 2B Scope (from Dev Pipeline §11)

**Pipeline Doc Tasks 92–102**, organized into 3 weekly sprints:

| Week | Focus                                       | Pipeline Tasks                |
| ---- | ------------------------------------------- | ----------------------------- |
| 19   | Agentic Infrastructure & Command Bar        | 92, 93 (partial)              |
| 20   | NL-to-Pipeline Engine & Streaming Execution | 93 (complete), 94, 95, 96, 98 |
| 21   | Refinement, Knowledge Base & Autonomy       | 97, 99, 100, 101, 102         |

### 1.4 Dependencies Graph

```
Week 19 (infrastructure + command bar):
  Implement 5 stub tools ──→ agent can build full pipelines
  NL prompt templates ──→ AI planner + AI observer
  agent-store (Zustand) ──→ command bar + streaming UI
  Command bar UI ──→ Ctrl+K shortcut wiring
  AI planner upgrade ──→ NL→plan conversion
  Agent WebSocket route ──→ streaming agent execution

Week 20 (NL→pipeline engine):
  AI planner ──→ plan artifact creation ──→ plan approval UI
  Plan approval ──→ streaming execution
  Streaming execution ──→ real-time block materialization on canvas
  Workspace file matching ──→ NL references user's data files

Week 21 (refinement + knowledge + autonomy):
  Follow-up commands ──→ modify existing pipeline (not rebuild)
  Pattern extractor ──→ knowledge base population
  Pattern applier ──→ planner consults knowledge base
  Autonomy settings UI ──→ agent behavior configuration
  Prompt template library ──→ common workflow suggestions
```

### 1.5 Architecture Locked Decisions (Do NOT Change)

From Phase 0 ADRs + ADR-011:

| ADR     | Decision               | Phase 2B Constraint                                                       |
| ------- | ---------------------- | ------------------------------------------------------------------------- |
| ADR-001 | React Flow for canvas  | Blocks added via `addNode` in canvas-store, agent doesn't touch DOM       |
| ADR-003 | Zustand for state      | New `agent-store.ts` uses Zustand + immer, one store per domain           |
| ADR-005 | AIProvider abstraction | NL planner calls AI through AIProvider interface, never Claude directly   |
| ADR-006 | ReAct loop             | All complex AI operations use reason→plan→act→observe→iterate             |
| ADR-007 | Artifact system        | Every significant agent operation produces a verification artifact        |
| ADR-008 | nanoid(10) for IDs     | All new entity IDs (plans, steps, sessions) use `nanoid(10)`              |
| ADR-010 | Quota tiers            | NL pipeline = Standard (3 credits), heavy operations = Heavy (10 credits) |
| ADR-011 | BullMQ                 | NL builder requests go through the AI request queue with priority         |

### 1.6 Browser-Safe Import Rules (Critical)

These rules from Phase 1B/2A still apply:

- `@flowcode/agentic` — **server-only** package. Never import directly in browser code.
- Agent artifact factories (`createPlan`, `createValidationReport`, etc.) — exported from `@flowcode/agentic` but browser uses them via API responses, not direct import.
- Exception: `confidence-colors.ts` in `apps/web/src/lib/` mirrors agentic color logic for browser use.
- NL request flows: Frontend sends NL text via API → Backend runs agentic loop → Streams results via WebSocket → Frontend renders.

### 1.7 Credit Cost Model for Phase 2B Operations

| Operation                | Credit Category | Credits | Notes                                  |
| ------------------------ | --------------- | ------- | -------------------------------------- |
| NL pipeline generation   | Standard        | 3       | Planner + execution + verification     |
| Pipeline refinement      | Standard        | 3       | Modify existing pipeline via NL        |
| Knowledge base query     | Light           | 1       | Pattern lookup for planner suggestions |
| Complex multi-step build | Heavy           | 10      | 10+ blocks, multiple refinement passes |
| Plan generation only     | Light           | 1       | Show plan without executing            |
| Context-aware suggestion | Light           | 1       | Post-generation recommendations        |

---

## 2. Week 19: Agentic Infrastructure & Command Bar

**Goal:** Implement the 5 stub tools so the agent can actually build pipelines, upgrade the planner from rule-based to AI-powered, create the agent Zustand store, build the command bar UI, and set up the agent WebSocket route for streaming. After this week, the backend can accept NL text and produce a plan.

### Task 19.1: Implement Stub Tools (5 tools)

**Why:** The ReAct loop can reason and plan, but currently only 7 of 12 tools actually work. The 5 stubs (`connect_ports`, `disconnect_ports`, `remove_block`, `update_parameters`, `search_modules`) all throw `"Not implemented"`. The NL builder needs all 5 to build complete pipelines.

**Files to modify:**

| File                                              | Current | Target                                              |
| ------------------------------------------------- | ------- | --------------------------------------------------- |
| `packages/agentic/src/tools/connect-ports.ts`     | Stub    | Validate + create edge via context graph operations |
| `packages/agentic/src/tools/disconnect-ports.ts`  | Stub    | Find + remove edge via context graph operations     |
| `packages/agentic/src/tools/remove-block.ts`      | Stub    | Remove node + all connected edges                   |
| `packages/agentic/src/tools/update-parameters.ts` | Stub    | Update block parameters via context                 |
| `packages/agentic/src/tools/search-modules.ts`    | Stub    | Search static module index + PyPI proxy             |

**Implementation pattern (all tools follow this):**

```typescript
// Example: connect-ports.ts
export const connectPortsTool: Tool = {
  name: 'connect_ports',
  description: 'Creates an edge between two port handles on the graph.',
  inputSchema,
  outputSchema,
  async execute(input: unknown, context: AgentContext): Promise<unknown> {
    const parsed = inputSchema.parse(input);
    const { sourceNodeId, sourcePortId, targetNodeId, targetPortId } = parsed;

    // 1. Validate nodes exist in context graph
    // 2. Validate ports exist on respective nodes
    // 3. Check for existing connection (prevent duplicates)
    // 4. Create edge with nanoid(10)
    // 5. Add to context graph
    // 6. Return { edgeId, success: true }
  },
};
```

**Key constraint:** Tools operate on the `AgentContext` graph representation, not on React Flow directly. The frontend reads the agent's output and applies it to canvas-store.

**Tests to write:** `connect-ports.test.ts` (6+), `disconnect-ports.test.ts` (4+), `remove-block.test.ts` (5+), `update-parameters.test.ts` (5+), `search-modules.test.ts` (6+) — **26+ new tests**

**Acceptance criteria:**

- [ ] All 5 tools execute without throwing "Not implemented"
- [ ] Each tool validates input against its Zod schema
- [ ] Each tool returns output matching its output schema
- [ ] Error cases handled: missing node, missing port, duplicate edge, invalid params
- [ ] Tests pass for all 5 tools

---

### Task 19.2: NL Prompt Templates

**Why:** The AI planner needs structured prompts to convert natural language into step-by-step plans. The observer needs prompts to semantically evaluate tool results. These MUST be versioned template files per coding standards — never inline.

**Files to create:**

| File                                              | Purpose                                                 |
| ------------------------------------------------- | ------------------------------------------------------- |
| `packages/ai-client/src/prompts/nl-planner.ts`    | NL text → AgentPlan with tool steps                     |
| `packages/ai-client/src/prompts/nl-observer.ts`   | ToolResult → semantic success/failure evaluation        |
| `packages/ai-client/src/prompts/nl-refinement.ts` | Follow-up NL command → patch plan for existing pipeline |

**Prompt structure (nl-planner.ts):**

```typescript
export const NL_PLANNER_PROMPT = {
  version: '1.0.0',
  name: 'nl-planner',
  systemMessage: `You are FlowCode's pipeline architect. Given a natural language description,
produce a step-by-step plan using the available tools. Each step MUST use exactly one tool
from the available tool list.

Available tools: {toolList}
User's workspace files: {workspaceFiles}
User's known patterns: {knowledgePatterns}

Output JSON matching this schema:
{
  "goal": "original user request",
  "reasoning": "why this plan achieves the goal",
  "steps": [
    {
      "toolName": "create_block",
      "input": { "moduleName": "pandas.read_csv" },
      "description": "Load the dataset"
    }
  ],
  "estimatedCredits": 3,
  "estimatedBlocks": 5,
  "estimatedConnections": 4
}`,
  userTemplate: '{userInput}',
} as const;
```

**Acceptance criteria:**

- [ ] 3 prompt template files created in `packages/ai-client/src/prompts/`
- [ ] Each has `version`, `name`, `systemMessage`, `userTemplate`
- [ ] Zod schema for AI response validation (plan structure)
- [ ] Templates exported from `packages/ai-client/src/prompts/index.ts`

---

### Task 19.3: Upgrade Planner to AI-Powered

**Why:** The current planner in `packages/agentic/src/planner.ts` is pure string matching — it only handles "generate block", "validate connection", and "fix". The NL builder needs the planner to understand arbitrary natural language and decompose it into multi-step tool plans.

**File to modify:** `packages/agentic/src/planner.ts`

**Current state:** 105 lines, rule-based `createPlan()` with 3 patterns.

**Target state:** Hybrid planner — rule-based for known patterns (fast, no AI cost), AI-powered for complex/novel requests.

**Implementation:**

```typescript
/**
 * Creates an execution plan for a given goal.
 *
 * Routing:
 * 1. Check rule-based patterns first (instant, 0 credits)
 * 2. If no rule matches, use AI planner (Standard, 3 credits)
 *
 * The AI planner sends the goal + available tools + workspace context
 * to the AIProvider, which returns a structured plan validated against
 * the PlanResponseSchema.
 */
export const createPlan = async (
  goal: string,
  context: AgentContext,
  availableTools: Tool[],
  aiProvider?: AIProvider,
): Promise<AgentPlan> => {
  // 1. Try rule-based patterns (existing logic)
  const rulePlan = createRuleBasedPlan(goal, context, availableTools);
  if (rulePlan.steps.length > 0) return rulePlan;

  // 2. Fall back to AI planner
  if (!aiProvider) {
    return rulePlan; // No AI available, return empty plan
  }

  return createAIPlan(goal, context, availableTools, aiProvider);
};
```

**Key changes:**

- Extract existing rule-based logic into `createRuleBasedPlan()` (preserve existing behavior)
- Add `createAIPlan()` that calls AIProvider with the NL planner prompt
- Validate AI response against `PlanResponseSchema` (Zod)
- `AIProvider` parameter is optional — graceful fallback to rules if unavailable
- Plan includes `estimatedCredits`, `estimatedBlocks`, `estimatedConnections` for the approval UI

**Tests to update:** `planner.test.ts` — add 8+ tests for AI path, keep existing rule-based tests.

**Acceptance criteria:**

- [ ] Existing rule-based tests still pass (backward compatible)
- [ ] AI planner produces valid `AgentPlan` from NL input
- [ ] AI response validated against Zod schema
- [ ] Fallback to rule-based if no AI provider
- [ ] Plan includes cost estimates

---

### Task 19.4: Upgrade Observer to AI Semantic Evaluation

**Why:** The current observer in `packages/agentic/src/observer.ts` classifies errors as `transient` or `permanent` based on simple string matching. For the NL builder, the observer needs to semantically evaluate whether a step's output actually achieves the plan's intent.

**File to modify:** `packages/agentic/src/observer.ts`

**Implementation:** Same hybrid pattern as planner — rule-based for simple cases, AI for semantic evaluation.

**Tests to update:** `observer.test.ts` — add 6+ tests for AI observation path.

**Acceptance criteria:**

- [ ] Existing rule-based tests still pass
- [ ] AI observer can evaluate semantic success/failure
- [ ] Observer suggests recovery actions when appropriate
- [ ] Fallback to rule-based if no AI provider

---

### Task 19.5: Implement AI Tier Router

**Why:** `packages/agentic/src/router.ts` currently throws `"Not implemented"`. The NL builder needs intelligent routing: simple tasks go to rules engine (free, instant), medium tasks go to local AI (cheap, fast), complex tasks go to cloud AI (accurate, costs credits).

**File to modify:** `packages/agentic/src/router.ts`

**Implementation:**

```typescript
export const selectTier = (task: AITask, context: RouterContext): AITier => {
  // Tier 1: Rules engine — known patterns, type checking, validation
  if (isRuleBasedTask(task)) return 'rules';

  // Tier 2: Local model — if available and task is medium complexity
  if (context.localModelAvailable && isMediumComplexity(task)) return 'local';

  // Tier 3: Cloud API — complex tasks, NL understanding, code generation
  return 'cloud';
};
```

**Acceptance criteria:**

- [ ] Router no longer throws "Not implemented"
- [ ] Simple tasks route to rules tier
- [ ] Complex NL tasks route to cloud tier
- [ ] Local tier used when available

---

### Task 19.6: Create Agent Store (Zustand)

**Why:** The NL pipeline builder needs frontend state management for: current NL session, plan approval state, streaming execution progress, step completion tracking, and autonomy settings. This is a new domain → new store per conventions.

**File to create:** `apps/web/src/stores/agent-store.ts`

**State shape:**

```typescript
interface AgentState {
  // Session
  readonly sessionId: string | null;
  readonly isActive: boolean;
  readonly goal: string;

  // Plan
  readonly plan: AgentPlan | null;
  readonly planStatus:
    | 'none'
    | 'generating'
    | 'pending-approval'
    | 'approved'
    | 'rejected'
    | 'modified';

  // Execution
  readonly executionStatus: 'idle' | 'running' | 'paused' | 'completed' | 'failed';
  readonly completedSteps: ReadonlyArray<string>; // step IDs
  readonly currentStepId: string | null;
  readonly streamedBlocks: ReadonlyArray<string>; // node IDs as they appear

  // Autonomy
  readonly autonomyLevel: AutonomyLevel;

  // History
  readonly commandHistory: ReadonlyArray<{ goal: string; timestamp: string }>;
}

interface AgentActions {
  // Session
  startSession: (goal: string) => void;
  endSession: () => void;

  // Plan
  setPlan: (plan: AgentPlan) => void;
  setPlanStatus: (status: AgentState['planStatus']) => void;
  approvePlan: () => void;
  rejectPlan: () => void;

  // Execution
  setExecutionStatus: (status: AgentState['executionStatus']) => void;
  completeStep: (stepId: string) => void;
  addStreamedBlock: (nodeId: string) => void;

  // Autonomy
  setAutonomyLevel: (level: AutonomyLevel) => void;

  // Reset
  reset: () => void;
}
```

**Autonomy levels:**

```typescript
const AUTONOMY_LEVELS = {
  FULL_AUTO: 'full-auto',
  REVIEW_PLAN: 'review-plan',
  STEP_BY_STEP: 'step-by-step',
  MANUAL_WITH_SUGGESTIONS: 'manual-with-suggestions',
} as const;

type AutonomyLevel = (typeof AUTONOMY_LEVELS)[keyof typeof AUTONOMY_LEVELS];
```

**Tests:** 10+ tests for state transitions, plan approval flow, step completion tracking.

**Acceptance criteria:**

- [ ] Store created with Zustand + immer middleware
- [ ] All state transitions work correctly
- [ ] Plan approval flow: none → generating → pending-approval → approved/rejected
- [ ] Execution flow: idle → running → completed/failed
- [ ] Autonomy level persists (consider localStorage)
- [ ] `reset()` clears all session state

---

### Task 19.7: Build Command Bar UI

**Why:** The command bar is the primary input for the NL pipeline builder. It's a floating input triggered by `Ctrl+K` or a prominent button, with chat-like history of previous commands.

**Files to create:**

| File                                               | Purpose                                             |
| -------------------------------------------------- | --------------------------------------------------- |
| `apps/web/src/components/agent/CommandBar.tsx`     | Main command bar component — floating input overlay |
| `apps/web/src/components/agent/CommandHistory.tsx` | Previous NL commands and their outcomes             |
| `apps/web/src/components/agent/AgentButton.tsx`    | Prominent "AI Build" button in toolbar              |

**Component structure (CommandBar.tsx):**

```typescript
interface CommandBarProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onSubmit: (input: string) => void;
}

export const CommandBar: React.FC<CommandBarProps> = ({ isOpen, onClose, onSubmit }) => {
  // Hooks first
  const commandHistory = useAgentStore((s) => s.commandHistory);
  const [input, setInput] = useState('');

  // Callbacks
  const handleSubmit = useCallback(() => { ... }, [input, onSubmit]);
  const handleKeyDown = useCallback((e: KeyboardEvent) => { ... }, [handleSubmit, onClose]);

  // Render: floating overlay with input, history, suggestions
};
```

**UX details:**

- Opens as floating overlay centered above canvas (like VS Code command palette)
- Input field with placeholder: "Describe a pipeline to build..."
- Shows last 5 commands below input
- Submits on Enter, closes on Escape
- While agent is running, shows progress inline

**File to modify:** `apps/web/src/hooks/use-keyboard-shortcuts.ts` — wire `Ctrl+K` to open command bar.

**Tests:** 6+ component tests (render, submit, keyboard nav, history).

**Acceptance criteria:**

- [ ] Command bar opens on `Ctrl+K`
- [ ] Command bar opens on "AI Build" button click
- [ ] Input submits on Enter
- [ ] Closes on Escape
- [ ] Shows command history
- [ ] Passed NL text to parent handler

---

### Task 19.8: Agent WebSocket Route

**Why:** The NL builder needs to stream progress to the frontend in real-time — plan generation, step completion, block creation events. The WebSocket message types (`AGENT_STEP`, `AGENT_ARTIFACT`, `AGENT_COMPLETE`) already exist in types but aren't wired to any route.

**File to create:** `apps/api/src/routes/agent.ts`

**Implementation:**

```typescript
// POST /api/v1/agent/run — Start an agent session
// Accepts: { goal: string, autonomyLevel: string, graphSnapshot: FlowGraph }
// Returns: { sessionId: string }: Agent session started

// WS /api/v1/agent/stream — WebSocket for agent progress
// Sends: AGENT_STEP, AGENT_ARTIFACT, AGENT_COMPLETE messages
// Receives: AGENT_APPROVE (plan approval), AGENT_CANCEL (abort)
```

**Messages streamed to client:**

| Message Type     | Payload                                      | When                           |
| ---------------- | -------------------------------------------- | ------------------------------ |
| `agent:step`     | `{ stepId, toolName, status, output }`       | Each tool execution            |
| `agent:artifact` | `{ artifactId, type, data }`                 | Plan artifact created, updated |
| `agent:complete` | `{ success, iterations, artifacts, error? }` | Loop finished                  |

**Messages received from client:**

| Message Type    | Payload                       | When                   |
| --------------- | ----------------------------- | ---------------------- |
| `agent:approve` | `{ sessionId }`               | User approves plan     |
| `agent:modify`  | `{ sessionId, modifiedPlan }` | User modifies plan     |
| `agent:cancel`  | `{ sessionId }`               | User cancels operation |

**File to modify:** `apps/api/src/index.ts` — register agent routes.

**Tests:** 8+ tests for route handling, WebSocket message serialization.

**Acceptance criteria:**

- [ ] POST `/api/v1/agent/run` starts a session
- [ ] WebSocket `/api/v1/agent/stream` streams events
- [ ] Plan approval pauses execution until user approves
- [ ] Cancel aborts the running agent
- [ ] All messages validated against Zod schemas
- [ ] BullMQ integration for queuing NL requests

---

### Task 19.9: Week 19 Gate Check

**Gate criteria (ALL must pass):**

- [ ] `pnpm build` — all workspaces build
- [ ] `pnpm test` — 760+ tests passing (50+ new)
- [ ] `pnpm lint` — 0 errors
- [ ] All 12 agentic tools implemented (no more stubs except `knowledge_base` if deferred)
- [ ] AI planner converts NL text to valid `AgentPlan`
- [ ] Command bar opens on `Ctrl+K`, accepts text input
- [ ] Agent store manages session state
- [ ] Agent WebSocket route streams events

---

## 3. Week 20: NL-to-Pipeline Engine & Streaming Execution

**Goal:** Wire the planner, tools, and streaming together into an end-to-end flow. User types NL → sees plan artifact → approves → watches blocks materialize on canvas one by one. This is the core "magic" experience.

### Task 20.1: Plan Artifact Card with Approval Flow

**Why:** When the AI planner generates a plan, it must be shown to the user as an interactive artifact card with Approve, Modify, and Cancel actions. The user should see exactly what the AI intends to build before it starts.

**Files to create:**

| File                                                 | Purpose                                               |
| ---------------------------------------------------- | ----------------------------------------------------- |
| `apps/web/src/components/agent/PlanApprovalCard.tsx` | Interactive plan artifact display with action buttons |
| `apps/web/src/components/agent/PlanStepList.tsx`     | Step-by-step list with icons and descriptions         |

**Component (PlanApprovalCard.tsx):**

```
┌─────────────────────────────────────────────┐
│  PLAN: Sentiment Analysis Pipeline          │
│  ─────────────────────────────────────────  │
│  1. ☐ Load IMDB dataset (pandas.read_csv)   │
│  2. ☐ Clean text (custom: lowercase, HTML)  │
│  3. ☐ TF-IDF vectorizer (sklearn)           │
│  4. ☐ Train/test split (80/20)              │
│  5. ☐ Logistic Regression (sklearn)         │
│  6. ☐ Evaluate: F1 + confusion matrix       │
│  ─────────────────────────────────────────  │
│  Estimated: 6 blocks, 5 connections          │
│  Cost: 3 credits (Standard)                  │
│  ─────────────────────────────────────────  │
│  [Approve & Build]  [Modify Plan]  [Cancel]  │
└─────────────────────────────────────────────┘
```

**Autonomy interaction:**

- `full-auto`: Plan generated and immediately executed, no approval needed. Shown as artifact after completion.
- `review-plan` (default): Plan shown, waits for Approve/Modify/Cancel.
- `step-by-step`: Plan shown, then each step requires individual approval.
- `manual-with-suggestions`: Plan shown as suggestion only, user builds manually.

**Tests:** 8+ tests (render, approve click, modify click, cancel click, autonomy modes).

**Acceptance criteria:**

- [ ] Plan displayed as interactive card
- [ ] Steps listed with descriptions and tool names
- [ ] Cost estimate shown
- [ ] Approve triggers agent execution
- [ ] Modify opens plan editor
- [ ] Cancel aborts and clears session
- [ ] Respects autonomy level setting

---

### Task 20.2: Streaming Pipeline Materialization

**Why:** After plan approval, the agent executes each step, creating blocks on the canvas in real-time. The user should see blocks appear one by one with connections forming between them. This is the visual "wow" moment.

**Files to create/modify:**

| File                                                     | Purpose                                                            |
| -------------------------------------------------------- | ------------------------------------------------------------------ |
| `apps/web/src/hooks/use-agent-stream.ts`                 | Hook that connects to agent WebSocket and applies events to stores |
| `apps/web/src/components/agent/AgentProgressOverlay.tsx` | Overlay showing current step, completion percentage                |

**Hook (use-agent-stream.ts):**

```typescript
export const useAgentStream = () => {
  const addNode = useCanvasStore((s) => s.addNode);
  const addEdge = useCanvasStore((s) => s.addEdge);
  const completeStep = useAgentStore((s) => s.completeStep);
  const createArtifact = useArtifactStore((s) => s.createArtifact);

  const handleAgentMessage = useCallback(
    (message: WsMessage) => {
      switch (message.type) {
        case WS_MESSAGE_TYPE.AGENT_STEP: {
          // Tool completed → apply result to canvas
          if (message.payload.toolName === 'create_block') {
            addNode(/* node data from tool output */);
          }
          if (message.payload.toolName === 'connect_ports') {
            addEdge(/* edge data from tool output */);
          }
          completeStep(message.payload.stepId);
          break;
        }
        case WS_MESSAGE_TYPE.AGENT_ARTIFACT: {
          createArtifact(message.payload.data);
          break;
        }
        case WS_MESSAGE_TYPE.AGENT_COMPLETE: {
          // Show final result
          break;
        }
      }
    },
    [addNode, addEdge, completeStep, createArtifact],
  );

  // ... WebSocket connection management
};
```

**Canvas behavior during streaming:**

- New blocks appear with a subtle entrance animation (Tailwind `animate-fadeIn`)
- Connections draw after both source and target blocks exist
- Plan artifact card updates in real-time — steps check off as they complete
- Canvas auto-pans to keep new blocks in view
- User CAN interact with canvas during streaming (e.g., move blocks being created)

**Layout strategy for placed blocks:**

- Agent uses a simple grid/flow layout when placing blocks
- After all blocks placed, run auto-layout pass to clean up positioning
- User can manually reposition after completion

**Tests:** 8+ tests (message handling, node creation, edge creation, step tracking, completion).

**Acceptance criteria:**

- [ ] WebSocket hook connects and receives agent messages
- [ ] `create_block` tool results → new node on canvas
- [ ] `connect_ports` tool results → new edge on canvas
- [ ] Plan card updates with step completion in real-time
- [ ] Progress overlay shows current step and percentage
- [ ] Canvas auto-pans to show new blocks

---

### Task 20.3: Preview & Confirm Final State

**Why:** After all blocks are placed and connected, the pipeline appears in a "preview" state. User clicks "Confirm" to finalize, or can make adjustments before committing.

**File to create:** `apps/web/src/components/agent/PipelinePreview.tsx`

**Behavior:**

- After agent completes, pipeline blocks are in a "preview" state (visual distinction — e.g., dashed border, slight opacity)
- A confirmation bar appears: "[Confirm Pipeline] [Undo All] [Make Changes]"
- "Confirm" finalizes the blocks into the pipeline (removes preview styling)
- "Undo All" removes all agent-created blocks and connections
- "Make Changes" removes preview styling but keeps blocks (user can manually edit)

**Tests:** 5+ tests.

**Acceptance criteria:**

- [ ] Preview state visually distinct from confirmed blocks
- [ ] Confirm finalizes the pipeline
- [ ] Undo All removes all agent-created nodes/edges
- [ ] Make Changes allows manual editing

---

### Task 20.4: Workspace File Matching in Planner

**Why:** When the user says "load my sales data", the planner should check the user's workspace files for matches (e.g., `sales_data.csv`) and automatically wire them into the plan.

**File to modify:** `packages/agentic/src/planner.ts`

**Implementation:**

- Planner receives workspace file list in context
- NL planner prompt includes workspace files
- AI matches NL references to actual files
- Plan steps for Data Source blocks include the matched file ID

**Tests:** 4+ tests (file matching, no match fallback, ambiguous match).

**Acceptance criteria:**

- [ ] Planner receives workspace files from context
- [ ] "load my sales data" → matches `sales_data.csv` if it exists
- [ ] Unmatched file references → plan step notes "file not found"
- [ ] Multiple matches → planner picks best match or asks user

---

### Task 20.5: End-to-End NL→Pipeline Integration Tests

**Why:** The NL pipeline flow spans multiple packages (types, agentic, ai-client, API, frontend). Integration tests verify the full path works.

**File to create:** `apps/api/src/routes/agent.test.ts`

**Test scenarios:**

1. NL text → plan generation → plan response correct
2. Plan approval → execution → blocks created in correct order
3. Cancel during execution → cleanup
4. Complex pipeline (5+ blocks) → all connections valid
5. Workspace file reference → file wired into Data Source block

**Tests:** 10+ integration tests.

**Acceptance criteria:**

- [ ] Full NL→plan→execute→result flow works end-to-end
- [ ] Mocked AI provider used for deterministic testing
- [ ] All error paths tested (AI failure, tool failure, cancel)

---

### Task 20.6: Week 20 Gate Check

**Gate criteria (ALL must pass):**

- [ ] `pnpm build` — all workspaces build
- [ ] `pnpm test` — 800+ tests passing (40+ new this week)
- [ ] `pnpm lint` — 0 errors
- [ ] Type "Load CSV, train random forest, evaluate" → see plan → approve → blocks appear on canvas
- [ ] Plan approval card shows steps, cost estimate, and action buttons
- [ ] Blocks materialize on canvas during streaming execution
- [ ] Workspace files matched in NL descriptions
- [ ] Preview/confirm flow works after pipeline completion

---

## 4. Week 21: Refinement, Knowledge Base & Autonomy

**Goal:** Enable follow-up commands that modify existing pipelines (not rebuild), implement the knowledge base for personalized suggestions, build the autonomy settings UI, and create prompt templates for common workflows. After this week, the NL builder is feature-complete.

### Task 21.1: Follow-Up Agentic Commands (Pipeline Refinement)

**Why:** After a pipeline is built, the user should be able to type refinements: "Replace Logistic Regression with XGBoost" or "Add a StandardScaler before the model." The agent modifies the existing pipeline instead of rebuilding from scratch.

**Implementation approach:**

- New prompt template: `nl-refinement.ts` — context-aware, receives current pipeline graph
- Planner receives existing graph as context
- Agent generates a patch plan: only the steps needed to modify (remove block, create block, reconnect)
- Uses `remove_block`, `create_block`, `connect_ports`, `disconnect_ports` tools

**File to modify:** `packages/agentic/src/planner.ts` — add `createRefinementPlan()` function.

**File to create:** `apps/web/src/hooks/use-pipeline-refinement.ts` — hook for sending refinement commands.

**Tests:** 8+ tests (replacement, addition, removal, reconnection).

**Acceptance criteria:**

- [ ] "Replace X with Y" → removes old block, creates new, reconnects
- [ ] "Add Z before W" → creates new block, inserts in connection chain
- [ ] "Remove step 3" → removes block and reconnects surrounding blocks
- [ ] Refinement reuses existing pipeline — doesn't rebuild from scratch
- [ ] Planner receives current graph as context

---

### Task 21.2: Knowledge Base Implementation

**Why:** The knowledge base stores user patterns so the planner can make personalized suggestions. If a user always uses XGBoost instead of Logistic Regression, the planner should suggest XGBoost by default.

**Files to modify/create:**

| File                                                  | Current            | Target                                                   |
| ----------------------------------------------------- | ------------------ | -------------------------------------------------------- |
| `packages/agentic/src/knowledge/knowledge-store.ts`   | Stub (rejects all) | Real implementation with PostgreSQL + in-memory fallback |
| `packages/agentic/src/knowledge/pattern-extractor.ts` | Stub               | Extract patterns from completed pipelines                |
| `packages/agentic/src/knowledge/pattern-applier.ts`   | Stub               | Apply patterns to new plan generation                    |
| `packages/agentic/src/tools/knowledge-base.ts`        | Stub               | Working tool for plan queries                            |

**Pattern types to extract:**

- **Module preference**: User always picks XGBoost over LR → store as preference
- **Pipeline structure**: User always starts with data loading → preprocessing → model
- **Parameter defaults**: User always sets `test_size=0.3` instead of 0.2
- **File type habits**: User always works with CSV, never Parquet

**Knowledge store implementation:**

```typescript
// PostgreSQL adapter (cloud) — uses Prisma
export const createPrismaKnowledgeStore = (prisma: PrismaClient): KnowledgeStore => ({
  async get(id) { return prisma.knowledgePattern.findUnique({ where: { id } }); },
  async list(patternType) { return prisma.knowledgePattern.findMany({ where: { patternType } }); },
  async upsert(entry) { await prisma.knowledgePattern.upsert({ ... }); },
  async remove(id) { await prisma.knowledgePattern.delete({ where: { id } }); },
});

// In-memory adapter (fallback / testing)
// Already exists in execution-feed.ts — reuse createInMemoryKnowledgeStore
```

**Tests:** 10+ tests (CRUD operations, pattern extraction, pattern application, knowledge tool).

**Acceptance criteria:**

- [ ] Knowledge store no longer rejects all calls
- [ ] Patterns extracted from completed pipeline executions
- [ ] Planner queries knowledge base for user preferences
- [ ] Pattern applier influences plan generation
- [ ] `knowledge_base` tool works in ReAct loop
- [ ] PostgreSQL adapter + in-memory fallback both work

---

### Task 21.3: Context-Aware Suggestions

**Why:** After a pipeline is generated, the AI should suggest improvements: "Consider adding a StandardScaler before your model" or "Your dataset might benefit from null handling."

**File to create:** `apps/web/src/components/agent/SuggestionPanel.tsx`

**Implementation:**

- After pipeline generation completes, trigger a "suggest improvements" AI call (Light, 1 credit)
- Suggestions displayed as dismissible cards below the command bar
- Each suggestion has a "Apply" button that triggers a refinement command

**Tests:** 4+ tests.

**Acceptance criteria:**

- [ ] Suggestions appear after pipeline generation
- [ ] Each suggestion is actionable (Apply button)
- [ ] Suggestions are context-aware (reference actual blocks in pipeline)
- [ ] Dismissible by user

---

### Task 21.4: Prompt Template Library for Common Workflows

**Why:** Users should be able to select common pipeline patterns from a library instead of typing from scratch.

**File to create:** `apps/web/src/data/workflow-templates.ts`

**Common workflow categories:**

- **Data Analysis**: Load CSV → EDA → Visualization
- **ML Classification**: Load → Preprocess → Feature Engineering → Train → Evaluate
- **ML Regression**: Load → Preprocess → Feature Selection → Train → Evaluate
- **NLP Pipeline**: Load text → Clean → Tokenize → Vectorize → Model → Evaluate
- **Data Cleaning**: Load → Null Handler → Outlier Detection → Type Casting → Export
- **Time Series**: Load → Resample → Feature Engineering → Train → Forecast → Plot

**File to create:** `apps/web/src/components/agent/WorkflowTemplateList.tsx`

**UX:** Shown in command bar when input is empty — user can click a template to auto-fill the command.

**Tests:** 4+ tests.

**Acceptance criteria:**

- [ ] 6+ workflow templates defined
- [ ] Templates shown in command bar as quick-start options
- [ ] Clicking a template fills the command input
- [ ] Templates are categorized by type

---

### Task 21.5: Autonomy Settings Panel

**Why:** Users should be able to configure how much the agent does independently.

**File to create:** `apps/web/src/components/settings/AutonomySection.tsx`

**4 autonomy levels (from Dev Pipeline §11):**

| Level                           | Behavior                                                                |
| ------------------------------- | ----------------------------------------------------------------------- |
| **Full Auto**                   | Agent builds entire pipeline without approval. Shows final result only. |
| **Review Plan First** (default) | Shows plan, waits for approval, then builds.                            |
| **Step-by-Step**                | Shows plan, then each step requires individual approval.                |
| **Manual with Suggestions**     | AI only suggests; user builds manually.                                 |

**File to modify:** `apps/web/src/components/settings/` — add AutonomySection to settings page.

**Tests:** 4+ tests.

**Acceptance criteria:**

- [ ] 4 autonomy levels displayed with descriptions
- [ ] Selection persisted in agent-store (and localStorage)
- [ ] Default is "Review Plan First"
- [ ] Setting affects plan approval flow behavior

---

### Task 21.6: Polish & Error Handling

**Focus areas:**

- Agent errors display gracefully (toast notifications, not crashes)
- Timeout handling: if agent takes too long, show "Taking longer than expected" message
- QuotaExceededError during agent execution → pause and show upgrade prompt
- Empty/invalid NL input → helpful error message
- WebSocket disconnection → attempt reconnect, show status

**Tests:** 6+ error handling tests.

**Acceptance criteria:**

- [ ] All error paths have user-friendly messages
- [ ] Quota exceeded handled gracefully
- [ ] WebSocket reconnection works
- [ ] No silent failures

---

### Task 21.7: Week 21 Gate Check

**Gate criteria (ALL must pass):**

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

## 5. Phase 2B Deliverables Checklist

| #   | Deliverable                                                            | Week |
| --- | ---------------------------------------------------------------------- | ---- |
| D1  | 5 stub tools implemented (connect, disconnect, remove, update, search) | 19   |
| D2  | 3 NL prompt templates (planner, observer, refinement)                  | 19   |
| D3  | AI-powered planner (hybrid: rules + AI)                                | 19   |
| D4  | AI-powered observer (hybrid: rules + AI)                               | 19   |
| D5  | AI tier router implemented                                             | 19   |
| D6  | Agent store (`agent-store.ts`)                                         | 19   |
| D7  | Command bar UI + `Ctrl+K` shortcut                                     | 19   |
| D8  | Agent WebSocket route (stream + approve/cancel)                        | 19   |
| D9  | Plan approval card (Approve/Modify/Cancel)                             | 20   |
| D10 | Streaming pipeline materialization                                     | 20   |
| D11 | Preview/confirm final state flow                                       | 20   |
| D12 | Workspace file matching in planner                                     | 20   |
| D13 | End-to-end integration tests                                           | 20   |
| D14 | Follow-up refinement commands                                          | 21   |
| D15 | Knowledge base implementation (PostgreSQL + in-memory)                 | 21   |
| D16 | Pattern extractor + pattern applier                                    | 21   |
| D17 | `knowledge_base` tool working                                          | 21   |
| D18 | Context-aware suggestions                                              | 21   |
| D19 | Prompt template library (6+ templates)                                 | 21   |
| D20 | Autonomy settings panel                                                | 21   |
| D21 | Error handling polish                                                  | 21   |
| D22 | 140+ new tests (850+ cumulative)                                       | 21   |

---

## 6. Phase 2B Success Metrics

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

## 7. What Happens After Phase 2B

### Phase 2C: Advanced Export + Pipeline Health (Weeks 22–25)

Phase 2C is about production readiness — full package export, pipeline health monitoring, and proactive error detection.

**What Phase 2B delivers to Phase 2C:**

- **Working NL builder** → Health analyzer can auto-fix issues found by re-running the agent
- **Knowledge base** → Export system uses patterns for smarter code structuring
- **Artifact system** → Health reports and data shape predictions use the same artifact infrastructure
- **12 working tools** → Health analyzer uses `validate_pipeline`, `suggest_fix`, etc.
- **Streaming UI** → Health fixes applied with same visual feedback as NL building

### Phase 3A: Desktop App (Weeks 26–30)

- **ReAct loop + tools** → Same agent runs locally with Ollama
- **Knowledge base** → SQLite adapter for desktop (same interface)
- **Autonomy settings** → "Prefer local" vs "Prefer cloud" routing

> **After Phase 1C, you have a product.**
> **After Phase 2A, you have an authenticated product with real data.**
> **After Phase 2B, you have a product that feels like magic.**
> **After Phase 2C, you have a production-ready platform.**

---

_Created: February 13, 2026_
