# FlowCode - Development Pipeline V2.3 (Agentic)

**FLOWCODE**
**AI-Powered Visual Pipeline Builder**
**Development Pipeline & Phase Plan**
Agentic AI + Unified Auth + Workspace & File System + Quota Enforcement + Multi-LLM Abstraction + Scalability Architecture

**Version 2.3**
February 2026

### ▲ Design Principle

**Every phase ends with something you can see, use, and demo. No phase is wasted.**
[cite_start]If you stop at any phase, you still have a working product. [cite: 721-723]

### What Changed in V2.1

[cite_start]V2.0 incorporated agentic AI research (ReAct loop, verification artifacts, persistent knowledge base, MCP protocol). [cite: 725]

[cite_start]V2.1 adds three critical missing pieces: (1) Per-user API quota management with tier system and BYOK support, (2) AIProvider interface abstraction for multi-LLM support from Day 1, (3) Multi-agent upgrade path documentation. [cite: 726]

[cite_start]All additions are woven into existing phases - no timeline changes. [cite: 727]

### What Changed in V2.2

V2.2 adds **Dynamic PyPI Module Discovery** — instead of limiting users to the curated 50-module static index, FlowCode will query PyPI directly when a user searches for a module not in the static library. The AI agent generates a `ModuleDefinition` (ports, parameters, category) on the fly from the package's API surface. This gives users access to the entire Python ecosystem without manually curating every module.

This feature is additive — no schema changes required. The existing `ModuleDefinition` type works for both static and dynamically generated modules. Implementation is split across Phase 1B (AI generation) and Phase 3A (desktop PyPI UI).

**Hybrid Module Architecture (NEW in V2.2):**

- **Tier 1 — Static curated modules** (current 50): instant, guaranteed quality, zero AI cost
- **Tier 2 — PyPI dynamic search**: user searches → no static match → query PyPI API → AI generates `ModuleDefinition` → block appears on canvas
- **Tier 3 — User-saved modules**: knowledge base stores previously AI-generated definitions so AI only runs once per package

### What Changed in V2.3

V2.3 is a **major phase restructure** based on a post-Phase-1C architecture audit that identified six critical gaps. See ADR-011 for full rationale and competitive research.

**Key changes:**

1. **Authentication moves to Phase 2A** — was Phase 3B (Week 22-23), now Phase 2A (Week 16-18). Auth must exist before the NL builder because AI-heavy features need per-user identity and quota enforcement from day one. Provider: **Better Auth** (framework-agnostic, self-hosted, Prisma adapter, Auth.js successor).

2. **Workspace & File System added to Phase 2A** — users need to upload datasets and reference files for pipelines to be useful beyond toy examples. Four access methods: direct upload (<50MB), URL reference (unlimited), cloud storage (Phase 3B), local filesystem (Phase 3A desktop).

3. **Quota model updated to request-based** — aligned with industry (GitHub Copilot, Cursor). Requests categorized as Light (1 credit), Standard (3), Heavy (10) instead of raw token counting. Free tier: 50 requests/mo. Pro: 500. See ADR-011 §4.

4. **BYOK fully designed** — encrypted key storage (AES-256-GCM), per-provider keys in `UserApiKey` table, bypass quota when using own key, key validation on save.

5. **Desktop quota enforcement** — desktop local AI (Ollama) = free, no auth. Desktop cloud AI = all requests routed through FlowCode API → auth required → quota enforced. Desktop never calls AI providers directly.

6. **Scalability architecture** — BullMQ (Redis-backed job queue) for AI request queuing, Fastify clustering (1 worker per CPU), Redis for sessions + cache + WebSocket pub/sub, S3-compatible file storage.

7. **Phase timeline restructured:**
   - Phase 2A: Auth + Workspace + File System (Weeks 16-18) — **NEW**
   - Phase 2B: Agentic NL Pipeline Builder (Weeks 19-21) — was 2A
   - Phase 2C: Advanced Export + Pipeline Health (Weeks 22-25) — merged old 2B+2C
   - Phase 3A: Desktop with Unified Auth (Weeks 26-30) — expanded
   - Phase 3B: Collaboration, Sharing, MCP & Cloud Storage (Weeks 31-34) — was 3B, now includes auth/sharing/MCP/cloud storage
   - Phase 3C: VS Code Extension (Weeks 35-38) — was 3C

---

## Table of Contents

1. Project Overview & Vision (Updated)
2. Agentic AI Architecture: How FlowCode's AI Works
3. Competitive Landscape: Copilot vs Antigravity vs FlowCode
4. Architecture Overview (Updated)
5. Development Phases at a Glance
6. Phase 0: Foundation (Weeks 1-3) ✅
7. Phase 1A: Core Canvas & Block System (Weeks 4-7) ✅
8. Phase 1B: AI Integration with Agentic Loop (Weeks 6-11) ✅
9. Phase 1C: Code Generation & Execution (Weeks 12-15) ✅
10. Phase 2A: Authentication, Workspace & File System (Weeks 16-18) ← NEW
11. Phase 2B: Agentic NL Pipeline Builder (Weeks 19-21)
12. Phase 2C: Advanced Export + Pipeline Health (Weeks 22-25)
13. Phase 3A: Desktop App with Unified Auth (Weeks 26-30)
14. Phase 3B: Collaboration, Sharing, MCP & Cloud Storage (Weeks 31-34)
15. Phase 3C: VS Code Extension (Weeks 35-38)
16. Parallel Work Streams
17. Tech Stack Summary (Updated)
18. Risk Mitigation (Updated)
19. [cite_start]Success Metrics Per Phase (Updated) [cite: 730-749]

---

## 1. Project Overview & Vision (Updated)

[cite_start]FlowCode is a hybrid web + desktop application that lets developers build working code pipelines visually by placing, configuring, and connecting module blocks on an infinite canvas powered by an agentic AI system that understands what each block does, generates the underlying code, validates connections, and builds entire pipelines from plain English. [cite: 754]

### What makes FlowCode different from every other tool

- **Visual-first architecture:** the pipeline diagram IS the program. [cite_start]Not a visualization of code — the actual source of truth. [cite: 756]
- **Agentic AI backbone:** the AI uses a ReAct (Reason + Act) loop, planning multi-step operations, executing them, observing results, and iterating. [cite_start]Not single-shot responses. [cite: 757]
- [cite_start]**Verification artifacts:** when AI builds or modifies a pipeline, it produces visible, reviewable artifacts (plans, data shape predictions, confidence scores) that let you trust without reading raw tool calls. [cite: 758]
- **Persistent knowledge base:** the system learns from your patterns — which blocks you use together, which connections you make, which parameters you set. [cite_start]It gets smarter over time. [cite: 759-760]
- **Dynamic block generation:** blocks are not pre-built. [cite_start]AI creates them on-the-fly from any library or module. [cite: 761]
- **NEW V2.2 — Infinite module library via PyPI:** the static 50-module index is a starting point. When a user searches for any package not in the index, FlowCode queries PyPI, the AI generates a typed `ModuleDefinition`, and the block appears on canvas. The entire Python ecosystem becomes available without manual curation.
- [cite_start]**Bidirectional:** visual changes update code, code changes update the visual canvas. [cite: 762]
- [cite_start]**Real execution:** pipelines run in a sandbox, not just visual diagrams. [cite: 763]
- [cite_start]**MCP support (Phase 3):** connect to external tools, databases, APIs, and services through the Model Context Protocol. [cite: 764]

### Where FlowCode sits in the landscape

[cite_start]GitHub Copilot and Google Antigravity are agentic coding tools that operate at the text/code level. [cite: 766]
FlowCode operates at the architecture level. [cite_start]Users see data flow, connections, and structure visually. [cite: 767]
[cite_start]This is our moat — no existing tool combines visual pipeline building with agentic AI that understands and generates code contextually. [cite: 768]

---

## 2. Agentic AI Architecture: How FlowCode's AI Works

This section defines the AI system architecture that powers FlowCode. [cite_start]It is based on research into agentic AI patterns, GitHub Copilot's agent mode, and Google Antigravity's multi-agent orchestration. [cite: 772-773]

### 2.1 The ReAct Loop (Reason + Act)

Every AI operation in FlowCode uses the ReAct pattern. This is the same pattern used by Copilot Agent Mode and Antigravity's agents. [cite_start]Instead of single-shot prompt-response, the AI operates in a loop: [cite: 774-776]

1.  [cite_start]**User Request** (e.g., "Build an ML pipeline for sentiment analysis") [cite: 777]
2.  **REASON:** AI analyzes the request and current canvas context.
    [cite_start]"I need: data loader, text preprocessor, tokenizer, model trainer, evaluator. Let me plan the pipeline." [cite: 778]
3.  [cite_start]**PLAN:** AI creates an execution plan (visible as an Artifact) [cite: 779]
    - [cite_start]Step 1: Create data loader block for CSV [cite: 780]
    - [cite_start]Step 2: Create text preprocessing block [cite: 781]
    - [cite_start]Step 3: Create tokenizer block [cite: 782]
    - [cite_start]Step 4: Create model training block (BERT/LogReg) [cite: 783]
    - [cite_start]Step 5: Create evaluation block [cite: 784]
    - [cite_start]Step 6: Connect all blocks [cite: 785]
    - [cite_start]Step 7: Validate all connections [cite: 786]
    - [cite_start]Step 8: Generate and verify code [cite: 787]
4.  [cite_start]**ACT:** AI executes each step [cite: 788]
    - [cite_start]Creates blocks, places them, draws connections [cite: 789]
5.  [cite_start]**OBSERVE:** AI checks the result [cite: 790]
    [cite_start]"Connection between tokenizer and model has type mismatch." [cite: 791]
6.  [cite_start]**REASON:** AI adjusts [cite: 792]
    "I need a tensor conversion block between tokenizer and model."
7.  [cite_start]**ACT:** AI adds the missing block and reconnects [cite: 793]
8.  [cite_start]**OBSERVE:** AI verifies again [cite: 794]
    [cite_start]"All connections valid. Code generates. Static analysis passes." [cite: 795]
9.  [cite_start]**COMPLETE:** Present the finished pipeline with verification artifacts [cite: 796]

### 2.2 Verification Artifacts

[cite_start]Inspired by Google Antigravity's artifact system, every significant AI operation in FlowCode produces verification artifacts - visible, reviewable objects that let the user understand and trust what the AI did without reading raw code or tool calls. [cite: 800]

| Artifact Type             | When Produced                 | What It Shows                                                                             | User Action                                        |
| :------------------------ | :---------------------------- | :---------------------------------------------------------------------------------------- | :------------------------------------------------- |
| **Plan Artifact**         | Before NL pipeline creation   | Step-by-step plan of what the AI will build, with reasoning for each decision             | Approve, modify, or reject before execution begins |
| **Data Shape Artifact**   | After pipeline built/modified | Predicted data types, shapes, and row counts at each connection point                     | Review to catch logical errors before running      |
| **Validation Report**     | After connections drawn       | Per-connection validation results: OK/warning/error with explanations and suggested fixes | Click suggestions to auto-apply fixes              |
| **Code Preview Artifact** | Before execution              | Generated Python code with highlighted sections mapping to visual blocks                  | Review code quality before running                 |
| **Execution Summary**     | After Run completes           | Actual vs predicted data shapes, execution time per block, memory usage, any warnings     | Compare with predictions to build trust            |
| **Confidence Score**      | On every AI-generated block   | 0-100% confidence in port definitions, based on module documentation coverage             | Low confidence blocks show manual edit prompt      |

[cite_start][cite: 801]

**Why Artifacts Matter**
Both Copilot and Antigravity found that users lose trust when AI does things they cannot verify. Copilot shows every tool call (too much detail). Old chatbots show only the result (too little). [cite_start]Antigravity's artifacts hit the sweet spot: structured, scannable summaries that let you verify without drowning in details. [cite: 803-805]
[cite_start]FlowCode's verification artifacts follow this same principle but are displayed **ON** the canvas, inline with the visual pipeline. [cite: 806]

### 2.3 Persistent Knowledge Base

Inspired by Antigravity's persistent knowledge system, FlowCode's AI learns from user behavior over time. [cite_start]This is not just caching — it is pattern recognition. [cite: 807-809]

**What gets stored**

- [cite_start]**Block co-occurrence patterns:** "When this user uses `pandas.read_csv`, they almost always follow it with `pandas.DataFrame.dropna` and then `sklearn.model_selection.train_test_split`." [cite: 811-812]
- [cite_start]**Parameter preferences:** "This user always sets `test_size=0.2` and `random_state=42` on `train_test_split`." [cite: 813]
- [cite_start]**Connection patterns:** "In this project, DataFrames always flow through a StandardScaler before reaching any model." [cite: 818]
- [cite_start]**Error resolutions:** "Last time the user connected a text column to Random Forest, they resolved it by adding LabelEncoder. Remember this for next time." [cite: 819]
- [cite_start]**Custom block configurations:** "The user created a custom preprocessing block with specific column selections. Save the full configuration." [cite: 820]

**How it is used**

- [cite_start]When generating blocks, the AI pre-fills parameters based on the user's past preferences. [cite: 822]
- [cite_start]When the NL builder creates a pipeline, it uses co-occurrence patterns to choose blocks the user actually likes. [cite: 823]
- [cite_start]When suggesting fixes for connection errors, it prioritizes solutions the user has used before. [cite: 824]
- [cite_start]Auto-suggestions appear on the canvas: "You usually add StandardScaler here. Add it?" [cite: 825]

**Storage**

- [cite_start]**Cloud:** stored in PostgreSQL per user account (encrypted at rest). [cite: 827]
- [cite_start]**Desktop:** stored in local SQLite database. [cite: 827]
- Maximum size: 50MB per user. [cite_start]Old patterns decay (least recently used pruning). [cite: 828]
- [cite_start]User can view, edit, and delete their knowledge base from Settings. [cite: 829]

### 2.4 Multi-Model Routing with Intelligence Tiers

FlowCode uses different AI models for different tasks, routing to the most appropriate model based on complexity, latency requirements, and cost. [cite_start]This is the same approach used by both Copilot (which lets users switch models) and Antigravity (which supports Gemini 3 Pro, Claude, and GPT-OSS per task). [cite: 830-832]

| Task                      | Tier 1: Rules Engine (0ms) | Tier 2: Local Model (<200ms) | Tier 3: Cloud API (<3s)              |
| :------------------------ | :------------------------- | :--------------------------- | :----------------------------------- |
| **Port type checking**    | String→String = OK         | Fallback for ambiguous types |                                      |
| **Basic validation**      | Required ports filled?     | Semantic compatibility check |                                      |
| **Block generation**      |                            | Simple modules (top 50)      | Complex/unknown modules              |
| **Connection validation** | Type matching              | Semantic analysis            | Full pipeline context analysis       |
| **Code generation glue**  |                            | Simple type conversions      | Complex adapters/transforms          |
| **NL to pipeline**        |                            |                              | **Always cloud** (complex reasoning) |
| **Pipeline analysis**     |                            | Basic static checks          | Full semantic + prediction           |
| **Error diagnosis**       | Pattern match known errors | Similar error lookup         | Novel error analysis                 |

[cite_start][cite: 833-835]

**Cost Optimization**
The tiered approach means ~70% of AI operations never hit the cloud API. Type checking and basic validation are instant (rules engine). Simple block generation and semantic checks use the local model (free, fast). Only complex reasoning tasks use the Claude API. [cite_start]For a typical session of building a 10-block pipeline, this results in approximately 3-5 API calls instead of 30-50, reducing cost by ~85%. [cite: 839-841]

### 2.5 The Agentic Tool System

Following the pattern established by Copilot Agent Mode (where the LLM has tools like `read_file`, `edit_file`, `run_in_terminal`), FlowCode's AI agent has its own tool system. [cite_start]These are the actions the AI can take on the canvas: [cite: 843-844]

| Tool Name              | What It Does                                              | Used By                      |
| :--------------------- | :-------------------------------------------------------- | :--------------------------- |
| `create_block`         | Creates a new block on the canvas with AI-generated ports | Block generation, NL builder |
| `remove_block`         | Removes a block (moves to cache)                          | NL builder, pipeline editor  |
| `connect_ports`        | Draws an edge between two ports                           | NL builder, auto-connect     |
| `disconnect_ports`     | Removes an edge                                           | NL builder, error resolution |
| `update_parameters`    | Sets parameter values on a block                          | NL builder, auto-config      |
| `validate_connection`  | Checks if a connection is valid                           | Connection validation        |
| `validate_pipeline`    | Runs full pipeline analysis                               | Pipeline health              |
| `generate_code`        | Transpiles the graph to Python                            | Code generation              |
| `predict_data_shape`   | Predicts output shape at a connection                     | Data shape artifacts         |
| `suggest_fix`          | Proposes a fix for a validation error                     | Error resolution             |
| `search_modules`       | Searches the module library                               | NL builder                   |
| `read_knowledge_base`  | Retrieves user patterns                                   | All AI operations            |
| `write_knowledge_base` | Stores new patterns                                       | After user actions           |
| `create_artifact`      | Produces a verification artifact                          | All significant operations   |

[cite_start][cite: 845]

Each tool has a typed input/output schema defined in `@flowcode/types`. The AI agent calls tools through the same interface regardless of whether the agent is cloud-based (Claude API) or local (Phi-3/CodeLlama). [cite_start]The tool layer is framework-agnostic. [cite: 849-851]

---

## 3. Competitive Landscape: Copilot vs Antigravity vs FlowCode

Understanding how FlowCode relates to the two major agentic coding platforms ensures we build something complementary, not competitive. [cite_start]Each tool solves a different part of the development experience. [cite: 855-856]

### 3.1 Architecture Comparison

| Dimension                 | GitHub Copilot                          | Google Antigravity                        | FlowCode                                         |
| :------------------------ | :-------------------------------------- | :---------------------------------------- | :----------------------------------------------- |
| **Primary interface**     | Text editor with AI sidebar             | Editor + Agent Manager dashboard          | **Visual canvas + code panel**                   |
| **AI paradigm**           | Single agent, ReAct loop with tools     | Multi-agent parallel orchestration        | Single agent with agentic tool system            |
| **How you describe work** | Natural language in chat/agent mode     | NL tasks assigned to spawned agents       | **Visual connections + NL command bar**          |
| **What AI controls**      | File edits + terminal commands          | Code, terminal, browser, multi-agent      | Block gen, validation, code gen, canvas          |
| **Execution model**       | Your local env or GitHub Actions        | Agent sandbox environments                | Docker sandbox or local Python                   |
| **Output format**         | Code diffs in files                     | Artifacts: plans, screenshots, recordings | **Visual pipeline + generated code + artifacts** |
| **Verification method**   | See every tool call (verbose)           | Structured artifacts (scannable)          | **Canvas-inline artifacts (visual)**             |
| **Multi-model support**   | GPT-4o, Claude, Gemini selectable       | Gemini 3, Claude, GPT-OSS per task        | Claude cloud + local model per task tier         |
| **Memory/learning**       | Custom instructions + session memory    | Persistent knowledge base                 | **Persistent knowledge base + block cache**      |
| **MCP support**           | Yes, extensible via MCP servers         | No (uses its own tool system)             | Phase 3: MCP for external tool access            |
| **VS Code integration**   | Native (it IS a VS Code extension)      | Fork of VS Code (separate app)            | Phase 3C: VS Code extension                      |
| **Core innovation**       | Massive user base, deep IDE integration | Multi-agent orchestration + artifacts     | **Visual pipeline = code (architecture view)**   |

[cite_start][cite: 858]

### 3.2 FlowCode's Unique Position

Copilot and Antigravity both operate at the code/text level. They are incredibly powerful for editing files, refactoring code, and implementing features. [cite_start]But neither of them gives the user a visual, architectural understanding of their system. [cite: 860-861]

**FlowCode's Moat: Architecture Visibility**

- [cite_start]Copilot can edit 10 files at once, but you cannot see how those files relate to each other. [cite: 866]
- [cite_start]Antigravity can spawn 5 agents to build different parts, but you cannot see the data flow between their outputs. [cite: 867]
- FlowCode shows the ENTIRE pipeline as a visual graph. [cite_start]Every data flow, every connection, every transformation is visible at a glance. [cite: 868]
- [cite_start]This makes FlowCode the ideal tool for DESIGNING systems, while Copilot and Antigravity are better for IMPLEMENTING them. [cite: 869]
- [cite_start]Future opportunity: FlowCode as the visual manager layer that spawns Copilot/Antigravity agents for implementation. [cite: 870]

### 3.3 What We Adopted from Each

**From GitHub Copilot Agent Mode**

- [cite_start]**The ReAct tool loop:** our AI agent uses the same reason-act-observe-iterate pattern for all complex operations. [cite: 873]
- [cite_start]**Tool system with typed schemas:** each tool (`create_block`, `validate_connection`, etc.) has explicit descriptions that the LLM uses to decide when and how to call them. [cite: 874]
- [cite_start]**Custom instructions integration:** our `.github/copilot-instructions.md` setup ensures Copilot and FlowCode developers produce consistent code. [cite: 875]
- [cite_start]**MCP protocol support (Phase 3):** allowing FlowCode to connect to external data sources and services. [cite: 876]

**From Google Antigravity**

- [cite_start]**Verification artifacts:** structured, scannable summaries of AI work (plans, data shapes, confidence) displayed on the canvas, not as raw tool calls. [cite: 878]
- [cite_start]**Persistent knowledge base:** the AI learns user patterns over time and uses them to improve suggestions and generation quality. [cite: 879]
- [cite_start]**Agent Manager paradigm:** the NL command bar in Phase 2A functions like Antigravity's Manager View — a task-oriented interface where you describe outcomes, not implementations. [cite: 880]
- [cite_start]**Configurable autonomy:** users can set how much the AI does independently vs. how much requires approval (full auto, review-first, manual). [cite: 882]

---

## 4. Architecture Overview (Updated)

[cite_start]The system has five main layers (updated from four in V1 to include the Agentic Layer). [cite: 887]

| Layer                   | Technology                         | Responsibility                                                                                         |
| :---------------------- | :--------------------------------- | :----------------------------------------------------------------------------------------------------- |
| **Frontend (Canvas)**   | React + React Flow (xyflow)        | Visual canvas, block rendering, connections, sidebar panels, artifact display                          |
| **Agentic Layer (NEW)** | ReAct loop + Tool System           | Plans, executes, and iterates on all AI operations. Manages tool calls, artifacts, and knowledge base. |
| **AI Service**          | Claude API + local models (Ollama) | Block generation, validation, NL-to-pipeline, pipeline analysis, code generation glue                  |
| **Code Engine**         | Custom transpiler (TypeScript)     | Converts visual graph to executable Python, manages imports and dependencies                           |
| **Runtime**             | Docker sandbox/Pyodide             | Executes generated code, streams output, manages state                                                 |

[cite_start][cite: 888]

**Key Architectural Insight: The Graph + Artifacts Are the Source of Truth**
[cite_start]The core data model now has TWO primary structures: [cite: 890]

1.  **FlowGraph (DAG):** the pipeline itself — nodes, edges, ports, parameters. The canvas renders it. The code engine compiles it. [cite_start]The AI reads and writes to it. [cite: 891-892]
2.  **ArtifactStore:** the collection of verification artifacts produced by AI operations - plans, validations, predictions, summaries. [cite_start]Displayed inline on the canvas. [cite: 893-894]

Both are serialized as JSON. Both have TypeScript types in `@flowcode/types`. Both are versioned. [cite_start]This separation means the canvas can display the pipeline AND the AI's reasoning about the pipeline simultaneously. [cite: 895-896]

### 4.1 Agentic Layer Detail

The Agentic Layer sits between the frontend and the AI service. It orchestrates all AI interactions, manages the ReAct loop, produces artifacts, and reads/writes the knowledge base. [cite_start]It is the "brain" of FlowCode. [cite: 897-900]

**Future: Multi-Agent Upgrade Path**
FlowCode V2 uses a single agent with tools. This is deliberate — our canvas is one shared graph, and multiple agents mutating it in parallel creates race conditions. However, the architecture is designed for a future multi-agent upgrade. [cite_start]The tool system is agent-agnostic: any number of agents can call the same `ToolRegistry`. [cite: 902-904]
When ready, multi-agent scenarios include: Agent A builds the pipeline while Agent B analyzes it in parallel. Agent A generates blocks while Agent B validates connections in real-time. Different agents specialize in different domains (data science agent vs. DevOps agent). The upgrade path: add an `AgentOrchestrator` that spawns multiple `AgentLoop` instances with task-scoped graph locks (copy-on-write for each agent, merge results). [cite_start]No tool rewrites required. [cite: 905-909]

```text
packages/agentic/
├── src/
│   ├── agent.ts            # Core ReAct loop implementation
│   ├── planner.ts          # Breaks NL requests into step plans
│   ├── executor.ts         # Executes plan steps by calling tools
│   ├── observer.ts         # Evaluates results and decides next action
│   ├── tools/              # Tool implementations
│   │   ├── create-block.ts
│   │   ├── connect-ports.ts
│   │   ├── validate-connection.ts
│   │   ├── validate-pipeline.ts
│   │   ├── generate-code.ts
│   │   ├── predict-data-shape.ts
│   │   ├── search-modules.ts
│   │   └── knowledge-base.ts
│   ├── artifacts/          # Artifact generation
│   │   ├── plan-artifact.ts
│   │   ├── validation-report.ts
│   │   ├── data-shape-artifact.ts
│   │   ├── execution-summary.ts
│   │   └── confidence-score.ts
│   ├── knowledge/          # Knowledge base
│   │   ├── knowledge-store.ts # CRUD operations
│   │   ├── pattern-extractor.ts # Learns from user actions
│   │   └── pattern-applier.ts # Applies patterns to suggestions
│   └── router.ts           # Routes tasks to correct AI tier
```

[cite_start][cite: 913-948]

---

## 5. Development Phases at a Glance

The phase structure is unchanged from V1. The agentic AI features are woven into the existing phases at the right points. [cite_start]New additions are marked with **NEW**. [cite: 953-954]

| Phase        | Timeline    | Deliverable You Can See                              | Agentic Addition                                                 |
| :----------- | :---------- | :--------------------------------------------------- | :--------------------------------------------------------------- |
| **Phase 0**  | Weeks 1-3   | Project repo, design system, graph + artifact schema | Artifact types in graph schema                                   |
| **Phase 1A** | Weeks 4-7   | Drag blocks, place on canvas, connect with lines     | (no AI yet)                                                      |
| **Phase 1B** | Weeks 6-9   | AI generates block ports, validates connections      | ReAct loop, confidence scores, validation artifacts              |
| **Phase 1C** | Weeks 8-12  | Click Run, see Python execute, view output           | Execution summary artifacts                                      |
| **Phase 2A** | Weeks 13-15 | Type a sentence, full pipeline appears on canvas     | Plan artifacts, streaming agent execution, configurable autonomy |
| **Phase 2B** | Weeks 14-17 | Export full Python package with proper structure     | AI uses knowledge base for structure decisions                   |
| **Phase 2C** | Weeks 16-18 | Health indicators, error prediction                  | Full verification artifact system, data shape predictions        |
| **Phase 3A** | Weeks 19-23 | Tauri app with local execution, local AI             | Local knowledge base in SQLite, local agent execution            |
| **Phase 3B** | Weeks 22-25 | Share pipeline links, community gallery              | MCP protocol support, shared knowledge bases                     |
| **Phase 3C** | Weeks 24-27 | FlowCode canvas inside VS Code                       | Integration with Copilot's agent mode                            |

[cite_start][cite: 955-1002]

**☑ The Golden Rule (Unchanged)**
After Phase 1C (week 12), you have a COMPLETE working product. Everything after that is enhancement. You could launch at Phase 1C. [cite_start]The agentic features make it better, but the core product works without them. [cite: 1004-1005]

---

## 6. Phase 0: Foundation (Weeks 1-3)

[cite_start]Phase 0 is unchanged from V1 except for one critical addition: the graph schema now includes Artifact types, and the monorepo includes the new `@flowcode/agentic` package structure. [cite: 1010]

**Week 1: Project Setup (Same as V1)**

1.  Initialize monorepo using Turborepo (holds frontend, backend, shared packages)
2.  Set up React project with TypeScript, Vite, and Tailwind CSS
3.  Install and configure React Flow (xyflow) with a basic empty canvas
4.  Set up Node.js/Fastify backend
5.  Configure ESLint, Prettier, Husky pre-commit hooks
6.  Set up CI/CD pipeline (GitHub Actions)
7.  Deploy frontend to Vercel, backend to Railway
8.  [cite_start]**NEW** Create the `@flowcode/agentic` package skeleton (empty, but structure in place for Phase 1B) [cite: 1012-1019]

**Week 2: Graph Schema & Design System (Updated)** 9. Define the core graph schema in TypeScript (same as V1) 10. **NEW** Add Artifact types to the graph schema:

````typescript
// packages/types/src/artifacts.ts
interface Artifact {
id: string;
type: ArtifactType;
createdAt: string;
relatedNodeIds: string[]; // which blocks this artifact relates to
relatedEdgeIds: string[]; // which connections this artifact relates to
data: ArtifactData; // type-specific payload
status: 'pending' | 'completed' | 'failed';
}

    type ArtifactType =
        | 'plan' | 'validation-report' | 'data-shape'
        | 'code-preview' | 'execution-summary' | 'confidence-score';

    interface PlanArtifact extends Artifact {
        type: 'plan';
        data: {
            steps: PlanStep[];
            reasoning: string;
            estimatedBlocks: number;
            estimatedConnections: number;
        };
    }

    interface DataShapeArtifact extends Artifact {
        type: 'data-shape';
        edgeId: string;
        data: {
            predictedType: string; // e.g., 'DataFrame [50000 rows x 12 cols]'
            predictedColumns?: string[]; // column names if DataFrame
            confidence: number;    // 0-1
        };
    }
    ```
    [cite_start][cite: 1021-1060]

11. Build the design system: color palette, typography, spacing, component library
12. **NEW** Include artifact display components in the design system: `ArtifactCard`, `PlanViewer`, `ConfidenceBar`, `DataShapeTooltip`
13. [cite_start]Set up Storybook for visual component testing [cite: 1061-1063]

**AIProvider Interface Abstraction (Added in V2.1)**
Define the `AIProvider` interface in `@flowcode/types` during Week 2. This is a 2-hour investment that prevents a full rewrite later when you need to support multiple LLMs. [cite_start]All AI calls go through this interface — never call Claude/OpenAI/Gemini APIs directly from services. [cite: 1065-1067]

```typescript
// packages/types/src/ai/provider.ts
interface AIProvider {
  readonly id: string;
  readonly name: string; // 'claude', 'openai', 'gemini', 'local'
  readonly tier: 'cloud' | 'local';
  readonly costPerToken: number; // for quota tracking

  generateBlock(req: AIBlockGenRequest): Promise<AIBlockGenResponse>;
  validateConnection(req: AIValidationRequest): Promise<AIValidationResponse>;
  generatePipeline(req: AINLRequest): Promise<FlowGraph>;
  analyzePipeline(req: AIAnalysisRequest): Promise<AIAnalysisResponse>;
  generateCode(req: AICodeGenRequest): Promise<string>;
}

// packages/ai-client/src/providers/
// claude-provider.ts     Phase 1B (implement first)
// openai-provider.ts     Add when needed (post-launch)
// gemini-provider.ts     Add when needed (post-launch)
// local-provider.ts      Phase 3A (Ollama/llama.cpp)

// packages/ai-client/src/router.ts
// Routes tasks to the right provider based on:
// 1. Task complexity (simple -> local, complex -> cloud)
// 2. User preference (Settings: 'Prefer local' vs 'Prefer cloud')
// 3. Availability (if cloud is down, fall back to local)
// 4. User's API key config (BYOK uses their key -> provider)
````

[cite_start][cite: 1068-1107]

**Why Define This in Phase 0 (Not Later)**
If you call the Claude API directly in your services, switching to GPT or Gemini later means rewriting every call site. If you call through `AIProvider`, adding a new model is just one new file that implements the interface. Commercial AI products support multiple models for 3 reasons:

- Cost: route cheap tasks to cheaper models (Gemini Flash < Claude Haiku < Claude Opus)
- Reliability: if Claude is down, auto-fall back to GPT or Gemini
- User choice: enterprise customers may require specific providers for compliance
  You only IMPLEMENT Claude in Phase 1B. [cite_start]But the interface exists from Day 1. [cite: 1109-1115]

**Week 3: Module Library & Search Index (Same as V1)** 14. Build the module library index (top 50 data science packages) 15. Build the search UI sidebar with category filters 16. Implement drag-from-sidebar-to-canvas with placeholder blocks 17. Implement the block cache tray 18. [cite_start]**NEW** Add knowledge base schema to the database (empty tables, ready for Phase 2) [cite: 1117-1121]

**Visible result after Phase 0**
Same as V1: blank canvas, search works, drag blocks creates placeholders, cache tray works. Additionally: Storybook shows `ArtifactCard` and `ConfidenceBar` components. Graph schema tests cover Artifact types. [cite_start]The `@flowcode/agentic` package exists in the monorepo (empty but importable). [cite: 1123-1125]

## 7. Phase 1A: Core Canvas & Block System (Weeks 4-7)

Phase 1A is essentially unchanged from V1. No AI is involved yet. This phase builds the visual canvas, block rendering, port system, and connection drawing. [cite_start]The only addition is a placeholder for artifact display. [cite: 1130-1132]

**Week 4-5: Block Rendering & Port System (Same as V1)** 19. Design and implement the block component with header, body, and ports 20. Implement the port system with colored circles (type-based colors) 21. Implement expand/collapse for blocks (show all vs common ports) 22. Build the parameter configuration panel (right-side panel) 23. Port definitions are hardcoded for top 20 modules (AI replaces this in Phase 1B) 24. [cite_start]**NEW** Add an empty artifact overlay area on each block (invisible until Phase 1B populates it with confidence scores) [cite: 1134-1140]

**Week 6-7: Connection System & Canvas Polish (Same as V1)** 25. Implement edge drawing with snap-to-valid-ports 26. Implement basic type checking on connections (no AI yet) 27. Implement edge styling (bezier curves, colored by type, animated during execution) 28. Add canvas controls: minimap, zoom, fit-to-view, grid snapping 29. Add undo/redo, keyboard shortcuts, auto-save 30. [cite_start]**NEW** Add an artifact panel slot at the bottom of the canvas (empty, will show validation reports in Phase 1B) [cite: 1142-1147]

**Visible result after Phase 1A**
Fully interactive canvas: drag modules, connect outputs to inputs, see type errors, undo/redo, auto-saves. You could demo this to someone and they'd understand the vision. [cite_start]Artifact areas exist but are empty — they light up in Phase 1B. [cite: 1149-1151]

---

## 8. Phase 1B: AI Integration with Agentic Loop (Weeks 6-9)

This is where FlowCode becomes intelligent. V2 significantly expands this phase by introducing the ReAct loop, the tool system, and the first verification artifacts. [cite_start]This is the first phase where the Agentic Layer is active. [cite: 1155-1156]

**Major V2 Addition: The Agentic Layer Activates Here**
In V1, Phase 1B was a simple AI call (module name in, ports out). In V2, the AI operates through the ReAct loop: it reasons about the module, acts by generating port definitions, observes by checking against known patterns, and iterates if the result seems wrong. [cite_start]It also produces a confidence score artifact on every block. [cite: 1158-1160]

**Week 6-7: Agentic Block Generation**
**Tasks** 31. Build the Agentic Layer core: implement the ReAct loop in `@flowcode/agentic/src/agent.ts`. [cite_start]This is a generic loop that takes a goal, available tools, and context, and iterates until the goal is achieved or a max iteration count is reached. [cite: 1163-1164]
`typescript
    // Simplified ReAct loop pseudocode
    async function agentLoop(goal: string, tools: Tool[], context: AgentContext) {
        let plan = await planner.createPlan(goal, context);
        for (const step of plan.steps) {
            const action = await executor.executeStep(step, tools, context);
            const observation = await observer.evaluate(action, context);
            if (observation.needsRevision) {
                plan = await planner.revisePlan(plan, observation, context);
                continue; // Re-evaluate from revised point
            }
        }
        context = updateContext(context, action, observation);
        return createArtifact(context); // Produce verification artifact
    }
    `
[cite_start][cite: 1166-1177] 32. Build the tool system: implement each tool (`create_block`, `validate_connection`, etc.) as a typed function with input/output schemas. [cite_start]Register them in a `ToolRegistry`. [cite: 1178-1179] 33. Build the AI block generation tool: takes a module name + current pipeline context, calls the Claude API with a system prompt that includes the graph schema, current state, and examples. [cite_start]Returns a block definition with ports, types, and descriptions. [cite: 1180-1181] 34. Build the model router: routes simple tasks to the rules engine, medium tasks to the local model, and complex tasks to Claude API. [cite_start]Uses the task complexity heuristic defined in Section 2.4. [cite: 1185-1186] 35. **NEW** Build the confidence score artifact: every AI-generated block gets a confidence score (0-100%). The score is based on: does the module have official type stubs? Is the module in the knowledge base from previous uses? How many ports did the AI generate vs the actual API surface? [cite_start]Display the score as a small badge on the block. [cite: 1187-1191] 36. Build a caching layer: once a block definition is generated, cache it. [cite_start]Cache is keyed by module name + version. [cite: 1192-1193] 37. [cite_start]Replace hardcoded port definitions from Phase 1A with AI-generated ones. [cite: 1194] 38. **NEW V2.2** Build the **PyPI Dynamic Module Discovery** system:
_ When `ModuleSearch` finds no match in the static 50-module index, fall back to querying the PyPI JSON API (`https://pypi.org/pypi/{package}/json`).
_ Display PyPI search results in the sidebar with package name, version, and description.
_ When the user selects a PyPI result, invoke the AI agent's `create_block` tool to generate a full `ModuleDefinition` (ports, parameters, category, description) from the package's API surface and documentation.
_ Cache the generated `ModuleDefinition` in the block generation cache (task 36) so the AI is only called once per package+version.
_ Store the generated definition in the knowledge base (Tier 3) so it persists across sessions.
_ Show a "Dynamic" badge on PyPI-generated blocks alongside the confidence score to distinguish them from curated static modules. \* **Architecture note:** this is purely additive — `ModuleDefinition` type is unchanged, `ModuleSearch` gets a fallback path, no schema migration needed.

**Visible result**
Search for ANY Python module — including ones not in the curated index. Static matches appear instantly. For unknown modules, a brief "Searching PyPI..." indicator appears, then results from PyPI show up. Select one, and within 1-2 seconds the AI generates a fully formed block with correct ports. Each block shows a small confidence badge: green (high confidence), yellow (medium), red (low — shows a prompt to manually verify ports). PyPI-generated blocks also show a "Dynamic" badge. [cite_start]Obscure modules may take slightly longer as they hit the cloud API. [cite: 1196-1198]

**Week 8-9: Agentic Connection Validation**
**Tasks** 38. Build the connection validator using the agentic tool system: when a user draws an edge, the `validate_connection` tool is invoked. For simple type matches, the rules engine responds instantly. For ambiguous types, the local model evaluates. [cite_start]For complex semantic questions, the cloud API analyzes. [cite: 1201-1203] 39. Implement three validation levels: Error (red), Warning (yellow), OK (green). [cite_start]Each level includes a message and optional suggested fix. [cite: 1204] 40. **NEW** Build the validation report artifact: when a connection is validated, produce an artifact that includes the validation result, reasoning, and suggested fix. [cite_start]Display this as a tooltip on the edge and in the artifact panel at the bottom. [cite: 1206-1207] 41. [cite_start]**NEW** Build the suggestion engine as an agentic tool: when the AI suggests a fix ("Add LabelEncoder between these blocks"), clicking the suggestion triggers a mini ReAct loop: the agent creates the intermediate block, connects it, and validates the new connections. [cite: 1208] 42. [cite_start]Build the auto-connect suggestion: when a new block is placed near an existing block, the AI suggests the most likely connection based on port types and the knowledge base (if available). [cite: 1209]

**API Quota Management Per User (Added in V2.1)**
Every commercial AI product needs per-user quota management. This must be implemented as soon as the AI service goes live (Phase 1B). [cite_start]Without it, a single user could drain the entire Claude API budget in one session. [cite: 1213-1214]

**Architecture**
`apps/api/src/middleware/rate-limiter.ts` # Fastify middleware
`apps/api/src/services/quota-service.ts` # Quota tracking logic
`packages/types/src/api/quota.ts` # Shared types
`// Database table: user_quota`
`// user_id | tokens_used | tokens_limit | period_start | period_end | tier`
[cite_start][cite: 1216-1219]

**How It Works** 43. Every AI API call passes through the `rate-limiter` middleware BEFORE reaching the AI service. 44. The middleware checks the user's remaining quota in PostgreSQL (cached in Redis for speed). 45. If quota remains: allow the call, then record actual tokens consumed (from Claude API response metadata) in the database. 46. If quota exceeded: return a clear 429 response with a message: "You've used X of Y AI tokens this period. Resets on [date]." Include a link to upgrade. 47. [cite_start]Frontend shows a small quota indicator in the status bar: "237/1000 tokens used today" with a progress bar. [cite: 1221-1226]

**Tier System**
| Tier | Daily Token Limit | Cloud API Calls/Day | Local Model | Price |
| :--- | :--- | :--- | :--- | :--- |
| **Free** | 5,000 tokens | ~50 operations | Unlimited | $0 |
| **Pro** | 50,000 tokens | ~500 operations | Unlimited | $X/month |
| **Team** | 200,000 tokens (shared pool) | ~2,000 operations | Unlimited | $Y/seat/month |
| **Self-Hosted** | Unlimited (own API key) | User's own key | Unlimited | Infrastructure cost only |
[cite_start][cite: 1228]

**Cost Reduction Stack (Cumulative)** 48. Tier 1: Rules engine handles ~40% of operations (0 tokens, instant). 49. Tier 2: Local model handles ~30% of operations (0 cloud tokens, <200ms). 50. Tier 3: Block generation cache eliminates repeat API calls for the same module (~15% savings). 51. Tier 4: Knowledge base reduces re-queries for patterns the user has done before (~10% savings). 52. Result: Only ~5-10% of user operations actually consume cloud API tokens. [cite_start]A 'Free' user with 5,000 tokens can realistically build 10-15 pipelines per day. [cite: 1230-1238]

**Self-Hosted Tier: Bring Your Own Key**
For power users and companies, offer a "Bring Your Own API Key" mode. Users enter their own Claude/OpenAI/Gemini API key in settings. FlowCode routes all cloud calls through their key. Zero cost to us, unlimited usage for them. [cite_start]This is how Cursor and other AI tools handle enterprise adoption. [cite: 1239-1242]

**Visible result**
Connect two blocks incorrectly and instantly see a red warning with a message and a "Fix it" button. Click "Fix it" and watch the AI add an intermediate block, reconnect everything, and re-validate — all with a smooth animation. [cite_start]The artifact panel shows the full validation report. [cite: 1244-1246]

---

## 9. Phase 1C: Code Generation & Execution (Weeks 8-12)

This phase turns FlowCode from a visual tool into a working development environment. [cite_start]V2 adds execution summary artifacts and integrates the agentic loop into code generation for handling edge cases. [cite: 1250-1251]

**Week 8-10: Code Generation Engine**
**Tasks** 53. Build the graph-to-code transpiler: walks the DAG in topological order, generates Python for each block 54. Implement smart import resolution: collect, deduplicate, place at top 55. Implement readable variable naming: `df_read_csv_1`, `model_random_forest_1` 56. Build the code viewer panel with Monaco Editor (syntax highlighting, real-time updates) 57. Implement canvas-to-code sync (bidirectional sync is Phase 2) 58. **NEW** Integrate the agentic loop into code generation: when the transpiler encounters an unusual connection (e.g., connecting a NumPy array to a function expecting a pandas Series), the agent's `generate_code` tool writes custom glue code. The agent reasons about the type mismatch, generates a conversion, and validates it compiles. 59. **NEW** Build the code preview artifact: before execution, produce an artifact showing the generated code with highlighted sections that map to visual blocks. [cite_start]Users can click a block to scroll to its code, or click code to highlight its block. [cite: 1254-1261]

**Week 10-12: Sandboxed Execution**
**Tasks** 60. Set up Docker sandbox: per-user container, Python 3.11 + common packages 61. Build the execution API with WebSocket streaming (stdout/stderr in real-time) 62. Build the output console panel with ANSI color support 63. Implement inline output display: blocks that produce visual output show preview thumbnails 64. Implement Run button with three modes: Run All, Run Selected, Run From Here 65. Implement pip install support for missing packages 66. Build export to `single.py` file with `requirements.txt` 67. **NEW** Build the execution summary artifact: after Run completes, produce an artifact that shows:
_ Execution time per block (which blocks were slow?)
_ Memory usage per block
_ Actual data shapes at each connection point vs. predicted shapes
_ Any runtime warnings or deprecation notices \* Success/failure status with error details 68. **NEW** Feed execution results back to the knowledge base: if the pipeline ran successfully, store the actual data shapes and execution patterns. [cite_start]This improves future predictions. [cite: 1264-1279]

**MILESTONE: Minimum Viable Product (Enhanced with Agentic Features)**
Build a pipeline that loads a CSV, cleans it, trains a model, and shows accuracy. Click Run. Watch the console stream output. See the execution summary artifact appear with per-block timing and data shapes. See the confidence scores on each block. Export the code as a .py file. [cite_start]THIS IS A WORKING PRODUCT with agentic AI features that no competitor has in a visual tool. [cite: 1280-1283]

---

## 10. Phase 2A: Authentication, Workspace & File System (Weeks 16-18) ← NEW

**Why this phase exists and why it's first:** Phase 1C proved FlowCode can generate code and run it. But the MVP has no user identity (hardcoded `'anonymous'`), no file access (pipelines can only use inline data), and no quota enforcement beyond in-memory tracking. Before building the NL pipeline builder (which consumes 3-10x more AI tokens per operation), we need real auth, real quota enforcement, and real file access. See ADR-011 for full rationale.

**Week 16: Authentication & User System**
**Tasks** 69. Set up Better Auth with Fastify integration: install `better-auth`, configure Prisma adapter, register auth routes (`/api/auth/*`) 70. Implement OAuth providers: GitHub and Google sign-in. User sees "Sign in with GitHub" or "Sign in with Google" on login page 71. Add `User` model to Prisma schema with proper relations to Project, UserQuota, KnowledgePattern. Run migration 72. Build the auth middleware for Fastify: replace hardcoded `x-user-id` header with real session validation. All API routes except health and auth require authentication 73. Build login/signup pages in the web frontend: minimal, clean UI. Redirect to canvas after auth 74. Implement session management: HTTP-only secure cookies, session stored in PostgreSQL via Better Auth's Prisma adapter 75. Connect rate-limiter middleware to real user identity: `request.user.id` and `request.user.tier` instead of headers 76. Build user settings page: profile info, current tier, usage stats, logout

**Week 17: BYOK & Quota Enforcement**
**Tasks** 77. Build the `UserApiKey` model in Prisma: encrypted key storage with AES-256-GCM, key hint (last 4 chars) for display 78. Build API Keys settings page: users can add/remove keys for Claude, OpenAI, Gemini. Key validated on save (minimal API call) 79. Implement BYOK routing in AI service middleware: if user has a BYOK key for the requested provider → decrypt → route directly → bypass quota. If not → use pooled key → enforce quota 80. Update quota model from pure token-based to request-based with credit categories: Light (1 credit), Standard (3 credits), Heavy (10 credits). Update Zod schemas in `@flowcode/types` 81. Build the QuotaBar component upgrade: show requests used/remaining (not raw tokens), current tier, upgrade prompt on low quota 82. Set up BullMQ with Redis: AI requests enqueued instead of processed inline. Priority queues: Pro/Team requests processed before Free tier 83. Build the AI request queue worker: consumes queue, calls AI provider, returns results via WebSocket/polling

**Week 18: Workspace & File System**
**Tasks** 84. Build the workspace file service: per-user file storage backed by S3-compatible storage (AWS S3 for production, MinIO for local dev) 85. Implement direct file upload API: multipart upload, 50MB limit, file type whitelist (csv, json, parquet, xlsx, txt, py, pkl, h5), virus scan hook 86. Implement URL reference system: user provides a URL → stored as reference → downloaded at pipeline execution time with timeout (30s) and size cap (500MB) 87. Build the file browser panel in the web frontend: tree view of user's workspace files, upload button, delete, preview for CSV/JSON 88. Update Docker sandbox mounting: mount user's workspace files (downloaded from S3 to temp dir) under `/workspace/data/` as read-only alongside generated `pipeline.py` 89. Build the "Data Source" block type: a special block that references a workspace file or URL. Ports output the file path or loaded DataFrame 90. Implement per-user storage quotas: Free 100MB, Pro 1GB, Team 10GB. Show usage in settings. `StorageQuotaExceededError` on limit 91. Build file preview in block parameters: when a block needs a file path input, show a file picker that lists workspace files instead of requiring the user to type a path

**MILESTONE: Authenticated Product with Real Data**
Sign in with GitHub. Upload a CSV file. See it in your workspace file browser. Drag a "Load CSV" block, select your file from the picker. Build a pipeline. Click Run. Your file loads from workspace storage. Your AI usage shows in the quota bar. Sign out. Sign in on another device — same account, same files, same pipelines. THIS is a real product.

---

## 11. Phase 2B: Agentic NL Pipeline Builder (Weeks 19-21)

This is the most significantly enhanced phase in V2. The NL builder is now a full agentic system: it plans, shows the plan as an artifact, streams execution, and allows the user to steer the agent in real-time. Inspired directly by Antigravity's Agent Manager paradigm. Now backed by real auth and quota enforcement from Phase 2A.

**Week 19-20: Agentic NL-to-Pipeline Engine**
**Tasks** 92. Build the command bar UI: floating input (Ctrl+K), prominent button, chat-like history 93. Build the Planner component (`@flowcode/agentic/src/planner.ts`): when the user types a NL request, the Planner creates a detailed step-by-step plan and presents it as a Plan Artifact on the canvas.
User types: _"Build a sentiment analysis pipeline: load IMDB reviews, clean text, tokenize with TF-IDF, train Logistic Regression, evaluate with F1 score and confusion matrix"_
AI Planner produces Plan Artifact:
**PLAN: Sentiment Analysis Pipeline (6 blocks)** 1. Load IMDB dataset (`pandas.read_csv` from workspace) 2. Clean text (custom: lowercase, remove HTML) 3. TF-IDF vectorizer (`sklearn TfidfVectorizer`) 4. Train/test split (80/20) 5. Logistic Regression (`sklearn`) 6. Evaluate: F1 + confusion matrix (`sklearn`)
Estimated: 6 blocks, 5 connections, ~12s exec, 3 AI credits (Standard)
[Approve & Build] [Modify Plan] [Cancel] 94. Implement the plan approval flow: after the plan is shown, the user can approve it (agent starts building), modify it (edit steps, the agent revises), or cancel. This is the "configurable autonomy" pattern. 95. Implement streaming agent execution: after approval, the agent builds the pipeline step by step, with each block appearing on the canvas as it's created. The Plan Artifact updates in real-time, checking off completed steps. The user sees the pipeline materialize visually. 96. Implement the preview/confirm final state: after all blocks are placed and connected, the pipeline appears in a "preview" state. User clicks "Confirm" to finalize. 97. Knowledge base integration: the planner consults the knowledge base to choose modules the user has used before. If the user always uses XGBoost instead of Logistic Regression, the planner suggests XGBoost by default. 98. NL builder automatically references workspace files: if the user says "load my sales data", the planner checks workspace files for matches (e.g., `sales_data.csv`) and wires them into the Data Source block.

**Week 21: Refinement, Iteration & Autonomy Settings**
**Tasks** 99. Implement follow-up agentic commands: after a pipeline is built, the user can type refinements. The agent modifies the existing pipeline (not rebuilding from scratch). The agent's ReAct loop understands context: "Replace Logistic Regression with XGBoost" triggers: remove old block, create new block, reconnect, re-validate. 100. Implement context-aware suggestions after generation 101. Build prompt template library for common workflows 102. Build the Autonomy Settings panel: users can configure how much the agent does independently:

| Autonomy Level                  | Behavior                                                                                              | Best For                                                  |
| :------------------------------ | :---------------------------------------------------------------------------------------------------- | :-------------------------------------------------------- |
| **Full Auto**                   | Agent builds entire pipeline without stopping for approval. Only shows final result with artifacts.   | Experienced users who trust the AI, quick prototyping     |
| **Review Plan First (default)** | Agent shows plan artifact, waits for approval, then builds. Shows execution summary when done.        | Most users. Balances speed with control.                  |
| **Step-by-Step**                | Agent shows plan, then executes one step at a time, waiting for approval after each. Maximum control. | Learning users, critical pipelines, debugging AI behavior |
| **Manual with Suggestions**     | AI only suggests; user does everything manually. AI provides hints and auto-complete on ports.        | Users who prefer full manual control with AI assistance   |

**Visible result**
Type: "Load the iris dataset from my workspace, split into train/test, train a random forest, evaluate with confusion matrix, and plot feature importance." See the plan artifact appear showing 3 AI credits will be used. Click Approve. Watch 5 blocks materialize on the canvas one by one, each step checking off in the plan. See confidence scores on each block. Click Run. It works. The execution summary shows data shapes matched predictions. Quota bar updates. THIS is the wow moment.

---

## 12. Phase 2C: Advanced Export + Pipeline Health (Weeks 22-25)

V2.3 merges the old Phase 2B (Export) and Phase 2C (Pipeline Health) into a single phase. Both are "polish" features that make the product production-ready. The export system uses the knowledge base for smarter code structuring, and produces preview artifacts. Pipeline health makes FlowCode proactive about error detection.

**Week 22-23: Full Package Export**
**Tasks** 103. Build the package structure generator: analyze pipeline graph, group blocks into logical modules 104. Generate proper Python package: `src/`, `__init__.py`, `pyproject.toml`, `requirements.txt`, `README.md` 105. AI-powered code structuring: refactor flat code into functions and classes with docstrings and type hints (Standard: 3 credits) 106. Generate basic tests for each module 107. Knowledge base integration: if the user has exported before, use their preferred structure (e.g., always puts utils in a `helpers/` folder, always uses `pytest` over `unittest`) 108. Jupyter Notebook export (.ipynb with markdown cells explaining each step) 109. Docker export (Dockerfile + docker-compose.yml) 110. API export (FastAPI wrapper with OpenAPI docs) 111. Export preview artifact: before exporting, produce an artifact showing the complete file tree with preview of each file. Users can rename modules, adjust structure, then export.

**Week 24-25: Pipeline Health & Verification Artifacts**
**Tasks** 112. Build the pipeline analyzer as an agentic tool: the `validate_pipeline` tool runs the ReAct loop across the entire graph, checking every block and connection for issues 113. Implement the traffic-light health indicator on each block and the overall pipeline 114. Build the issues panel: all detected issues grouped by severity with one-click fixes 115. Build the Data Shape Artifact system: the agent predicts the shape of data at EVERY connection point in the pipeline. Displayed as hover-activated tooltips on edges showing column names, types, row counts 116. After execution, compare predicted shapes with actual shapes. Show discrepancies (e.g., "Predicted 1000 rows, actual 847 — your data has more nulls than expected") 117. Build the pipeline prediction service: AI analyzes full pipeline and predicts runtime behavior, potential failures, bottlenecks (Standard: 3 credits) 118. Self-healing suggestions: when the health analyzer detects an issue, the agent proposes a complete fix via the ReAct loop. "Fix All Issues" button triggers the agent to resolve every detected problem automatically 119. Proactive optimization suggestions: even without errors, the AI suggests improvements — "This StandardScaler runs on 50 columns but only 3 are numeric. Consider selecting numeric columns first."

**Visible result**
Build a pipeline, export as a Python package — see the preview artifact showing 6 files, approve structure, download. Open in VS Code, `pip install -e .`, `pytest` passes. Then build a pipeline with a subtle error. Before clicking Run, see the health indicator turn yellow. Hover over the problematic edge: "Column 'name' is type string but Random Forest expects numeric." Click "Fix" — agent adds a LabelEncoder block. Health turns green. Run — works perfectly.

---

## 13. Phase 3A: Desktop App with Unified Auth (Weeks 26-30)

V2.3 redesign: the desktop app shares the same user identity as the web app (see ADR-011 §6). Local AI is free and needs no auth. Cloud AI from desktop routes through FlowCode's API with full quota enforcement. The ReAct loop, tool system, and knowledge base all work offline with local models.

**Week 26-27: Tauri Shell & Local Execution**
**Tasks** 120. Set up Tauri 2.0 project wrapping the React frontend (same codebase, different shell) 121. Implement local Python detection and version management 122. Build local execution engine: Python on user's machine, no Docker required. Direct subprocess with output streaming 123. Native file system access: Tauri file picker for selecting local datasets. Files referenced by local path, not uploaded 124. Build auto-updater: Tauri's built-in update mechanism for shipping new versions

**Week 28-29: Local AI & Unified Auth**
**Tasks** 125. Integrate local LLM (Phi-3-mini or CodeLlama-7B via Ollama) for AI operations 126. Implement the full ReAct loop locally: same loop as cloud, local model. Simple tasks (block generation, type validation) work entirely offline 127. AI routing upgrade: with local model available, routing shifts — more tasks to Tier 2 (local), fewer to Tier 3 (cloud). User preference: "Prefer local" (slower, free) or "Prefer cloud" (faster, costs credits) 128. **Unified auth via OAuth device flow:** implement RFC 8628 device authorization grant. User clicks "Sign in" in desktop → app displays a code → user opens browser → authorizes on FlowCode web → desktop receives access token → stored in system keychain via Tauri secure storage 129. Desktop cloud AI routing: when user is authenticated and chooses cloud AI, all requests go through FlowCode's API (never direct to Claude/OpenAI). Auth token included in request. Quota enforced server-side. Same BullMQ queue as web users 130. When user is NOT authenticated or offline: all AI operations fall back to local model. Cloud features disabled with clear messaging: "Sign in to use cloud AI" 131. Local knowledge base: SQLite on user's machine. All patterns learned during local sessions stored locally. Optional cloud sync when authenticated

**Week 30: Package Manager, Env Management & Offline PyPI**
**Tasks** 132. Built-in package manager UI (search PyPI, install packages) 133. Virtual environment management 134. Auto-install when blocks require new packages 135. Offline PyPI module generation: local AI (Ollama) generates `ModuleDefinition` from cached PyPI metadata. Quality may be lower than cloud (reflected in confidence score), but users get infinite module access without internet

**MILESTONE: Desktop That Works Everywhere**
Install FlowCode desktop. Open it offline — build a pipeline with local AI, run it, local Python executes. Go online. Click "Sign in" — see device code, authorize in browser. Cloud AI now available — faster, more accurate block generation. Upload a file via native file picker. Build a complex pipeline. Quota bar shows your cloud usage. Sign out — back to local AI only. Same user, same projects, web or desktop.

---

## 14. Phase 3B: Collaboration, Sharing, MCP & Cloud Storage (Weeks 31-34)

V2.3 redesign: auth already exists (Phase 2A), so this phase focuses on multi-user features, cloud storage integration, and MCP protocol support. No more "User Accounts" task — that's done.

**Week 31-32: Sharing & Community**
**Tasks** 136. Cloud project storage with versioning: projects saved to cloud, version history, rollback 137. Shareable pipeline links: read-only view with "Clone to My Workspace" button 138. Import/export as `.flowcode` JSON files 139. Community gallery: publish pipelines, browse by category, star/fork, clone to workspace 140. Team workspaces: shared projects visible to team members, role-based access (owner, editor, viewer) 141. Shared knowledge bases: team members opt into sharing patterns. AI learns from entire team's usage. Controlled via permissions

**Week 33: Cloud Storage Integration & MCP**
**Tasks** 142. Cloud storage file access (Method 3 from ADR-011): connect S3, GCS, Azure Blob via OAuth2 token exchange. User authorizes FlowCode to read their cloud storage. Files accessible in workspace file browser alongside uploaded files 143. MCP (Model Context Protocol) support:

**MCP Integration: Connecting FlowCode to the World**
MCP is an open protocol (created by Anthropic, adopted by Copilot) that lets AI agents connect to external tools and data sources. With MCP, FlowCode blocks can represent external services:

- **Database blocks:** connect to PostgreSQL, MySQL, MongoDB and query data directly
- **API blocks:** call any REST API as part of the pipeline
- **Cloud storage blocks:** read/write to S3, GCS, Azure Blob
- **Monitoring blocks:** send metrics to Datadog, Prometheus
- **Custom MCP servers:** organizations can build their own tools that FlowCode agents can use

Implementation: Users add MCP server URLs in Settings. The agent discovers available tools from each server. New block category "External Services" appears in the module library with MCP-provided tools.

**Week 34: Scalability Hardening**
**Tasks** 144. Fastify clustering: Node.js cluster module with 1 worker per CPU core, sticky sessions via Redis 145. Redis pub/sub adapter for WebSocket scaling across Fastify instances 146. PostgreSQL connection pooling tuning (Prisma) 147. BullMQ queue monitoring dashboard: admin view of queue depth, processing time, failed jobs 148. Load testing: simulate 100+ concurrent users, identify bottlenecks, optimize

**Visible result**
Share a pipeline link with a colleague. They click it, see your pipeline read-only, click "Clone." They modify it, their AI usage tracked separately. Connect an S3 bucket — see your datasets appear in the file browser. Add an MCP server for your company's internal API — new blocks appear automatically. Admin dashboard shows 50 users active, queue healthy, zero failed jobs.

---

## 15. Phase 3C: VS Code Extension (Weeks 35-38)

The VS Code extension embeds the FlowCode canvas inside VS Code. V2 adds integration with Copilot's agent mode so the two tools work together.

**Week 35-36: Extension Core**
**Tasks** 149. Build VS Code extension with webview panel containing the FlowCode canvas 150. File sync: watch workspace Python files for changes 151. Code-to-canvas: right-click .py file → "Visualize as FlowCode Pipeline" 152. Auth integration: VS Code extension authenticates via FlowCode's OAuth (uses VS Code's built-in auth API)

**Week 37-38: Deep Integration & Copilot**
**Tasks** 153. Bidirectional sync between VS Code editor and canvas 154. Integration with VS Code terminal for execution 155. Integration with VS Code Git panel 156. Publish to VS Code marketplace 157. Copilot Agent Mode integration: when the user has Copilot, FlowCode's canvas serves as a visual overlay for Copilot's agent work. When Copilot modifies Python files, the canvas updates. When the user modifies the canvas, Copilot sees changes in code files 158. FlowCode as a Copilot tool: register FlowCode operations (`create_block`, `connect_ports`, etc.) as MCP tools that Copilot can call. Users can tell Copilot: "Build an ML pipeline in FlowCode" and Copilot uses FlowCode's canvas as a tool

**Visible result**
Open VS Code. Install FlowCode extension. Right-click a .py file → "Visualize as FlowCode Pipeline" → canvas opens in a tab showing the pipeline visually. Add a block on canvas, see the .py file update. Tell Copilot: "Add data cleaning to this pipeline" — Copilot calls FlowCode's MCP tools, new blocks appear on canvas AND code updates simultaneously.

---

## 16. Parallel Work Streams (V2.3 Updated)

V2.3 adds a fifth stream: **Infrastructure** (auth, storage, scaling). This was previously embedded in AI/Backend but is now called out explicitly because it's a significant workstream.

| Week      | Stream 1 (Frontend)           | Stream 2 (AI/Backend)        | Stream 3 (Runtime)   | Stream 4 (Agentic)                | Stream 5 (Infra)             |
| :-------- | :---------------------------- | :--------------------------- | :------------------- | :-------------------------------- | :--------------------------- |
| **1-3**   | Setup + Design + Search       | Schema + Module Index        | CI/CD + Deploy       | Artifact types + Package skeleton | —                            |
| **4-5**   | Block rendering + Ports       | —                            | —                    | —                                 | —                            |
| **6-7**   | Connections + Polish          | AI block generation          | —                    | ReAct loop + Tool system          | —                            |
| **8-11**  | Code viewer panel             | AI validation + Dynamic PyPI | Docker sandbox setup | Confidence + Validation artifacts | —                            |
| **12-15** | Console + Run button + Export | Code gen + Execution API     | Docker runtime       | Execution summary artifacts       | —                            |
| **16-18** | Login/Settings/File browser   | Auth middleware + BYOK       | S3/MinIO setup       | —                                 | Better Auth + BullMQ + Redis |
| **19-21** | NL command bar UI             | NL-to-pipeline AI            | Pipeline streaming   | Planner + Plan artifacts          | Queue workers                |
| **22-25** | Export preview + Health UI    | Package structure + Analyzer | Docker/API export    | Data shape artifacts + Self-heal  | —                            |
| **26-30** | Tauri integration             | Local AI (Ollama)            | Local execution      | Local ReAct + SQLite              | Device flow auth             |
| **31-34** | Sharing UI + Gallery          | Cloud storage + MCP          | CDN + Caching        | MCP support + Shared knowledge    | Clustering + Load testing    |
| **35-38** | VS Code webview               | Code-to-canvas AI            | Marketplace publish  | Copilot agent integration         | —                            |

**Team Size Implications (V2.3 Updated)**

- **Solo developer:** Follow Streams 1+2+5 linearly. Stream 5 tasks are critical-path now (auth blocks everything post-Phase 1C). Skip Stream 4 initially. Timeline ~42 weeks.
- **Two developers:** Dev A: Frontend + Infra (Streams 1+5). Dev B: AI + Agentic (Streams 2+4). Shared runtime (Stream 3). Timeline ~29 weeks.
- **Three developers:** Dev A: Frontend (Stream 1). Dev B: AI + Agentic (Streams 2+4). Dev C: Infra + Runtime (Streams 3+5). Maximum parallelism. Timeline ~26 weeks.
- **Four+ developers:** One per stream. Stream 5 can be split between backend and DevOps. Timeline ~22 weeks.

---

## 17. Tech Stack Summary (V2.3 Updated)

| Component                  | Technology                                  | Why                                                                   |
| :------------------------- | :------------------------------------------ | :-------------------------------------------------------------------- |
| **Frontend Framework**     | React 18+ with TypeScript                   | Largest ecosystem, React Flow is React-native                         |
| **Canvas Library**         | React Flow (xyflow)                         | Best node-based editor for React, MIT license                         |
| **Styling**                | Tailwind CSS + Radix UI                     | Fast styling, accessible components                                   |
| **Code Editor**            | Monaco Editor                               | Same editor as VS Code, rich API                                      |
| **State Management**       | Zustand + immer                             | Simple, fast, great with React Flow                                   |
| **Build Tool**             | Vite                                        | Fast builds, native TypeScript                                        |
| **Backend**                | Node.js + Fastify                           | Fast, great WebSocket support                                         |
| **Auth**                   | Better Auth + Prisma adapter                | Framework-agnostic, self-hosted, Auth.js successor. See ADR-011       |
| **AI (Cloud)**             | Claude API (Anthropic)                      | Best at code understanding and generation                             |
| **AI (Local)**             | Ollama + Phi-3 / CodeLlama                  | Fast local inference, consumer hardware                               |
| **Agentic Framework**      | Custom (`@flowcode/agentic`)                | ReAct loop, tool system, artifact generation                          |
| **AI Job Queue**           | BullMQ (Redis-backed)                       | 250K+ jobs/sec, rate limiting, priority queues, TypeScript native     |
| **Knowledge Base (Cloud)** | PostgreSQL + Prisma                         | Structured patterns, user-scoped, encrypted                           |
| **Knowledge Base (Local)** | SQLite (via `better-sqlite3`)               | Fast local storage, works offline                                     |
| **MCP Client**             | MCP SDK (`@modelcontextprotocol/sdk`)       | Open protocol for external tool integration                           |
| **AI Abstraction**         | `AIProvider` interface in `@flowcode/types` | Swap/add LLMs without rewriting services. Claude first, others later  |
| **Rate Limiting**          | Fastify rate-limiter + BullMQ + Redis       | Per-user request tracking, quota enforcement, queue-level rate limits |
| **File Storage**           | S3-compatible (AWS S3 / MinIO)              | Per-user workspace files, scalable, self-hostable via MinIO           |
| **Session Store**          | Redis                                       | Sub-ms session lookups, WebSocket pub/sub, BullMQ backend             |
| **Execution Sandbox**      | Docker + WebSocket                          | Isolated, reproducible, mounts workspace files                        |
| **Database**               | PostgreSQL + Prisma ORM                     | Users, projects, quota, knowledge base. Connection pooling            |
| **Desktop**                | Tauri 2.0                                   | Lightweight, Rust backend, secure storage for auth tokens             |
| **Monorepo**               | Turborepo                                   | Fast builds, shared packages                                          |
| **Deployment**             | Vercel (frontend) + Railway (API + Redis)   | Easy, auto-scaling, managed PostgreSQL + Redis                        |
| **Encryption**             | AES-256-GCM (BYOK keys)                     | Industry-standard encryption for stored API keys                      |

[cite_start][cite: 1546]

---

## 18. Risk Mitigation (V2.3 Updated)

| Risk                                    | Likelihood | Impact   | Mitigation                                                                                                                                                                                                                            |
| :-------------------------------------- | :--------- | :------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **AI generates incorrect ports**        | High       | Medium   | Confidence scores warn users. Manual port editor as fallback. Knowledge base improves over time.                                                                                                                                      |
| **AI API costs / quota abuse**          | Medium     | High     | 3-tier routing: ~70% never hit cloud. Request-based quota with credit weights. BullMQ rate limiting per user at queue level. BYOK for power users. Auth required from Phase 2A. No anonymous AI access.                               |
| **Auth library maturity (Better Auth)** | Medium     | Medium   | Better Auth is Auth.js successor with active development. Fallback plan: migrate to Clerk if critical issues found (interface is abstracted). Keep auth behind a service layer, never couple route handlers to auth library directly. |
| **Desktop auth flow complexity**        | Medium     | Medium   | OAuth device flow (RFC 8628) is battle-tested (used by GitHub CLI, VS Code, Docker). Tauri secure storage for tokens. Fallback: local-only mode always works without auth.                                                            |
| **File storage costs escalate**         | Medium     | Medium   | Per-user storage quotas (Free: 100MB, Pro: 1GB, Team: 10GB). Automatic cleanup of orphaned files. URL references avoid storage entirely for large files. MinIO for self-hosted deployments.                                           |
| **ReAct loop gets stuck**               | Medium     | Medium   | Max iteration limit (10). Timeout per step (5s). Graceful degradation: if loop fails, fall back to single-shot.                                                                                                                       |
| **BullMQ / Redis failure**              | Low        | High     | Redis Sentinel for HA. BullMQ retries with exponential backoff. Fallback: process AI requests inline (slower, no rate limiting, but functional). Health check endpoint monitors Redis connectivity.                                   |
| **Knowledge base privacy concerns**     | Low        | High     | Knowledge base is user-scoped. No cross-user leakage. User can view and delete all stored patterns. GDPR: data export and deletion on request.                                                                                        |
| **MCP server security**                 | Medium     | Critical | Allowlist/denylist for MCP servers. Sandboxed tool execution. No auto-trust of external servers.                                                                                                                                      |
| **Canvas performance with 100+ blocks** | Medium     | High     | React Flow virtualization. Lazy-load block details. Artifact tooltips render on hover only.                                                                                                                                           |
| **Execution sandbox security**          | Medium     | Critical | Docker: no network, CPU/memory limits, auto-kill after timeout. Workspace files mounted read-only. No access to host filesystem.                                                                                                      |
| **BYOK key leakage**                    | Low        | Critical | AES-256-GCM encryption at rest. Server-side master key in env var (never in code). Keys never logged, never included in error messages. Key hint (last 4 chars) only for UI display.                                                  |
| **Scope creep**                         | High       | Critical | This document prevents it. Stick to phases. Auth in 2A is the only phase-order change — everything else is additive.                                                                                                                  |
| **Graph schema changes**                | Medium     | High     | Schema locked after Phase 0. Artifact schema is additive (new types don't break old ones).                                                                                                                                            |

[cite_start][cite: 1549]

---

## 19. Success Metrics Per Phase (V2.3 Updated)

Binary checkboxes for each phase. Completed phases marked with ✅.

**Phase 0: Foundation** ✅

- [x] New developer can clone, run one command, see the app in browser
- [x] Graph schema has full TypeScript types and at least 5 unit tests
- [x] Artifact types are defined and have Zod schemas with tests
- [x] `AIProvider` interface defined in `@flowcode/types` with Claude as first implementation target
- [x] CI pipeline passes on every PR

**Phase 1A: Core Canvas** ✅

- [x] Drag 5 blocks, connect them, undo/redo works, state persists on reload
- [x] Artifact overlay areas exist on blocks (empty but visible in dev mode)

**Phase 1B: AI Integration** ✅

- [x] Search any top-100 PyPI package, get correct block within 3 seconds
- [x] Every AI-generated block shows a confidence score badge
- [x] Connecting incompatible ports shows meaningful error message
- [x] Validation report artifact appears in the artifact panel
- [x] "Fix it" button on errors triggers the agentic loop and resolves the issue
- [x] Rate limiter blocks requests when quota exceeded with clear message and upgrade prompt
- [x] Quota indicator visible in UI showing tokens used vs. limit

**Phase 1C: Code Gen + Execution (MVP)** ✅ (555 tests passing)

- [x] Build 5-block ML pipeline, click Run, see correct output
- [x] Export as .py file, run outside FlowCode, works
- [x] Execution summary artifact shows per-block timing and data shapes
- [x] Predicted data shapes match actual shapes within 10% margin
- [ ] At least 3 external testers have tried it and given feedback

**Phase 2A: Auth, Workspace & File System** ← CURRENT

- [ ] Sign in with GitHub OAuth, session persists across browser refreshes
- [ ] Sign in with Google OAuth works as alternative
- [ ] Rate limiter uses real user identity (no more `'anonymous'` fallback)
- [ ] BYOK: add a Claude API key in settings, AI requests use that key and bypass quota
- [ ] Upload a CSV file to workspace, see it in file browser
- [ ] Build pipeline using workspace file as data source, execute successfully
- [ ] BullMQ queue processes AI requests asynchronously with priority ordering
- [ ] Quota bar shows request credits used/remaining (not raw tokens)
- [ ] Per-user storage quota enforced (100MB free tier)

**Phase 2B: NL Builder**

- [ ] Type 1 sentence, get valid 3+ block pipeline within 5 seconds
- [ ] Plan artifact appears BEFORE building, user can approve/modify/cancel
- [ ] Plan artifact shows estimated AI credit cost before approval
- [ ] Streaming execution: blocks appear one by one with plan checkmarks
- [ ] Follow-up refinements work without rebuilding entire pipeline
- [ ] NL builder references workspace files automatically ("load my sales data" → finds `sales_data.csv`)

**Phase 2C: Export + Pipeline Health**

- [ ] Export produces pip-installable Python package with passing tests
- [ ] Jupyter notebook export produces runnable .ipynb
- [ ] Export preview artifact shows full file tree before download
- [ ] Build broken pipeline — system detects error before Run
- [ ] Data shape artifacts appear on every edge showing predicted types and shapes
- [ ] "Fix All Issues" button resolves all detected problems via agentic loop
- [ ] Proactive optimization suggestions appear for valid but improvable pipelines

**Phase 3A: Desktop with Unified Auth**

- [ ] Install Tauri app, disconnect from internet, build and run pipeline with local AI
- [ ] ReAct loop works locally (local model for block gen and validation)
- [ ] Knowledge base persists in local SQLite between sessions
- [ ] Sign in via OAuth device flow — same account as web
- [ ] Cloud AI from desktop routes through FlowCode API with quota enforcement
- [ ] Select local files via native file picker, use in pipeline
- [ ] Offline mode: all features work except cloud AI

**Phase 3B: Collaboration, MCP & Cloud Storage**

- [ ] Share pipeline link, recipient clones and runs it
- [ ] Team workspace: multiple users edit shared project
- [ ] Connect S3 bucket, see cloud files in workspace file browser
- [ ] Add an MCP server, see its tools appear as blocks in the module library
- [ ] Build a pipeline that queries an external database via MCP and processes results
- [ ] Admin dashboard shows queue health, active users, failed jobs

**Phase 3C: VS Code Extension**

- [ ] Open .py file in VS Code, visualize as pipeline, add block, .py file updates
- [ ] Tell Copilot "Build an ML pipeline in FlowCode" and it uses FlowCode's canvas via MCP tools

**☑ After Phase 1C, you have a product.** ✅
**After Phase 2A, you have a product that people can actually use with their own data.**
**After Phase 2B, you have a product that feels like magic.**
**After Phase 3, you have a platform.**

**Ship early. Ship often. Let users tell you what matters.**
