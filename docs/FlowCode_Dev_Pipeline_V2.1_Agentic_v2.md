# FlowCode - Development Pipeline V2.2 (Agentic)

**FLOWCODE**
**AI-Powered Visual Pipeline Builder**
**Development Pipeline & Phase Plan**
Agentic AI + Quota Management + Multi-LLM Abstraction + Dynamic PyPI Module Discovery

**Version 2.2**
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

---

## Table of Contents

1. Project Overview & Vision (Updated)
2. Agentic AI Architecture: How FlowCode's AI Works
3. Competitive Landscape: Copilot vs Antigravity vs FlowCode
4. Architecture Overview (Updated)
5. Development Phases at a Glance
6. Phase 0: Foundation (Weeks 1-3)
7. Phase 1A: Core Canvas & Block System (Weeks 4-7)
8. Phase 1B: AI Integration with Agentic Loop (Weeks 6-9)
9. Phase 1C: Code Generation & Execution (Weeks 8-12)
10. Phase 2A: Agentic NL Pipeline Builder (Weeks 13-15)
11. Phase 2B: Advanced Export System (Weeks 14-17)
12. Phase 2C: Pipeline Health & Verification Artifacts (Weeks 16-18)
13. Phase 3A: Desktop Companion with Local Agents (Weeks 19-23)
14. Phase 3B: Collaboration, Sharing & MCP (Weeks 22-25)
15. Phase 3C: VS Code Extension (Weeks 24-27)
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
```typescript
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
```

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

## 10. Phase 2A: Agentic NL Pipeline Builder (Weeks 13-15)

This is the most significantly enhanced phase in V2. The NL builder is now a full agentic system: it plans, shows the plan as an artifact, streams execution, and allows the user to steer the agent in real-time. [cite_start]Inspired directly by Antigravity's Agent Manager paradigm. [cite: 1288-1289]

**Week 13-14: Agentic NL-to-Pipeline Engine**
**Tasks** 69. Build the command bar UI: floating input (Ctrl+K), prominent button, chat-like history 70. **NEW** Build the Planner component (`@flowcode/agentic/src/planner.ts`): when the user types a NL request, the Planner creates a detailed step-by-step plan and presents it as a Plan Artifact on the canvas.
User types: _"Build a sentiment analysis pipeline: load IMDB reviews, clean text, tokenize with TF-IDF, train Logistic Regression, evaluate with F1 score and confusion matrix"_
AI Planner produces Plan Artifact:
**PLAN: Sentiment Analysis Pipeline (6 blocks)** 1. Load IMDB dataset (`pandas.read_csv`) 2. Clean text (custom: lowercase, remove HTML) 3. TF-IDF vectorizer (`sklearn TfidfVectorizer`) 4. Train/test split (80/20) 5. Logistic Regression (`sklearn`) 6. Evaluate: F1 + confusion matrix (`sklearn`)
Estimated: 6 blocks, 5 connections, ~12s exec
[Approve & Build] [Modify Plan] [Cancel] 71. Implement the plan approval flow: after the plan is shown, the user can approve it (agent starts building), modify it (edit steps, the agent revises), or cancel. This is the "configurable autonomy" pattern from Antigravity. 72. **NEW** Implement streaming agent execution: after approval, the agent builds the pipeline step by step, with each block appearing on the canvas as it's created. The Plan Artifact updates in real-time, checking off completed steps. The user sees the pipeline materialize visually. 73. Implement the preview/confirm final state: after all blocks are placed and connected, the pipeline appears in a "preview" state. User clicks "Confirm" to finalize. 74. **NEW** Knowledge base integration: the planner consults the knowledge base to choose modules the user has used before. [cite_start]If the user always uses XGBoost instead of Logistic Regression, the planner suggests XGBoost by default. [cite: 1292-1320]

**Week 15: Refinement, Iteration & Autonomy Settings**
**Tasks** 75. **NEW** Implement follow-up agentic commands: after a pipeline is built, the user can type refinements. The agent modifies the existing pipeline (not rebuilding from scratch). The agent's ReAct loop understands context: "Replace Logistic Regression with XGBoost" triggers: remove old block, create new block, reconnect, re-validate. 76. Implement context-aware suggestions after generation 77. Build prompt template library for common workflows 78. Build the Autonomy Settings panel: users can configure how much the agent does independently:

| Autonomy Level                  | Behavior                                                                                              | Best For                                                  |
| :------------------------------ | :---------------------------------------------------------------------------------------------------- | :-------------------------------------------------------- |
| **Full Auto**                   | Agent builds entire pipeline without stopping for approval. Only shows final result with artifacts.   | Experienced users who trust the AI, quick prototyping     |
| **Review Plan First (default)** | Agent shows plan artifact, waits for approval, then builds. Shows execution summary when done.        | Most users. Balances speed with control.                  |
| **Step-by-Step**                | Agent shows plan, then executes one step at a time, waiting for approval after each. Maximum control. | Learning users, critical pipelines, debugging AI behavior |
| **Manual with Suggestions**     | AI only suggests; user does everything manually. AI provides hints and auto-complete on ports.        | Users who prefer full manual control with AI assistance   |

[cite_start][cite: 1323-1329]

**Visible result**
Type: "Load the iris dataset, split into train/test, train a random forest, evaluate with confusion matrix, and plot feature importance." See the plan artifact appear. Click Approve. Watch 5 blocks materialize on the canvas one by one, each step checking off in the plan. See confidence scores on each block. Click Run. It works. The execution summary shows data shapes matched predictions. [cite_start]THIS is the wow moment. [cite: 1331-1334]

## 11. Phase 2B: Advanced Export System (Weeks 14-17)

[cite_start]V2 enhancement: the export system now uses the knowledge base to make smarter decisions about code structure, and produces export artifacts that let users preview and customize the output. [cite: 1338]

**Week 14-15: Full Package Export** 79. Build the package structure generator: analyze pipeline graph, group blocks into logical modules 80. Generate proper Python package: `src/`, `__init__.py`, `pyproject.toml`, `requirements.txt`, `README.md` 81. AI-powered code structuring: refactor flat code into functions and classes with docstrings and type hints 82. Generate basic tests for each module 83. [cite_start]**NEW** Knowledge base integration: if the user has exported before, use their preferred structure (e.g., always puts utils in a `helpers/` folder, always uses `pytest` over `unittest`) [cite: 1340-1344]

**Week 16-17: Advanced Export Formats** 84. Jupyter Notebook export (.ipynb with markdown cells explaining each step) 85. Docker export (Dockerfile + docker-compose.yml) 86. API export (FastAPI wrapper with OpenAPI docs) 87. **NEW** Export preview artifact: before exporting, produce an artifact showing the complete file tree with preview of each file. [cite_start]Users can rename modules, adjust structure, then export. [cite: 1346-1350]

---

## 12. Phase 2C: Pipeline Health & Verification Artifacts (Weeks 16-18)

This phase was called "Pipeline Analysis & Health" in V1. [cite_start]In V2, it becomes the full deployment of the verification artifact system, making FlowCode proactive about error detection and data flow visibility. [cite: 1354-1355]

**Week 16-17: Full Artifact System Deployment** 88. Build the pipeline analyzer as an agentic tool: the `validate_pipeline` tool runs the ReAct loop across the entire graph, checking every block and connection for issues 89. Implement the traffic-light health indicator on each block and the overall pipeline 90. Build the issues panel: all detected issues grouped by severity with one-click fixes 91. Build the Data Shape Artifact system: the agent predicts the shape of data at EVERY connection point in the pipeline. These are displayed as small, hover-activated tooltips on edges:
`     [pandas.read_csv] --- DataFrame[1000 rows x 5 cols] ---> [dropna]
           |
           L-- Columns: id(int64), text(str),
                        sentiment(str), rating(float64),
                        date(datetime64)
                                                                 |
                                                                 L-- DataFrame[950 rows x 5 cols]
                                                                     ~5% rows dropped (nulls)
    ` 92. **NEW** After execution, compare predicted shapes with actual shapes. [cite_start]Show discrepancies (e.g., "Predicted 1000 rows, actual 847 - your data has more nulls than expected"). [cite: 1357-1366]

**Week 18: AI-Powered Prediction & Self-Healing** 93. Build the pipeline prediction service: AI analyzes full pipeline and predicts runtime behavior, potential failures, bottlenecks 94. Performance estimation: rough execution time and memory usage per block 95. **NEW** Self-healing suggestions: when the health analyzer detects an issue, the agent doesn't just warn — it proposes a complete fix via the ReAct loop. The user sees a "Fix All Issues" button that triggers the agent to resolve every detected problem automatically. 96. [cite_start]Proactive suggestions: even without errors, the AI suggests optimizations: "This StandardScaler runs on 50 columns but only 3 are numeric. Consider selecting numeric columns first to improve performance." [cite: 1368-1372]

**Visible result**
Build a pipeline with a subtle error. Before clicking Run, see the health indicator turn yellow. Hover over the problematic edge and see the data shape artifact: "Column 'name' is type string but Random Forest expects numeric." Click "Fix" and watch the agent add a LabelEncoder block, reconnect, and re-validate. The health indicator turns green. [cite_start]Click Run - it works perfectly. [cite: 1376-1379]

---

## 13. Phase 3A: Desktop Companion with Local Agents (Weeks 19-23)

The Tauri desktop app now runs the agentic system locally. [cite_start]The ReAct loop, tool system, and knowledge base all work offline with local models. [cite: 1383-1384]

**Week 19-20: Tauri Shell & Local Execution** 97. Set up Tauri project wrapping the React frontend 98. Implement local Python detection and execution 99. Build local execution engine (Python on user's machine, not Docker) 100. [cite_start]File system access with native file picker [cite: 1386-1389]

**Week 21-22: Local Agentic AI** 101. Integrate local LLM (Phi-3-mini or CodeLlama-7B via Ollama) for AI operations 102. **NEW** Implement the full ReAct loop locally: the agent runs the same loop as cloud, but using the local model. Simple tasks (block generation for common modules, type validation) work entirely offline. 103. Implement the AI routing upgrade: with a local model available, the routing table shifts. More tasks go to Tier 2 (local), fewer to Tier 3 (cloud). The user can set a preference: "Prefer local" (slower but free) or "Prefer cloud" (faster but costs). 104. **NEW** Local knowledge base: store the knowledge base in SQLite on the user's machine. All patterns learned during local sessions are stored locally. Optionally sync to cloud. 105. Implement offline mode: when no internet, the app works with local AI only. [cite_start]Cloud features degrade gracefully. [cite: 1391-1404]

**Week 23: Package Manager & Environment Management** 106. Built-in package manager UI (search PyPI, install packages) 107. Virtual environment management 108. [cite_start]Auto-install when blocks require new packages [cite: 1406-1408] 109. **NEW V2.2** Offline PyPI module generation: when the desktop app has local AI (Ollama), PyPI dynamic module discovery works offline. The local model generates `ModuleDefinition` from cached PyPI metadata and package docstrings. Quality may be lower than cloud (reflected in confidence score), but users get infinite module access without internet.

---

## 14. Phase 3B: Collaboration, Sharing & MCP (Weeks 22-25)

[cite_start]V2 adds MCP (Model Context Protocol) support, allowing FlowCode to connect to external tools, databases, and services — following the same extensibility pattern used by Copilot and Antigravity. [cite: 1415]

**Week 22-23: User Accounts & Cloud Storage (Same as V1)** 109. Authentication (OAuth with GitHub, Google) 110. [cite_start]Cloud project storage with versioning [cite: 1417-1420]

**Week 24-25: Sharing, Community & MCP** 111. Shareable pipeline links (read-only view, clone to workspace) 112. Import/export as `.flowcode` JSON files 113. Community gallery (publish, browse, clone pipelines) 114. **NEW** MCP (Model Context Protocol) support:

**MCP Integration: Connecting FlowCode to the World**
MCP is an open protocol (created by Anthropic, adopted by Copilot) that lets AI agents connect to external tools and data sources. With MCP, FlowCode blocks can represent not just Python modules but external services:

- **Database blocks:** connect to PostgreSQL, MySQL, MongoDB and query data directly
- **API blocks:** call any REST API as part of the pipeline
- **Cloud storage blocks:** read/write to S3, GCS, Azure Blob
- **Monitoring blocks:** send metrics to Datadog, Prometheus
- **Custom MCP servers:** organizations can build their own tools that FlowCode agents can use

Implementation: Users add MCP server URLs in Settings. The agent discovers available tools from each server. New block category "External Services" appears in the module library with MCP-provided tools.

115. Shared knowledge bases: team members can opt into sharing their knowledge base patterns. This means the AI learns from the entire team's usage, not just one person's. [cite_start]Controlled via permissions. [cite: 1422-1442]

---

## 15. Phase 3C: VS Code Extension (Weeks 24-27)

The VS Code extension embeds the FlowCode canvas inside VS Code. [cite_start]V2 adds integration with Copilot's agent mode, so the two tools can work together. [cite: 1446-1447]

**Week 24-25: Extension Core** 116. Build VS Code extension with webview panel containing the canvas 117. File sync: watch workspace Python files 118. [cite_start]Code-to-canvas: right-click .py file "Visualize as FlowCode Pipeline" [cite: 1449-1453]

**Week 26-27: Deep Integration** 119. Bidirectional sync between VS Code editor and canvas 120. Integration with VS Code terminal for execution 121. Integration with VS Code Git panel 122. Publish to VS Code marketplace 123. **NEW** Copilot Agent Mode integration: when the user has Copilot, FlowCode's canvas can serve as a visual overlay for Copilot's agent work. When Copilot modifies Python files, the canvas updates. When the user modifies the canvas, Copilot sees the changes in the code files. 124. **NEW** FlowCode as a Copilot tool: register FlowCode operations (`create_block`, `connect_ports`, etc.) as MCP tools that Copilot can call. [cite_start]This means the user can tell Copilot: "Build an ML pipeline in FlowCode" and Copilot uses FlowCode's canvas as a tool. [cite: 1460-1468]

## 16. Parallel Work Streams (Updated)

Updated to include the Agentic Layer as a fourth stream. [cite_start]The new `@flowcode/agentic` package can be developed in parallel with the frontend and backend after Phase 0. [cite: 1473-1474]

| Week      | Stream 1 (Frontend)       | Stream 2 (AI/Backend) | Stream 3 (Runtime) | Stream 4 (Agentic)                |
| :-------- | :------------------------ | :-------------------- | :----------------- | :-------------------------------- |
| **1-3**   | Setup + Design + Search   | Schema + Module Index | CI/CD + Deploy     | Artifact types + Package skeleton |
| **4-5**   | Block rendering + Ports   | -                     | -                  | -                                 |
| **6-7**   | Connections + Polish      | AI block generation   | -                  | ReAct loop + Tool system          |
| **8-9**   | Code viewer panel         | AI validation         | Docker sandbox     | Confidence + Validation artifacts |
| **10-12** | Console + Inline previews | Code gen refinement   | Execution API      | Execution summary artifacts       |
| **13-15** | NL command bar UI         | NL-to-pipeline AI     | Pipeline streaming | Planner + Plan artifacts          |
| **14-17** | Export preview UI         | Package structure     | Docker/API export  | AI Knowledge base patterns        |
| **16-18** | Health indicators UI      | Pipeline analyzer     | Static analysis    | Data shape artifacts + Self-heal  |
| **19-23** | Tauri integration         | Local AI (Ollama)     | Local execution    | Local ReAct + SQLite              |
| **22-25** | Sharing UI + Gallery      | Auth + Cloud storage  | CDN + Caching      | MCP support + Shared knowledge    |
| **24-27** | VS Code webview           | Code-to-canvas AI     | Marketplace pub    | Local ReAct + SQLite knowledge    |
|           |                           |                       |                    | Copilot agent integration         |

[cite_start][cite: 1480-1535]

**Team Size Implications (Updated)**

- **Solo developer:** Follow Streams 1+2 linearly. Skip Stream 4 features initially — add them later. Timeline ~40 weeks.
- **Two developers:** Dev A on frontend (Stream 1), Dev B on AI + agentic (Streams 2+4). Shared infra (Stream 3). Timeline ~27 weeks.
- **Three developers:** Each takes a stream. Stream 4 splits between the AI and frontend devs. Maximum parallelism. Timeline ~27 weeks.
- **Four developers:** One per stream. Full parallel development. [cite_start]Timeline ~24 weeks. [cite: 1537-1542]

---

## 17. Tech Stack Summary (Updated)

| Component                  | Technology                                  | Why                                                                   |
| :------------------------- | :------------------------------------------ | :-------------------------------------------------------------------- |
| **Frontend Framework**     | React 18+ with TypeScript                   | Largest ecosystem, React Flow is React-native                         |
| **Canvas Library**         | React Flow (xyflow)                         | Best node-based editor for React, MIT license                         |
| **Styling**                | Tailwind CSS + Radix UI                     | Fast styling, accessible components                                   |
| **Code Editor**            | Monaco Editor                               | Same editor as VS Code, rich API                                      |
| **State Management**       | Zustand + immer                             | Simple, fast, great with React Flow                                   |
| **Build Tool**             | Vite                                        | Fast builds, native TypeScript                                        |
| **Backend**                | Node.js + Fastify                           | Fast, great WebSocket support                                         |
| **AI (Cloud)**             | Claude API (Anthropic)                      | Best at code understanding and generation                             |
| **AI (Local)**             | Ollama + Phi-3 / CodeLlama                  | Fast local inference, consumer hardware                               |
| **Agentic Framework**      | Custom (`@flowcode/agentic`)                | ReAct loop, tool system, artifact generation                          |
| **Knowledge Base (Cloud)** | PostgreSQL + Prisma                         | Structured patterns, user-scoped, encrypted                           |
| **Knowledge Base (Local)** | SQLite (via `better-sqlite3`)               | Fast local storage, works offline                                     |
| **MCP Client**             | MCP SDK (`@modelcontextprotocol/sdk`)       | Open protocol for external tool integration                           |
| **AI Abstraction**         | `AIProvider` interface in `@flowcode/types` | Swap/add LLMs without rewriting services. Claude first, others later. |
| **Rate Limiting**          | Fastify rate-limiter + Redis + PostgreSQL   | Per-user token tracking, quota enforcement, tier management           |
| **Execution Sandbox**      | Docker + WebSocket                          | Isolated, reproducible, scalable                                      |
| **Database**               | PostgreSQL + Prisma ORM                     | Reliable, type-safe queries                                           |
| **Auth**                   | Auth.js or Clerk                            | OAuth providers, minimal setup                                        |
| **Desktop**                | Tauri 2.0                                   | Lightweight, Rust backend                                             |
| **Monorepo**               | Turborepo                                   | Fast builds, shared packages                                          |
| **Deployment**             | Vercel + Railway                            | Easy, auto-scaling                                                    |

[cite_start][cite: 1546]

---

## 18. Risk Mitigation (Updated)

| Risk                                                 | Likelihood                 | Impact          | Mitigation                                                                                                                                                                                                                                                                                                                                                                |
| :--------------------------------------------------- | :------------------------- | :-------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **AI generates incorrect ports**                     | High                       | Medium          | Confidence scores warn users. Manual port editor as fallback. Knowledge base improves over time.                                                                                                                                                                                                                                                                          |
| **AI API costs too high / No quota system in place** | Medium / High (if skipped) | High / Critical | 3-tier routing: ~70% of operations never hit cloud API. Aggressive caching. Knowledge base reduces repeat queries. Per-user quota limits prevent runaway costs. BYOK tier for power users. Implement rate-limiter middleware in Phase 1B Week 8. Track tokens per user in PostgreSQL. Show quota indicator in UI. Without this, one user can drain the entire API budget. |
| **ReAct loop gets stuck**                            | Medium                     | Medium          | Max iteration limit (10). Timeout per step (5s). Graceful degradation: if loop fails, fall back to single-shot.                                                                                                                                                                                                                                                           |
| **Artifacts clutter the canvas**                     | Medium                     | Low             | Artifacts are collapsible. User can toggle visibility per type. Clean/minimal by default, detailed on hover.                                                                                                                                                                                                                                                              |
| **Knowledge base privacy concerns**                  | Low                        | High            | Knowledge base is user-scoped. No cross-user leakage. User can view and delete all stored patterns. Clear privacy policy.                                                                                                                                                                                                                                                 |
| **MCP server security**                              | Medium                     | Critical        | Allowlist/denylist for MCP servers. Sandboxed tool execution. No auto-trust of external servers.                                                                                                                                                                                                                                                                          |
| **Canvas performance with 100+ blocks**              | Medium                     | High            | React Flow virtualization. Lazy-load block details. Artifact tooltips render on hover only.                                                                                                                                                                                                                                                                               |
| **Execution sandbox security**                       | Medium                     | Critical        | Docker: no network, CPU/memory limits, auto-kill after timeout.                                                                                                                                                                                                                                                                                                           |
| **Scope creep**                                      | High                       | Critical        | This document prevents it. Stick to phases. Agentic features are woven in, not bolted on.                                                                                                                                                                                                                                                                                 |
| **Graph schema changes**                             | Medium                     | High            | Schema locked after Phase 0. Artifact schema is additive (new types don't break old ones).                                                                                                                                                                                                                                                                                |

[cite_start][cite: 1549]

---

## 19. Success Metrics Per Phase (Updated)

Binary checkboxes for each phase. [cite_start]New metrics marked with **NEW**. [cite: 1554]

**Phase 0: Foundation**

- [ ] New developer can clone, run one command, see the app in browser
- [ ] Graph schema has full TypeScript types and at least 5 unit tests
- [ ] Artifact types are defined and have Zod schemas with tests
- [ ] `AIProvider` interface defined in `@flowcode/types` with Claude as first implementation target
- [cite_start][ ] CI pipeline passes on every PR [cite: 1555-1560]

**Phase 1A: Core Canvas**

- [ ] Drag 5 blocks, connect them, undo/redo works, state persists on reload
- [cite_start][ ] Artifact overlay areas exist on blocks (empty but visible in dev mode) [cite: 1561-1563]

**Phase 1B: AI Integration**

- [ ] Search any top-100 PyPI package, get correct block within 3 seconds
- [ ] **NEW** Every AI-generated block shows a confidence score badge
- [ ] Connecting incompatible ports shows meaningful error message
- [ ] Validation report artifact appears in the artifact panel
- [ ] "Fix it" button on errors triggers the agentic loop and resolves the issue
- [ ] Rate limiter blocks requests when quota exceeded with clear message and upgrade prompt
- [cite_start][ ] **NEW** Quota indicator visible in UI showing tokens used vs. limit [cite: 1564-1569]

**Phase 1C: Code Gen + Execution (MVP)**

- [ ] Build 5-block ML pipeline, click Run, see correct output
- [ ] Export as .py file, run outside FlowCode, works
- [ ] **NEW** Execution summary artifact shows per-block timing and data shapes
- [ ] Predicted data shapes match actual shapes within 10% margin
- [cite_start][ ] At least 3 external testers have tried it and given feedback [cite: 1570-1575]

**Phase 2A: NL Builder**

- [ ] Type 1 sentence, get valid 3+ block pipeline within 5 seconds
- [ ] Plan artifact appears BEFORE building, user can approve/modify/cancel
- [ ] Streaming execution: blocks appear one by one with plan checkmarks
- [cite_start][ ] Follow-up refinements work without rebuilding entire pipeline [cite: 1578-1582]

**Phase 2B: Advanced Export**

- [ ] Export produces pip-installable Python package with passing tests
- [ ] Jupyter notebook export produces runnable .ipynb
- [cite_start][ ] **NEW** Export preview artifact shows full file tree before download [cite: 1583-1586]

**Phase 2C: Pipeline Health**

- [ ] Build broken pipeline - system detects error before Run
- [ ] Data shape artifacts appear on every edge showing predicted types and shapes
- [ ] "Fix All Issues" button resolves all detected problems via agentic loop
- [cite_start][ ] Proactive optimization suggestions appear for valid but improvable pipelines [cite: 1587-1589]

**Phase 3A: Desktop**

- [ ] Install Tauri app, disconnect from internet, build and run pipeline with local AI
- [ ] ReAct loop works locally (local model for block gen and validation)
- [cite_start][ ] Knowledge base persists in local SQLite between sessions [cite: 1590-1591]

**Phase 3B: Collaboration + MCP**

- [ ] Share pipeline link, recipient clones and runs it
- [ ] Add an MCP server, see its tools appear as blocks in the module library
- [cite_start][ ] **NEW** Build a pipeline that queries an external database via MCP and processes results [cite: 1592-1595]

**Phase 3C: VS Code Extension**

- [ ] Open .py file in VS Code, visualize as pipeline, add block, .py file updates
- [cite_start][ ] Tell Copilot "Build an ML pipeline in FlowCode" and it uses FlowCode's canvas [cite: 1596-1602]

**☑ After Phase 1C, you have a product.**
**After Phase 2A, you have a product that feels like magic.**
**After Phase 3, you have a platform.**

**Ship early. Ship often. Let users tell you what matters.**
[cite_start][cite: 1603-1605]
