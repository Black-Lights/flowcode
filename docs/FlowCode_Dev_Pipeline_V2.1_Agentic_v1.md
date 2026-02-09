# [cite_start]FlowCode - Development Pipeline V2.1 (Agentic) [cite: 715]
## [cite_start]FLOWCODE [cite: 716]
### [cite_start]AI-Powered Visual Pipeline Builder [cite: 717]
[cite_start]**Development Pipeline & Phase Plan** [cite: 718]
[cite_start]**Agentic AI + Quota Management + Multi-LLM Abstraction** [cite: 718]
[cite_start]**Version 2.1** [cite: 719]
[cite_start]**February 2026** [cite: 720]

### [cite_start]▲ Design Principle [cite: 721]
Every phase ends with something you can see, use, and demo. [cite_start]No phase is wasted. [cite: 722] [cite_start]If you stop at any phase, you still have a working product. [cite: 723]

### [cite_start]What Changed in V2.1 [cite: 724]
[cite_start]V2.0 incorporated agentic AI research (ReAct loop, verification artifacts, persistent knowledge base, MCP protocol). [cite: 725] [cite_start]V2.1 adds three critical missing pieces: (1) Per-user API quota management with tier system and BYOK support, (2) AIProvider interface abstraction for multi-LLM support from Day 1, (3) Multi-agent upgrade path documentation. [cite: 726] [cite_start]All additions are woven into existing phases - no timeline changes. [cite: 727]

---

## [cite_start]Table of Contents [cite: 730]
1. [cite_start]Project Overview & Vision (Updated) [cite: 731]
2. [cite_start]Agentic AI Architecture: How FlowCode's AI Works [cite: 732]
3. [cite_start]Competitive Landscape: Copilot vs Antigravity vs FlowCode [cite: 733]
4. [cite_start]Architecture Overview (Updated) [cite: 734]
5. [cite_start]Development Phases at a Glance [cite: 735]
6. [cite_start]Phase 0: Foundation (Weeks 1-3) [cite: 736]
7. [cite_start]Phase 1A: Core Canvas & Block System (Weeks 4-7) [cite: 737]
8. [cite_start]Phase 1B: AI Integration with Agentic Loop (Weeks 6-9) [cite: 738]
9. [cite_start]Phase 1C: Code Generation & Execution (Weeks 8-12) [cite: 739]
10. [cite_start]Phase 2A: Agentic NL Pipeline Builder (Weeks 13-15) [cite: 740]
11. [cite_start]Phase 2B: Advanced Export System (Weeks 14-17) [cite: 741]
12. [cite_start]Phase 2C: Pipeline Health & Verification Artifacts (Weeks 16-18) [cite: 742]
13. [cite_start]Phase 3A: Desktop Companion with Local Agents (Weeks 19-23) [cite: 743]
14. [cite_start]Phase 3B: Collaboration, Sharing & MCP (Weeks 22-25) [cite: 744]
15. [cite_start]Phase 3C: VS Code Extension (Weeks 24-27) [cite: 745]
16. [cite_start]Parallel Work Streams [cite: 746]
17. [cite_start]Tech Stack Summary (Updated) [cite: 747]
18. [cite_start]Risk Mitigation (Updated) [cite: 748]
19. [cite_start]Success Metrics Per Phase (Updated) [cite: 749]

---

## [cite_start]1. Project Overview & Vision (Updated) [cite: 753]
[cite_start]FlowCode is a hybrid web + desktop application that lets developers build working code pipelines visually by placing, configuring, and connecting module blocks on an infinite canvas powered by an agentic AI system that understands what each block does, generates the underlying code, validates connections, and builds entire pipelines from plain English. [cite: 754]

[cite_start]**What makes FlowCode different from every other tool** [cite: 755]
* Visual-first architecture: the pipeline diagram IS the program. [cite_start]Not a visualization of code the actual source of truth. [cite: 756]
* [cite_start]Agentic AI backbone: the AI uses a ReAct (Reason + Act) loop, planning multi-step operations, executing them, observing results, and iterating. [cite: 757] Not single-shot responses. [cite_start]Verification artifacts: when AI builds or modifies a pipeline, it produces visible, reviewable artifacts (plans, data shape predictions, confidence scores) that let you trust without reading raw tool calls. [cite: 758]
* [cite_start]Persistent knowledge base: the system learns from your patterns which blocks you use together, which connections you make, which parameters you set. [cite: 759] [cite_start]It gets smarter over time. [cite: 760]
* Dynamic block generation: blocks are not pre-built. [cite_start]AI creates them on-the-fly from any library or module. [cite: 761]
* [cite_start]Bidirectional: visual changes update code, code changes update the visual canvas. [cite: 762]
* [cite_start]Real execution: pipelines run in a sandbox, not just visual diagrams. [cite: 763]
* [cite_start]MCP support (Phase 3): connect to external tools, databases, APIs, and services through the Model Context Protocol. [cite: 764]

[cite_start]**Where FlowCode sits in the landscape** [cite: 765]
[cite_start]GitHub Copilot and Google Antigravity are agentic coding tools that operate at the text/code level. [cite: 766] FlowCode operates at the architecture level. [cite_start]Users see data flow, connections, and structure visually. [cite: 767] [cite_start]This is our moat no existing tool combines visual pipeline building with agentic AI that understands and generates code contextually. [cite: 768]

---

## [cite_start]2. Agentic AI Architecture: How FlowCode's AI Works [cite: 772]
This section defines the AI system architecture that powers FlowCode. [cite_start]It is based on research into agentic AI patterns, GitHub Copilot's agent mode, and Google Antigravity's multi-agent orchestration. [cite: 772, 773]

### [cite_start]2.1 The ReAct Loop (Reason + Act) [cite: 774]
Every AI operation in FlowCode uses the ReAct pattern. [cite_start]This is the same pattern used by Copilot Agent Mode and Antigravity's agents. [cite: 775] [cite_start]Instead of single-shot prompt-response, the AI operates in a loop: [cite: 776]

* [cite_start]User Request (e.g., "Build an ML pipeline for sentiment analysis") [cite: 777]
* [cite_start]REASON: AI analyzes the request and current canvas context "I need: data loader, text preprocessor, tokenizer, model trainer, evaluator. Let me plan the pipeline." [cite: 778]
* [cite_start]PLAN: AI creates an execution plan (visible as an Artifact) [cite: 779]
    * [cite_start]Step 1: Create data loader block for CSV [cite: 780]
    * [cite_start]Step 2: Create text preprocessing block [cite: 781]
    * [cite_start]Step 3: Create tokenizer block [cite: 782]
    * [cite_start]Step 4: Create model training block (BERT/LogReg) [cite: 783]
    * [cite_start]Step 5: Create evaluation block [cite: 784]
    * [cite_start]Step 6: Connect all blocks [cite: 785]
    * [cite_start]Step 7: Validate all connections [cite: 786]
    * [cite_start]Step 8: Generate and verify code [cite: 787]
* [cite_start]ACT: AI executes each step [cite: 788] [cite_start]Creates blocks, places them, draws connections [cite: 789]
* [cite_start]OBSERVE: AI checks the result [cite: 790] [cite_start]"Connection between tokenizer and model has type mismatch." [cite: 791]
* [cite_start]REASON: AI adjusts [cite: 792] "I need a tensor conversion block between tokenizer and model." [cite_start]ACT: AI adds the missing block and reconnects [cite: 793]
* [cite_start]OBSERVE: AI verifies again [cite: 794] [cite_start]"All connections valid. Code generates. Static analysis passes." [cite: 795]
* [cite_start]COMPLETE: Present the finished pipeline with verification artifacts [cite: 796]

### [cite_start]2.2 Verification Artifacts [cite: 797]
[cite_start]Inspired by Google Antigravity's artifact system, every significant AI operation in FlowCode produces verification artifacts - visible, reviewable objects that let the user understand and trust what the AI did without reading raw code or tool calls. [cite: 800]

| Artifact Type | When Produced | What It Shows | User Action |
| :--- | :--- | :--- | :--- |
| Plan Artifact | Before NL pipeline creation | Step-by-step plan of what the AI will build, with reasoning for each decision | Approve, modify, or reject before execution begins |
| Data Shape Artifact Validation Report | After pipeline built/modified After connections drawn | Predicted data types, shapes, and row counts at each connection point in the pipeline Per-connection validation results: OK/warning/error with explanations and suggested fixes | Review to catch logical errors before running Click suggestions to auto-apply fixes |
| Code Preview Artifact | Before execution | Generated Python code with highlighted sections mapping to visual blocks | Review code quality before running |
| Execution Summary Confidence Score | After Run completes On every AI-generated block | Actual vs predicted data shapes, execution time per block, memory usage, any warnings 0-100% confidence in port definitions, based on module documentation coverage | Compare with predictions to build trust Low confidence blocks show manual edit prompt |
[cite_start][cite: 801]

[cite_start]**Why Artifacts Matter** [cite: 802]
[cite_start]Both Copilot and Antigravity found that users lose trust when AI does things they cannot verify. [cite: 803] Copilot shows every tool call (too much detail). [cite_start]Old chatbots show only the result (too little). [cite: 804] [cite_start]Antigravity's artifacts hit the sweet spot: structured, scannable summaries that let you verify without drowning in details. [cite: 805] [cite_start]FlowCode's verification artifacts follow this same principle but are displayed ON the canvas, inline with the visual pipeline. [cite: 806]

### [cite_start]2.3 Persistent Knowledge Base [cite: 807]
[cite_start]Inspired by Antigravity's persistent knowledge system, FlowCode's AI learns from user behavior over time. [cite: 808] [cite_start]This is not just caching it is pattern recognition. [cite: 809]

[cite_start]**What gets stored** [cite: 810]
* [cite_start]Block co-occurrence patterns: "When this user uses pandas.read_csv, they almost always follow it with pandas.DataFrame.dropna and then sklearn.model_selection.train_test_split." [cite: 811, 812]
* [cite_start]Parameter preferences: "This user always sets test_size = 0.2 and random_state = 42 on train_test_split." [cite: 813]
* [cite_start]Connection patterns: "In this project, DataFrames always flow through a StandardScaler before reaching any model." [cite: 818]
* [cite_start]Error resolutions: "Last time the user connected a text column to Random Forest, they resolved it by adding LabelEncoder. Remember this for next time." [cite: 819]
* [cite_start]Custom block configurations: "The user created a custom preprocessing block with specific column selections. Save the full configuration." [cite: 820]

[cite_start]**How it is used** [cite: 821]
* [cite_start]When generating blocks, the AI pre-fills parameters based on the user's past preferences. [cite: 822]
* [cite_start]When the NL builder creates a pipeline, it uses co-occurrence patterns to choose blocks the user actually likes. [cite: 823]
* [cite_start]When suggesting fixes for connection errors, it prioritizes solutions the user has used before. [cite: 824]
* [cite_start]Auto-suggestions appear on the canvas: "You usually add StandardScaler here. Add it?" [cite: 825]

[cite_start]**Storage** [cite: 826]
* Cloud: stored in PostgreSQL per user account (encrypted at rest). [cite_start]Desktop: stored in local SQLite database. [cite: 827]
* Maximum size: 50MB per user. [cite_start]Old patterns decay (least recently used pruning). [cite: 828]
* [cite_start]User can view, edit, and delete their knowledge base from Settings. [cite: 829]

### [cite_start]2.4 Multi-Model Routing with Intelligence Tiers [cite: 830]
[cite_start]FlowCode uses different AI models for different tasks, routing to the most appropriate model based on complexity, latency requirements, and cost. [cite: 831] [cite_start]This is the same approach used by both Copilot (which lets users switch models) and Antigravity (which supports Gemini 3 Pro, Claude, and GPT-OSS per task). [cite: 832]

| Task | Tier 1: Rules Engine (0ms) | Tier 2: Local Model (<200ms) | Tier 3: Cloud API (<3s) |
| :--- | :--- | :--- | :--- |
| Port type checking | String→ String = OK | Fallback for ambiguous types |  |
| Basic validation | Required ports filled? | Semantic compatibility check |  |
| Block generation |  | Simple modules (top 50) | Complex/unknown modules |
| Connection validation | Type matching | Semantic analysis | Full pipeline context analysis |
| Code generation glue |  | Simple type conversions | Complex adapters/transforms |
| NL to pipeline |  |  | Always cloud (complex reasoning) |
| Pipeline analysis |  | Basic static checks | Full semantic + prediction |
| Error diagnosis | Pattern match known errors | Similar error lookup | Novel error analysis |
[cite_start][cite: 833, 835]

[cite_start]**Cost Optimization** [cite: 838]
[cite_start]The tiered approach means ~70% of AI operations never hit the cloud API. [cite: 839] Type checking and basic validation are instant (rules engine). [cite_start]Simple block generation and semantic checks use the local model (free, fast). [cite: 840] Only complex reasoning tasks use the Claude API. [cite_start]For a typical session of building a 10-block pipeline, this results in approximately 3-5 API calls instead of 30-50, reducing cost by -85%. [cite: 841]

### [cite_start]2.5 The Agentic Tool System [cite: 842]
[cite_start]Following the pattern established by Copilot Agent Mode (where the LLM has tools like read_file, edit_file, run_in_terminal), FlowCode's AI agent has its own tool system. [cite: 843] [cite_start]These are the actions the AI can take on the canvas: [cite: 844]

| Tool Name | What It Does | Used By |
| :--- | :--- | :--- |
| create_block | Creates a new block on the canvas with AI-generated ports | Block generation, NL builder |
| remove_block | Removes a block (moves to cache) | NL builder, pipeline editor |
| connect_ports | Draws an edge between two ports | NL builder, auto-connect |
| disconnect_ports | Removes an edge | NL builder, error resolution |
| update_parameters | Sets parameter values on a block | NL builder, auto-config |
| validate_connection | Checks if a connection is valid | Connection validation |
| validate_pipeline | Runs full pipeline analysis | Pipeline health |
| generate_code | Transpiles the graph to Python | Code generation |
| predict_data_shape | Predicts output shape at a connection | Data shape artifacts |
| suggest_fix | Proposes a fix for a validation error | Error resolution |
| search_modules | Searches the module library | NL builder |
| read_knowledge_base | Retrieves user patterns | All AI operations |
| write_knowledge_base | Stores new patterns | After user actions |
| create_artifact | Produces a verification artifact | All significant operations |
[cite_start][cite: 845]

[cite_start]Each tool has a typed input/output schema defined in @flowcode/types. [cite: 849] [cite_start]The AI agent calls tools through the same interface regardless of whether the agent is cloud-based (Claude API) or local (Phi-3/CodeLlama). [cite: 850] [cite_start]The tool layer is framework-agnostic. [cite: 851]

---

## [cite_start]3. Competitive Landscape: Copilot vs Antigravity vs FlowCode [cite: 854]
[cite_start]Understanding how FlowCode relates to the two major agentic coding platforms ensures we build something complementary, not competitive. [cite: 855] [cite_start]Each tool solves a different part of the development experience. [cite: 856]

### [cite_start]3.1 Architecture Comparison [cite: 857]

| Dimension | GitHub Copilot | Google Antigravity | FlowCode |
| :--- | :--- | :--- | :--- |
| Primary interface | Text editor with AI sidebar | Editor + Agent Manager dashboard | Visual canvas + code panel |
| AI paradigm | Single agent, ReAct loop with tools | Multi-agent parallel orchestration | Single agent with agentic tool system |
| How you describe work | Natural language in chat/agent mode | NL tasks assigned to spawned agents | Visual connections + NL command bar |
| What AI controls | File edits + terminal commands | Code, terminal, browser, multi-agent | Block gen, validation, code gen, canvas |
| Execution model | Your local env or GitHub Actions | Agent sandbox environments | Docker sandbox or local Python |
| Output format | Code diffs in files | Artifacts: plans, screenshots, recordings | Visual pipeline + generated code + artifacts |
| Verification method | See every tool call (verbose) | Structured artifacts (scannable) | Canvas-inline artifacts (visual) |
| Multi-model support | GPT4o-, Claude, Gemini selectable | Gemini 3, Claude, GPT-OSS per task | Claude cloud + local model per task tier |
| Memory/learning | Custom instructions + session memory | Persistent knowledge base | Persistent knowledge base + block cache |
| MCP support | Yes, extensible via MCP servers | No (uses its own tool system) | Phase 3: MCP for external tool access |
| VS Code integration | Native (it IS a VS Code extension) | Fork of VS Code (separate app) | Phase 3C: VS Code extension |
| Core innovation | Massive user base, deep IDE integration | Multi-agent orchestration + artifacts | Visual pipeline = code (architecture view) |
[cite_start][cite: 858]

### [cite_start]3.2 FlowCode's Unique Position [cite: 859]
Copilot and Antigravity both operate at the code/text level. [cite_start]They are incredibly powerful for editing files, refactoring code, and implementing features. [cite: 860] [cite_start]But neither of them gives the user a visual, architectural understanding of their system. [cite: 861]

[cite_start]**FlowCode's Moat: Architecture Visibility** [cite: 865]
[cite_start]Copilot can edit 10 files at once, but you cannot see how those files relate to each other. [cite: 866] [cite_start]Antigravity can spawn 5 agents to build different parts, but you cannot see the data flow between their outputs. [cite: 867] FlowCode shows the ENTIRE pipeline as a visual graph. [cite_start]Every data flow, every connection, every transformation is visible at a glance. [cite: 868] [cite_start]This makes FlowCode the ideal tool for DESIGNING systems, while Copilot and Antigravity are better for IMPLEMENTING them. [cite: 869] [cite_start]Future opportunity: FlowCode as the visual manager layer that spawns Copilot/Antigravity agents for implementation. [cite: 870]

### [cite_start]3.3 What We Adopted from Each [cite: 871]
[cite_start]**From GitHub Copilot Agent Mode** [cite: 872]
* [cite_start]The ReAct tool loop: our AI agent uses the same reason-act-observe-iterate pattern for all complex operations. [cite: 873]
* [cite_start]Tool system with typed schemas: each tool (create_block, validate_connection, etc.) has explicit descriptions that the LLM uses to decide when and how to call them. [cite: 874]
* [cite_start]Custom instructions integration: our .github/copilot-instructions.md setup ensures Copilot and FlowCode developers produce consistent code. [cite: 875]
* [cite_start]MCP protocol support (Phase 3): allowing FlowCode to connect to external data sources and services. [cite: 876]

[cite_start]**From Google Antigravity** [cite: 877]
* [cite_start]Verification artifacts: structured, scannable summaries of AI work (plans, data shapes, confidence) displayed on the canvas, not as raw tool calls. [cite: 878]
* [cite_start]Persistent knowledge base: the AI learns user patterns over time and uses them to improve suggestions and generation quality. [cite: 879]
* [cite_start]Agent Manager paradigm: the NL command bar in Phase 2A functions like Antigravity's Manager View a task-oriented interface where you describe outcomes, not implementations. [cite: 880, 881]
* [cite_start]Configurable autonomy: users can set how much the AI does independently vs. how much requires approval (full auto, review-first, manual). [cite: 882]

---

## [cite_start]4. Architecture Overview (Updated) [cite: 886]
[cite_start]The system has five main layers (updated from four in V1 to include the Agentic Layer). [cite: 887]

| Layer | Technology | Responsibility |
| :--- | :--- | :--- |
| Frontend (Canvas) | React + React Flow (xyflow) | Visual canvas, block rendering, connections, sidebar panels, artifact display |
| Agentic Layer (NEW) | ReAct loop + Tool System | Plans, executes, and iterates on all AI operations. Manages tool calls, artifacts, and knowledge base. |
| AI Service | Claude API + local models (Ollama) | Block generation, validation, NL-to-pipeline, pipeline analysis, code generation glue |
| Code Engine | Custom transpiler (TypeScript) | Converts visual graph to executable Python, manages imports and dependencies |
| Runtime | Docker sandbox/Pyodide | Executes generated code, streams output, manages state |
[cite_start][cite: 888]

[cite_start]**Key Architectural Insight: The Graph + Artifacts Are the Source of Truth** [cite: 889]
[cite_start]The core data model now has TWO primary structures: [cite: 890]
1. FlowGraph (DAG): the pipeline itself nodes, edges, ports, parameters. The canvas renders it. [cite_start]The code engine compiles it. [cite: 891] [cite_start]The AI reads and writes to it. [cite: 892]
2. [cite_start]ArtifactStore: the collection of verification artifacts produced by AI operations - plans, validations, predictions, summaries. [cite: 893] [cite_start]Displayed inline on the canvas. [cite: 894]
Both are serialized as JSON. Both have TypeScript types in @flowcode/types. [cite_start]Both are versioned. [cite: 895] [cite_start]This separation means the canvas can display the pipeline AND the AI's reasoning about the pipeline simultaneously. [cite: 896]

### [cite_start]4.1 Agentic Layer Detail [cite: 897]
[cite_start]The Agentic Layer sits between the frontend and the AI service. [cite: 898] [cite_start]It orchestrates all AI interactions, manages the ReAct loop, produces artifacts, and reads/writes the knowledge base. [cite: 899] [cite_start]It is the "brain" of FlowCode. [cite: 900]

[cite_start]**Future: Multi-Agent Upgrade Path** [cite: 901]
FlowCode V2 uses a single agent with tools. [cite_start]This is deliberate - our canvas is one shared graph, and multiple agents mutating it in parallel creates race conditions. [cite: 902] [cite_start]However, the architecture is designed for a future multi-agent upgrade. [cite: 903] [cite_start]The tool system is agent-agnostic: any number of agents can call the same ToolRegistry. [cite: 904] [cite_start]When ready, multi-agent scenarios include: Agent A builds the pipeline while Agent B analyzes it in parallel. [cite: 905] [cite_start]Agent A generates blocks while Agent B validates connections in real-time. [cite: 906] [cite_start]Different agents specialize in different domains (data science agent vs. DevOps agent). [cite: 907] [cite_start]The upgrade path: add an AgentOrchestrator that spawns multiple AgentLoop instances with task-scoped graph locks (copy-on-write for each agent, merge results). [cite: 908] [cite_start]No tool rewrites required. [cite: 909]

```text
[cite_start]packages/agentic/ [cite: 913]
[cite_start]├── src/ [cite: 914]
[cite_start]│   ├── agent.ts [cite: 915]               # [cite_start]NEW package in monorepo [cite: 937] [cite_start]Core ReAct loop implementation [cite: 938]
[cite_start]│   ├── planner.ts [cite: 916]             # [cite_start]Breaks NL requests into step plans [cite: 939]
[cite_start]│   ├── executor.ts [cite: 917]            # [cite_start]Executes plan steps by calling tools [cite: 940]
[cite_start]│   ├── observer.ts [cite: 918]            # [cite_start]Evaluates results and decides next action [cite: 941]
[cite_start]│   ├── tools/ [cite: 919]                 # [cite_start]Tool implementations [cite: 942]
[cite_start]│   │   ├── create-block.ts [cite: 920]
[cite_start]│   │   ├── connect-ports.ts [cite: 921]
[cite_start]│   │   ├── validate-connection.ts [cite: 922]
[cite_start]│   │   ├── validate-pipeline.ts [cite: 923]
[cite_start]│   │   ├── generate-code.ts [cite: 924]
[cite_start]│   │   ├── predict-data-shape.ts [cite: 925]
[cite_start]│   │   ├── search-modules.ts [cite: 925]
[cite_start]│   │   └── knowledge-base.ts [cite: 926]
[cite_start]│   ├── artifacts/ [cite: 927]             # [cite_start]Artifact generation [cite: 943]
[cite_start]│   │   ├── plan-artifact.ts [cite: 928]
[cite_start]│   │   ├── validation-report.ts [cite: 929]
[cite_start]│   │   ├── data-shape-artifact.ts [cite: 929]
[cite_start]│   │   ├── execution-summary.ts [cite: 930]
[cite_start]│   │   └── confidence-score.ts [cite: 931]
[cite_start]│   ├── knowledge/ [cite: 932]             # [cite_start]Knowledge base [cite: 944]
[cite_start]│   │   ├── knowledge-store.ts [cite: 933] # [cite_start]CRUD operations [cite: 945]
[cite_start]│   │   ├── pattern-extractor.ts [cite: 934] # [cite_start]Learns from user actions [cite: 946]
[cite_start]│   │   └── pattern-applier.ts [cite: 935] # [cite_start]Applies patterns to suggestions [cite: 947]
[cite_start]│   └── router.ts [cite: 936]              # [cite_start]Routes tasks to correct AI tier [cite: 948]
```

---

## [cite_start]5. Development Phases at a Glance [cite: 952]
The phase structure is unchanged from V1. [cite_start]The agentic AI features are woven into the existing phases at the right points. [cite: 953] [cite_start]New additions are marked with NEW [cite: 954]

| Phase | Timeline | Deliverable You Can See | Agentic Addition |
| :--- | :--- | :--- | :--- |
| Phase 0 | Weeks 1-3 | Project repo, design system, graph + artifact schema | Artifact types in graph schema |
| Phase 1A | Weeks 4-7 | Drag blocks, place on canvas, connect with lines | (no AI yet) |
| Phase 1B | Weeks 6-9 | AI generates block ports, validates connections | ReAct loop, confidence scores, validation artifacts |
| Phase 1C | Weeks 8-12 | Click Run, see Python execute, view output | Execution summary artifacts |
| Phase 2A | Weeks 13-15 | Type a sentence, full pipeline appears on canvas | Plan artifacts, streaming agent execution, configurable autonomy |
| Phase 2B | Weeks 14-17 | Export full Python package with proper structure | AI uses knowledge base for structure decisions |
| Phase 2C | Weeks 16-18 | Health indicators, error prediction | Full verification artifact system, data shape predictions |
| Phase 3A | Weeks 19-23 | Tauri app with local execution, local AI | Local knowledge base in SQLite, local agent execution |
| Phase 3B | Weeks 22-25 | Share pipeline links, community gallery | MCP protocol support, shared knowledge bases |
| Phase 3C | Weeks 24-27 | FlowCode canvas inside VS Code | Integration with Copilot's agent mode |
[cite_start][cite: 955-1002]

[cite_start]☑ The Golden Rule (Unchanged) [cite: 1003]
After Phase 1C (week 12), you have a COMPLETE working product. [cite_start]Everything after that is enhancement. [cite: 1004] You could launch at Phase 1C. [cite_start]The agentic features make it better, but the core product works without them. [cite: 1005]

## [cite_start]6. Phase 0: Foundation (Weeks 1-3) [cite: 1009]
[cite_start]Phase 0 is unchanged from V1 except for one critical addition: the graph schema now includes Artifact types, and the monorepo includes the new @flowcode/agentic package structure. [cite: 1010]

[cite_start]**Week 1: Project Setup (Same as V1)** [cite: 1011]
1. [cite_start]Initialize monorepo using Turborepo (holds frontend, backend, shared packages) [cite: 1012]
2. [cite_start]Set up React project with TypeScript, Vite, and Tailwind CSS [cite: 1013]
3. [cite_start]Install and configure React Flow (xyflow) with a basic empty canvas [cite: 1014]
4. [cite_start]Set up Node.js/Fastify backend [cite: 1015]
5. [cite_start]Configure ESLint, Prettier, Husky pre-commit hooks [cite: 1016]
6. [cite_start]Set up CI/CD pipeline (GitHub Actions) [cite: 1017]
7. [cite_start]Deploy frontend to Vercel, backend to Railway [cite: 1018]
8. [cite_start]NEW Create the @flowcode/agentic package skeleton (empty, but structure in place for Phase 1B) [cite: 1019]

[cite_start]**Week 2: Graph Schema & Design System (Updated)** [cite: 1020]
9. [cite_start]Define the core graph schema in TypeScript (same as V1) [cite: 1021]
10. [cite_start]NEW Add Artifact types to the graph schema: [cite: 1022]

```typescript
[cite_start]// packages/types/src/artifacts.ts [cite: 1023]
[cite_start]interface Artifact { [cite: 1024]
  [cite_start]id: string; [cite: 1026]
  [cite_start]type: ArtifactType; [cite: 1027]
  [cite_start]createdAt: string; [cite: 1027]
  relatedNodeIds: string[]; [cite_start]// which blocks this artifact relates to [cite: 1028, 1031]
  relatedEdgeIds: string[]; [cite_start]// which connections this artifact relates to [cite: 1029, 1032]
  data: ArtifactData; [cite_start]// type-specific payload [cite: 1030, 1033]
  status: 'pending' | 'completed' | [cite_start]'failed'; [cite: 1034, 1036]
[cite_start]} [cite: 1025]

[cite_start]type ArtifactType = [cite: 1035]
  | 'plan' | 'validation-report' | [cite_start]'data-shape' [cite: 1037]
  | 'code-preview' | 'execution-summary' | [cite_start]'confidence-score'; [cite: 1038]

[cite_start]interface PlanArtifact extends Artifact { [cite: 1039]
  [cite_start]type: 'plan'; [cite: 1040]
  [cite_start]data: { [cite: 1041]
    [cite_start]steps: PlanStep[]; [cite: 1042]
    [cite_start]reasoning: string; [cite: 1043]
    [cite_start]estimatedBlocks: number; [cite: 1045]
    [cite_start]estimatedConnections: number; [cite: 1046]
  [cite_start]}; [cite: 1047]
[cite_start]} [cite: 1048]

[cite_start]interface DataShapeArtifact extends Artifact { [cite: 1049]
  [cite_start]type: 'data-shape'; [cite: 1050]
  [cite_start]data: { [cite: 1051]
    [cite_start]edgeId: string; [cite: 1054]
    predictedType: string; [cite_start]// e.g., 'DataFrame [50000 rows x 12 cols]' [cite: 1056, 1057]
    predictedColumns?: string[]; [cite_start]// column names if DataFrame [cite: 1059]
    confidence: number; [cite_start]// 0-1 [cite: 1058, 1060]
  [cite_start]}; [cite: 1052]
[cite_start]} [cite: 1053]
```

11. [cite_start]Build the design system: color palette, typography, spacing, component library [cite: 1061]
12. [cite_start]NEW Include artifact display components in the design system: ArtifactCard, PlanViewer, Confidence Bar, DataShape Tooltip [cite: 1062]
13. [cite_start]Set up Storybook for visual component testing [cite: 1063]

[cite_start]**AIProvider Interface Abstraction (Added in V2.1)** [cite: 1064]
[cite_start]Define the AIProvider interface in @flowcode/types during Week 2. This is a 2-hour investment that prevents a full rewrite later when you need to support multiple LLMs. [cite: 1065] [cite_start]All AI calls go through this interface [cite: 1066] [cite_start]never call Claude/OpenAI/Gemini APIs directly from services. [cite: 1067]

```typescript
[cite_start]// packages/types/src/ai/provider.ts [cite: 1068]
[cite_start]interface AIProvider { [cite: 1069]
  readonly id: string; [cite_start]// 'claude', 'openai', 'gemini', 'local' [cite: 1070, 1072]
  readonly name: string; [cite_start]// 'Claude Opus 4.6', 'GPT-5.2', etc. [cite: 1071, 1072]
  readonly tier: 'cloud' | [cite_start]'local'; [cite: 1073]
  readonly costPerToken: number; [cite_start]// for quota tracking [cite: 1074]

  [cite_start]generateBlock(req: AIBlockGenRequest): Promise<AIBlockGenResponse>; [cite: 1075]
  [cite_start]validateConnection(req: AIValidationRequest): Promise<AIValidationResponse>; [cite: 1076]
  [cite_start]generatePipeline(req: AINLRequest): Promise<FlowGraph>; [cite: 1077]
  [cite_start]analyzePipeline(req: AIAnalysisRequest): Promise<AIAnalysisResponse>; [cite: 1078]
  [cite_start]generateCode(req: AICodeGenRequest): Promise<string>; [cite: 1079]
[cite_start]} [cite: 1080]

[cite_start]// packages/ai-client/src/providers/ [cite: 1081]
[cite_start]// claude-provider.ts     Phase 1B (implement first) [cite: 1083, 1084]
[cite_start]// openai-provider.ts     Add when needed (post-launch) [cite: 1086, 1087]
[cite_start]// gemini-provider.ts     Add when needed (post-launch) [cite: 1089, 1090]
[cite_start]// local-provider.ts      Phase 3A (Ollama/llama.cpp) [cite: 1092, 1093]

[cite_start]// packages/ai-client/src/router.ts [cite: 1094]
[cite_start]// Routes tasks to the right provider based on: [cite: 1097]
[cite_start]// 1. Task complexity (simple local, complex cloud) [cite: 1099, 1100]
[cite_start]// 2. User preference (Settings: 'Prefer local' vs 'Prefer cloud') [cite: 1102]
[cite_start]// 3. Availability (if cloud is down, fall back to local) [cite: 1104]
[cite_start]// 4. User's API key config (BYOK uses their key provider) [cite: 1106, 1107]
```

[cite_start]**Why Define This in Phase 0 (Not Later)** [cite: 1108]
[cite_start]If you call the Claude API directly in your services, switching to GPT or Gemini later means rewriting every call site. [cite: 1109] [cite_start]If you call through AIProvider, adding a new model is just one new file that implements the interface. [cite: 1110] [cite_start]Commercial AI products support multiple models for 3 reasons: [cite: 1111]
* [cite_start]Cost: route cheap tasks to cheaper models (Gemini Flash < Claude Haiku < Claude Opus) [cite: 1112]
* [cite_start]Reliability: if Claude is down, auto-fall back to GPT or Gemini [cite: 1113]
* [cite_start]User choice: enterprise customers may require specific providers for compliance You only IMPLEMENT Claude in Phase 1B. [cite: 1114] [cite_start]But the interface exists from Day 1. [cite: 1115]

[cite_start]**Week 3: Module Library & Search Index (Same as V1)** [cite: 1116]
14. [cite_start]Build the module library index (top 50 data science packages) [cite: 1117]
15. [cite_start]Build the search UI sidebar with category filters [cite: 1118]
16. [cite_start]Implement drag-from-sidebar-to-canvas with placeholder blocks [cite: 1119]
17. [cite_start]Implement the block cache tray [cite: 1120]
18. [cite_start]NEW Add knowledge base schema to the database (empty tables, ready for Phase 2) [cite: 1121]

[cite_start]**Visible result after Phase 0** [cite: 1122]
[cite_start]Same as V1: blank canvas, search works, drag blocks creates placeholders, cache tray works. [cite: 1123] Additionally: Storybook shows ArtifactCard and ConfidenceBar components. [cite_start]Graph schema tests cover Artifact types. [cite: 1124] [cite_start]The @flowcode/agentic package exists in the monorepo (empty but importable). [cite: 1125]

---

## [cite_start]7. Phase 1A: Core Canvas & Block System (Weeks 4-7) [cite: 1129]
Phase 1A is essentially unchanged from V1. [cite_start]No AI is involved yet. [cite: 1130] [cite_start]This phase builds the visual canvas, block rendering, port system, and connection drawing. [cite: 1131] [cite_start]The only addition is a placeholder for artifact display. [cite: 1132]

[cite_start]**Week 4-5: Block Rendering & Port System (Same as V1)** [cite: 1133]
19. [cite_start]Design and implement the block component with header, body, and ports [cite: 1134]
20. [cite_start]Implement the port system with colored circles (type-based colors) [cite: 1135]
21. [cite_start]Implement expand/collapse for blocks (show all vs common ports) [cite: 1136]
22. [cite_start]Build the parameter configuration panel (right-side panel) [cite: 1137]
23. [cite_start]Port definitions are hardcoded for top 20 modules (AI replaces this in Phase 1B) [cite: 1138]
24. [cite_start]Add an empty artifact overlay area on each block (invisible until Phase 1B populates it with confidence scores) [cite: 1140]

[cite_start]**Week 6-7: Connection System & Canvas Polish (Same as V1)** [cite: 1141]
25. [cite_start]Implement edge drawing with snap-to-valid-ports [cite: 1142]
26. [cite_start]Implement basic type checking on connections (no AI yet) [cite: 1143]
27. [cite_start]Implement edge styling (bezier curves, colored by type, animated during execution) [cite: 1144]
28. [cite_start]Add canvas controls: minimap, zoom, fit-to-view, grid snapping [cite: 1145]
29. [cite_start]Add undo/redo, keyboard shortcuts, auto-save [cite: 1146]
30. [cite_start]NEW Add an artifact panel slot at the bottom of the canvas (empty, will show validation reports in Phase 1B) [cite: 1147]

[cite_start]**Visible result after Phase 1A** [cite: 1148]
[cite_start]Fully interactive canvas: drag modules, connect outputs to inputs, see type errors, undo/redo, auto-saves. [cite: 1149] You could demo this to someone and they'd understand the vision. [cite_start]Artifact areas exist but are empty [cite: 1150] [cite_start]they light up in Phase 1B. [cite: 1151]

---

## [cite_start]8. Phase 1B: AI Integration with Agentic Loop (Weeks 6-9) [cite: 1154]
This is where FlowCode becomes intelligent. [cite_start]V2 significantly expands this phase by introducing the ReAct loop, the tool system, and the first verification artifacts. [cite: 1155] [cite_start]This is the first phase where the Agentic Layer is active. [cite: 1156]

[cite_start]**Major V2 Addition: The Agentic Layer Activates Here** [cite: 1157]
[cite_start]In V1, Phase 1B was a simple AI call (module name in, ports out). [cite: 1158] [cite_start]In V2, the AI operates through the ReAct loop: it reasons about the module, acts by generating port definitions, observes by checking against known patterns, and iterates if the result seems wrong. [cite: 1159] [cite_start]It also produces a confidence score artifact on every block. [cite: 1160]

[cite_start]**Week 6-7: Agentic Block Generation** [cite: 1161]
[cite_start]Tasks [cite: 1162]
31. Build the Agentic Layer core: implement the ReAct loop in @flowcode/agentic/src/agent.ts. [cite_start]This is a generic loop that takes a goal, available tools, and context, and iterates until the goal is achieved or a max iteration count is reached. [cite: 1163, 1164]

```typescript
[cite_start]// Simplified ReAct loop pseudocode [cite: 1165]
[cite_start]async function agentLoop (goal: string, tools: Tool[], context: AgentContext) { [cite: 1166]
  [cite_start]let plan = await planner.createPlan(goal, context); [cite: 1167]
  [cite_start]for (const step of plan.steps) { [cite: 1168]
    [cite_start]const action = await executor.executeStep(step, tools, context); [cite: 1169]
    [cite_start]const observation = await observer.evaluate(action, context); [cite: 1170]
    [cite_start]if (observation.needsRevision) { [cite: 1171]
      [cite_start]plan = await planner.revisePlan(plan, observation, context); [cite: 1172]
      continue; [cite_start]// Re-evaluate from revised point [cite: 1172]
    [cite_start]} [cite: 1173]
    [cite_start]context = updateContext(context, action, observation); [cite: 1176]
  [cite_start]} [cite: 1174]
  return createArtifact(context); [cite_start]// Produce verification artifact [cite: 1177]
[cite_start]} [cite: 1175]
```

32. [cite_start]Build the tool system: implement each tool (create_block, validate_connection, etc.) as a typed function with input/output schemas. [cite: 1178] [cite_start]Register them in a ToolRegistry. [cite: 1179]
33. [cite_start]Build the AI block generation tool: takes a module name + current pipeline context, calls the Claude API with a system prompt that includes the graph schema, current state, and examples. [cite: 1180] [cite_start]Returns a block definition with ports, types, and descriptions. [cite: 1181]
34. [cite_start]Build the model router: routes simple tasks to the rules engine, medium tasks to the local model, and complex tasks to Claude API. [cite: 1185] [cite_start]Uses the task complexity heuristic defined in Section 2.4. [cite: 1186]
35. [cite_start]Build the confidence score artifact: every AI-generated block gets a confidence score (0-100%). [cite: 1187] [cite_start]The score is based on: does the module have official type stubs? [cite: 1188] [cite_start]Is the module in the knowledge base from previous uses? [cite: 1189] [cite_start]How many ports did the AI generate vs the actual API surface? [cite: 1190] [cite_start]Display the score as a small badge on the block. [cite: 1191]
36. [cite_start]Build a caching layer: once a block definition is generated, cache it. [cite: 1192] [cite_start]Cache is keyed by module name + version. [cite: 1193]
37. [cite_start]Replace hardcoded port definitions from Phase 1A with AI-generated ones. [cite: 1194]

[cite_start]**Visible result** [cite: 1195]
Search for ANY Python module. [cite_start]Within 1-2 seconds, a fully formed block appears with correct ports. [cite: 1196] [cite_start]Each block shows a small confidence badge: green (high confidence), yellow (medium), red (low shows a prompt to manually verify ports). [cite: 1197] [cite_start]Obscure modules may take slightly longer as they hit the cloud API. [cite: 1198]

[cite_start]**Week 8-9: Agentic Connection Validation** [cite: 1199]
[cite_start]Tasks [cite: 1200]
38. [cite_start]Build the connection validator using the agentic tool system: when a user draws an edge, the validate_connection tool is invoked. [cite: 1201] For simple type matches, the rules engine responds instantly. [cite_start]For ambiguous types, the local model evaluates. [cite: 1202] [cite_start]For complex semantic questions, the cloud API analyzes. [cite: 1203]
39. Implement three validation levels: Error (red), Warning (yellow), OK (green). [cite_start]Each level includes a message and optional suggested fix. [cite: 1204]
40. [cite_start]Build the validation report artifact: when a connection is validated, produce an artifact that includes the validation result, reasoning, and suggested fix. [cite: 1206] [cite_start]Display this as a tooltip on the edge and in the artifact panel at the bottom. [cite: 1207]
41. [cite_start]NEW Build the suggestion engine as an agentic tool: when the AI suggests a fix ("Add LabelEncoder between these blocks"), clicking the suggestion triggers a mini ReAct loop: the agent creates the intermediate block, connects it, and validates the new connections. [cite: 1208]
42. [cite_start]Build the auto-connect suggestion: when a new block is placed near an existing block, the AI suggests the most likely connection based on port types and the knowledge base (if available). [cite: 1209]

[cite_start]**API Quota Management Per User (Added in V2.1)** [cite: 1210]
Every commercial AI product needs per-user quota management. [cite_start]This must be implemented as soon as the AI service goes live (Phase 1B). [cite: 1213] [cite_start]Without it, a single user could drain the entire Claude API budget in one session. [cite: 1214]

[cite_start]**Architecture** [cite: 1215]
```text
[cite_start]apps/api/src/middleware/rate-limiter.ts    # Fastify middleware [cite: 1216, 1218]
[cite_start]apps/api/src/services/quota-service.ts     # Quota tracking logic [cite: 1216, 1218]
[cite_start]packages/types/src/api/quota.ts            # Shared types [cite: 1216, 1218]

[cite_start]// Database table: user_quota [cite: 1217]
[cite_start]// user_id | tokens_used | tokens_limit | period_start | period_end | tier [cite: 1219]
```

[cite_start]**How It Works** [cite: 1220]
43. [cite_start]Every AI API call passes through the rate-limiter middleware BEFORE reaching the AI service. [cite: 1221]
44. [cite_start]The middleware checks the user's remaining quota in PostgreSQL (cached in Redis for speed). [cite: 1222]
45. [cite_start]If quota remains: allow the call, then record actual tokens consumed (from Claude API response metadata) in the database. [cite: 1223]
46. [cite_start]If quota exceeded: return a clear 429 response with a message: "You've used X of Y AI tokens this period. Resets on [date]." [cite: 1224] [cite_start]Include a link to upgrade. [cite: 1225]
47. [cite_start]Frontend shows a small quota indicator in the status bar: "237/1000 tokens used today" with a progress bar. [cite: 1226]

[cite_start]**Tier System** [cite: 1227]

| Tier | Daily Token Limit | Cloud API Calls/Day | Local Model | Price |
| :--- | :--- | :--- | :--- | :--- |
| Free | 5,000 tokens | ~50 operations | Unlimited | $0 |
| Pro | 50,000 tokens | ~500 operations | Unlimited | $X/month |
| Team | 200,000 tokens (shared pool) | ~2,000 operations | Unlimited | $Y/seat/month |
| Self-Hosted | Unlimited (own API key) | User's own key | Unlimited | Infrastructure cost only |
[cite_start][cite: 1228]

[cite_start]**Cost Reduction Stack (Cumulative)** [cite: 1229]
48. [cite_start]Tier 1: Rules engine handles ~40% of operations (0 tokens, instant). [cite: 1230]
49. [cite_start]Tier 2: Local model handles ~30% of operations (0 cloud tokens, <200ms). [cite: 1231]
50. [cite_start]Tier 3: Block generation cache eliminates repeat API calls for the same module (~15% savings). [cite: 1232]
51. [cite_start]Tier 4: Knowledge base reduces re-queries for patterns the user has done before (~10% savings). [cite: 1236]
52. [cite_start]Result: Only ~5-10% of user operations actually consume cloud API tokens. [cite: 1237] [cite_start]A 'Free' user with 5,000 tokens can realistically build 10-15 pipelines per day. [cite: 1238]

[cite_start]**Self-Hosted Tier: Bring Your Own Key** [cite: 1239]
[cite_start]For power users and companies, offer a "Bring Your Own API Key" mode. [cite: 1240] Users enter their own Claude/OpenAI/Gemini API key in settings. [cite_start]FlowCode routes all cloud calls through their key. [cite: 1241] Zero cost to us, unlimited usage for them. [cite_start]This is how Cursor and other AI tools handle enterprise adoption. [cite: 1242]

[cite_start]**Visible result** [cite: 1243]
[cite_start]Connect two blocks incorrectly and instantly see a red warning with a message and a "Fix it" button. [cite: 1244] [cite_start]Click "Fix it" and watch the AI add an intermediate block, reconnect everything, and re-validate - all with a smooth animation. [cite: 1245] [cite_start]The artifact panel shows the full validation report. [cite: 1246]

---

## [cite_start]9. Phase 1C: Code Generation & Execution (Weeks 8-12) [cite: 1249]
[cite_start]This phase turns FlowCode from a visual tool into a working development environment. [cite: 1250] [cite_start]V2 adds execution summary artifacts and integrates the agentic loop into code generation for handling edge cases. [cite: 1251]

[cite_start]**Week 8-10: Code Generation Engine** [cite: 1252]
[cite_start]Tasks [cite: 1253]
53. [cite_start]Build the graph-to-code transpiler: walks the DAG in topological order, generates Python for each block [cite: 1254]
54. [cite_start]Implement smart import resolution: collect, deduplicate, place at top [cite: 1255]
55. [cite_start]Implement readable variable naming: df_read_csv_1, model_random_forest_1 [cite: 1256]
56. [cite_start]Build the code viewer panel with Monaco Editor (syntax highlighting, real-time updates) 57. Implement canvas-to-code sync (bidirectional sync is Phase 2) [cite: 1257]
58. [cite_start]NEW Integrate the agentic loop into code generation: when the transpiler encounters an unusual connection (e.g., connecting a NumPy array to a function expecting a pandas Series), the agent's generate_code tool writes custom glue code. [cite: 1258] [cite_start]The agent reasons about the type mismatch, generates a conversion, and validates it compiles. [cite: 1259]
59. [cite_start]NEW Build the code preview artifact: before execution, produce an artifact showing the generated code with highlighted sections that map to visual blocks. [cite: 1260] [cite_start]Users can click a block to scroll to its code, or click code to highlight its block. [cite: 1261]

[cite_start]**Week 10-12: Sandboxed Execution** [cite: 1262]
[cite_start]Tasks [cite: 1263]
60. [cite_start]Set up Docker sandbox: per-user container, Python 3.11 + common packages 61. Build the execution API with WebSocket streaming (stdout/stderr in real-time) 62. Build the output console panel with ANSI color support [cite: 1264]
63. [cite_start]Implement inline output display: blocks that produce visual output show preview thumbnails [cite: 1265]
64. [cite_start]Implement Run button with three modes: Run All, Run Selected, Run From Here [cite: 1266]
65. [cite_start]Implement pip install support for missing packages [cite: 1267]
66. [cite_start]Build export to single .py file with requirements.txt [cite: 1268]
67. [cite_start]NEW Build the execution summary artifact: after Run completes, produce an artifact that shows: [cite: 1269]
    * [cite_start]Execution time per block (which blocks were slow?) [cite: 1273]
    * [cite_start]Memory usage per block [cite: 1274]
    * [cite_start]Actual data shapes at each connection point vs. predicted shapes [cite: 1275]
    * [cite_start]Any runtime warnings or deprecation notices [cite: 1276]
    * [cite_start]Success/failure status with error details [cite: 1277]
68. [cite_start]NEW Feed execution results back to the knowledge base: if the pipeline ran successfully, store the actual data shapes and execution patterns. [cite: 1278] [cite_start]This improves future predictions. [cite: 1279]

[cite_start]**MILESTONE: Minimum Viable Product (Enhanced with Agentic Features)** [cite: 1280]
[cite_start]Build a pipeline that loads a CSV, cleans it, trains a model, and shows accuracy. [cite: 1280] Click Run. Watch the console stream output. [cite_start]See the execution summary artifact appear with per-block timing and data shapes. [cite: 1281] See the confidence scores on each block. [cite_start]Export the code as a .py file. [cite: 1282] [cite_start]THIS IS A WORKING PRODUCT with agentic AI features that no competitor has in a visual tool. [cite: 1283]

## [cite_start]10. Phase 2A: Agentic NL Pipeline Builder (Weeks 13-15) [cite: 1287]
This is the most significantly enhanced phase in V2. [cite_start]The NL builder is now a full agentic system: it plans, shows the plan as an artifact, streams execution, and allows the user to steer the agent in real-time. [cite: 1288] [cite_start]Inspired directly by Antigravity's Agent Manager paradigm. [cite: 1289]

[cite_start]**Week 13-14: Agentic NL-to-Pipeline Engine** [cite: 1290]
[cite_start]Tasks [cite: 1291]
69. [cite_start]Build the command bar UI: floating input (Ctrl+K), prominent button, chat-like history [cite: 1292]
70. [cite_start]NEW Build the Planner component (@flowcode/agentic/src/planner.ts): when the user types a NL request, the Planner creates a detailed step-by-step plan and presents it as a Plan Artifact on the canvas. [cite: 1293]

[cite_start]User types: "Build a sentiment analysis pipeline: load IMDB reviews, clean text, tokenize with TF-IDF, train Logistic Regression, evaluate with F1 score and confusion matrix" [cite: 1294, 1295]

[cite_start]AI Planner produces Plan Artifact: [cite: 1296]
* [cite_start]PLAN: Sentiment Analysis Pipeline (6 blocks) [cite: 1297]
* [cite_start]1. Load IMDB dataset (pandas.read_csv) [cite: 1298, 1299]
* [cite_start]2. Clean text (custom: lowercase, remove HTML) [cite: 1300, 1301]
* [cite_start]3. TF-IDF vectorizer (sklearn TfidfVectorizer) [cite: 1301, 1302]
* [cite_start]4. Train/test split (80/20) [cite: 1302, 1303]
* [cite_start]5. Logistic Regression (sklearn) [cite: 1303, 1304]
* [cite_start]6. Evaluate: F1 + confusion matrix (sklearn) [cite: 1305, 1306]
* [cite_start]Estimated: 6 blocks, 5 connections, ~12s exec [cite: 1307]
* [cite_start][Approve & Build] [Modify Plan] [Cancel] [cite: 1308]

71. [cite_start]Implement the plan approval flow: after the plan is shown, the user can approve it (agent starts building), modify it (edit steps, the agent revises), or cancel. [cite: 1309, 1310] [cite_start]This is the "configurable autonomy" pattern from Antigravity. [cite: 1311]
72. [cite_start]NEW Implement streaming agent execution: after approval, the agent builds the pipeline step by step, with each block appearing on the canvas as it's created. [cite: 1312] The Plan Artifact updates in real-time, checking off completed steps. [cite_start]The user sees the pipeline materialize visually. [cite: 1313]
73. [cite_start]Implement the preview/confirm final state: after all blocks are placed and connected, the pipeline appears in a "preview" state. [cite: 1317] [cite_start]User clicks "Confirm" to finalize. [cite: 1318]
74. [cite_start]NEW Knowledge base integration: the planner consults the knowledge base to choose modules the user has used before. [cite: 1319] [cite_start]If the user always uses XGBoost instead of Logistic Regression, the planner suggests XGBoost by default. [cite: 1320]

[cite_start]**Week 15: Refinement, Iteration & Autonomy Settings** [cite: 1321]
[cite_start]Tasks [cite: 1322]
75. [cite_start]NEW Implement follow-up agentic commands: after a pipeline is built, the user can type refinements. [cite: 1323] [cite_start]The agent modifies the existing pipeline (not rebuilding from scratch). [cite: 1324] [cite_start]The agent's ReAct loop understands context: "Replace Logistic Regression with XGBoost" triggers: remove old block, create new block, reconnect, re-validate. [cite: 1325]
76. [cite_start]Implement context-aware suggestions after generation [cite: 1326]
77. [cite_start]Build prompt template library for common workflows [cite: 1327]
78. [cite_start]Build the Autonomy Settings panel: users can configure how much the agent does independently: [cite: 1328]

| Autonomy Level | Behavior | Best For |
| :--- | :--- | :--- |
| Full Auto | Agent builds entire pipeline without stopping for approval. Only shows final result with artifacts. | Experienced users who trust the AI, quick prototyping |
| Review Plan First (default) | Agent shows plan artifact, waits for approval, then builds. Shows execution summary when done. | Most users. Balances speed with control. |
| Step-by-Step | Agent shows plan, then executes one step at a time, waiting for approval after each. Maximum control. | Learning users, critical pipelines, debugging AI behavior |
| Manual with Suggestions | AI only suggests; user does everything manually. AI provides hints and auto-complete on ports. | Users who prefer full manual control with AI assistance |
[cite_start][cite: 1329]

[cite_start]**Visible result** [cite: 1330]
[cite_start]Type: "Load the iris dataset, split into train/test, train a random forest, evaluate with confusion matrix, and plot feature importance." [cite: 1331] See the plan artifact appear. Click Approve. [cite_start]Watch 5 blocks materialize on the canvas one by one, each step checking off in the plan. [cite: 1332] See confidence scores on each block. Click Run. It works. [cite_start]The execution summary shows data shapes matched predictions. [cite: 1333] [cite_start]THIS is the wow moment. [cite: 1334]

---

## [cite_start]11. Phase 2B: Advanced Export System (Weeks 14-17) [cite: 1337]
[cite_start]V2 enhancement: the export system now uses the knowledge base to make smarter decisions about code structure, and produces export artifacts that let users preview and customize the output. [cite: 1338]

[cite_start]**Week 14-15: Full Package Export** [cite: 1339]
79. [cite_start]Build the package structure generator: analyze pipeline graph, group blocks into logical modules [cite: 1340]
80. [cite_start]Generate proper Python package: src/, __init__.py, pyproject.toml, requirements.txt, README.md [cite: 1341]
81. [cite_start]AI-powered code structuring: refactor flat code into functions and classes with docstrings and type hints [cite: 1342]
82. [cite_start]Generate basic tests for each module [cite: 1343]
83. [cite_start]NEW Knowledge base integration: if the user has exported before, use their preferred structure (e.g., always puts utils in a helpers/ folder, always uses pytest over unittest) [cite: 1344]

[cite_start]**Week 16-17: Advanced Export Formats** [cite: 1345]
84. [cite_start]Jupyter Notebook export (.ipynb with markdown cells explaining each step) [cite: 1346]
85. [cite_start]Docker export (Dockerfile + docker-compose.yml) [cite: 1347]
86. [cite_start]API export (FastAPI wrapper with OpenAPI docs) [cite: 1348]
87. NEW Export preview artifact: before exporting, produce an artifact showing the complete file tree with preview of each file. [cite_start]Users can rename modules, adjust structure, then export. [cite: 1349, 1350]

---

## [cite_start]12. Phase 2C: Pipeline Health & Verification Artifacts (Weeks 16-18) [cite: 1353]
[cite_start]This phase was called "Pipeline Analysis & Health" in V1. [cite: 1354] [cite_start]In V2, it becomes the full deployment of the verification artifact system, making FlowCode proactive about error detection and data flow visibility. [cite: 1355]

[cite_start]**Week 16-17: Full Artifact System Deployment** [cite: 1356]
88. [cite_start]Build the pipeline analyzer as an agentic tool: the validate_pipeline tool runs the ReAct loop across the entire graph, checking every block and connection for issues [cite: 1357]
89. [cite_start]Implement the traffic-light health indicator on each block and the overall pipeline [cite: 1357]
90. [cite_start]Build the issues panel: all detected issues grouped by severity with one-click fixes [cite: 1357]
91. [cite_start]Build the Data Shape Artifact system: the agent predicts the shape of data at EVERY connection point in the pipeline. [cite: 1357] [cite_start]These are displayed as small, hover-activated tooltips on edges: [cite: 1358]

```text
[cite_start][pandas.read_csv] --- DataFrame[1000 rows x 5 cols] ---> [dropna] [cite: 1359]
  |                                                        |
  [cite_start]└-- Columns: id(int64), text(str),                       └-- DataFrame[950 rows x 5 cols] [cite: 1360, 1362]
      [cite_start]sentiment(str), rating(float64),                     ~5% rows dropped (nulls) [cite: 1363, 1364]
      [cite_start]date(datetime64) [cite: 1363]
```

92. [cite_start]NEW After execution, compare predicted shapes with actual shapes. [cite: 1365] [cite_start]Show discrepancies (e.g., "Predicted 1000 rows, actual 847 - your data has more nulls than expected"). [cite: 1366]

[cite_start]**Week 18: AI-Powered Prediction & Self-Healing** [cite: 1367]
93. [cite_start]Build the pipeline prediction service: AI analyzes full pipeline and predicts runtime behavior, potential failures, bottlenecks [cite: 1368]
94. [cite_start]Performance estimation: rough execution time and memory usage per block [cite: 1369]
95. [cite_start]NEW Self-healing suggestions: when the health analyzer detects an issue, the agent doesn't just warn it proposes a complete fix via the ReAct loop. [cite: 1370] [cite_start]The user sees a "Fix All Issues" button that triggers the agent to resolve every detected problem automatically. [cite: 1371]
96. [cite_start]Proactive suggestions: even without errors, the AI suggests optimizations: "This StandardScaler runs on 50 columns but only 3 are numeric. Consider selecting numeric columns first to improve performance." [cite: 1372]

[cite_start]**Visible result** [cite: 1374]
Build a pipeline with a subtle error. [cite_start]Before clicking Run, see the health indicator turn yellow. [cite: 1376] [cite_start]Hover over the problematic edge and see the data shape artifact: "Column 'name' is type string but Random Forest expects numeric." [cite: 1377] Click "Fix" and watch the agent add a LabelEncoder block, reconnect, and re-validate. [cite_start]The health indicator turns green. [cite: 1378] [cite_start]Click Run - it works perfectly. [cite: 1379]

---

## [cite_start]13. Phase 3A: Desktop Companion with Local Agents (Weeks 19-23) [cite: 1382]
[cite_start]The Tauri desktop app now runs the agentic system locally. [cite: 1383] [cite_start]The ReAct loop, tool system, and knowledge base all work offline with local models. [cite: 1384]

[cite_start]**Week 19-20: Tauri Shell & Local Execution** [cite: 1385]
97. [cite_start]Set up Tauri project wrapping the React frontend [cite: 1386]
98. [cite_start]Implement local Python detection and execution [cite: 1387]
99. [cite_start]Build local execution engine (Python on user's machine, not Docker) [cite: 1388]
100. [cite_start]File system access with native file picker [cite: 1389]

[cite_start]**Week 21-22: Local Agentic AI** [cite: 1390]
101. [cite_start]Integrate local LLM (Phi-3-mini or CodeLlama-7B via Ollama) for AI operations [cite: 1393]
102. [cite_start]NEW Implement the full ReAct loop locally: the agent runs the same loop as cloud, but using the local model. [cite: 1394] [cite_start]Simple tasks (block generation for common modules, type validation) work entirely offline. [cite: 1395]
103. [cite_start]Implement the AI routing upgrade: with a local model available, the routing table shifts. [cite: 1397] [cite_start]More tasks go to Tier 2 (local), fewer to Tier 3 (cloud). [cite: 1398] [cite_start]The user can set a preference: "Prefer local" (slower but free) or "Prefer cloud" (faster but costs). [cite: 1399]
104. [cite_start]NEW Local knowledge base: store the knowledge base in SQLite on the user's machine. [cite: 1401] All patterns learned during local sessions are stored locally. [cite_start]Optionally sync to cloud. [cite: 1402]
105. Implement offline mode: when no internet, the app works with local AI only. [cite_start]Cloud features degrade gracefully. [cite: 1404]

[cite_start]**Week 23: Package Manager & Environment Management** [cite: 1405]
106. [cite_start]Built-in package manager UI (search PyPI, install packages) [cite: 1409]
107. [cite_start]Virtual environment management [cite: 1410]
108. [cite_start]Auto-install when blocks require new packages [cite: 1411]

---

## [cite_start]14. Phase 3B: Collaboration, Sharing & MCP (Weeks 22-25) [cite: 1414]
[cite_start]V2 adds MCP (Model Context Protocol) support, allowing FlowCode to connect to external tools, databases, and services following the same extensibility pattern used by Copilot and Antigravity. [cite: 1415]

[cite_start]**Week 22-23: User Accounts & Cloud Storage (Same as V1)** [cite: 1416]
109. [cite_start]Authentication (OAuth with GitHub, Google) [cite: 1418]
110. [cite_start]Cloud project storage with versioning [cite: 1420]

[cite_start]**Week 24-25: Sharing, Community & MCP** [cite: 1421]
111. [cite_start]Shareable pipeline links (read-only view, clone to workspace) [cite: 1423]
112. [cite_start]Import/export as flowcode JSON files [cite: 1425]
113. [cite_start]Community gallery (publish, browse, clone pipelines) [cite: 1427]
114. [cite_start]NEW MCP (Model Context Protocol) support: [cite: 1429]

[cite_start]**MCP Integration: Connecting FlowCode to the World** [cite: 1430]
[cite_start]MCP is an open protocol (created by Anthropic, adopted by Copilot) that lets AI agents connect to external tools and data sources. [cite: 1431] [cite_start]With MCP, FlowCode blocks can represent not just Python modules but external services: [cite: 1432]
* [cite_start]Database blocks: connect to PostgreSQL, MySQL, MongoDB and query data directly [cite: 1433]
* [cite_start]API blocks: call any REST API as part of the pipeline [cite: 1434]
* [cite_start]Cloud storage blocks: read/write to S3, GCS, Azure Blob [cite: 1435]
* [cite_start]Monitoring blocks: send metrics to Datadog, Prometheus [cite: 1436]
* [cite_start]Custom MCP servers: organizations can build their own tools that FlowCode agents can use [cite: 1437]

Implementation: Users add MCP server URLs in Settings. [cite_start]The agent discovers available tools from each server. [cite: 1438] [cite_start]New block category "External Services" appears in the module library with MCP-provided tools. [cite: 1439]

115. [cite_start]Shared knowledge bases: team members can opt into sharing their knowledge base patterns. [cite: 1441] This means the AI learns from the entire team's usage, not just one person's. [cite_start]Controlled via permissions. [cite: 1442]

## [cite_start]15. Phase 3C: VS Code Extension (Weeks 24-27) [cite: 1445]
[cite_start]The VS Code extension embeds the FlowCode canvas inside VS Code. [cite: 1446] [cite_start]V2 adds integration with Copilot's agent mode, so the two tools can work together. [cite: 1447]

[cite_start]**Week 24-25: Extension Core** [cite: 1448]
116. [cite_start]Build VS Code extension with webview panel containing the canvas [cite: 1450]
117. [cite_start]File sync: watch workspace Python files [cite: 1451]
118. [cite_start]Code-to-canvas: right-click .py file "Visualize as FlowCode Pipeline" [cite: 1453]

[cite_start]**Week 26-27: Deep Integration** [cite: 1454]
119. [cite_start]Bidirectional sync between VS Code editor and canvas [cite: 1460]
120. [cite_start]Integration with VS Code terminal for execution [cite: 1461]
121. [cite_start]Integration with VS Code Git panel [cite: 1462]
122. [cite_start]Publish to VS Code marketplace [cite: 1463]
123. [cite_start]NEW Copilot Agent Mode integration: when the user has Copilot, FlowCode's canvas can serve as a visual overlay for Copilot's agent work. [cite: 1464] When Copilot modifies Python files, the canvas updates. [cite_start]When the user modifies the canvas, Copilot sees the changes in the code files. [cite: 1465]
124. [cite_start]NEW FlowCode as a Copilot tool: register FlowCode operations (create_block, connect_ports, etc.) as MCP tools that Copilot can call. [cite: 1467] [cite_start]This means the user can tell Copilot: "Build an ML pipeline in FlowCode" and Copilot uses FlowCode's canvas as a tool. [cite: 1468]

---

## [cite_start]16. Parallel Work Streams (Updated) [cite: 1472]
[cite_start]Updated to include the Agentic Layer as a fourth stream. [cite: 1473] [cite_start]The new @flowcode/agentic package can be developed in parallel with the frontend and backend after Phase 0. [cite: 1474]

| Week | Stream 1 (Frontend) | Stream 2 (AI/Backend) | Stream 3 (Runtime) | Stream 4 (Agentic) |
| :--- | :--- | :--- | :--- | :--- |
| 1-3 | Setup + Design + Search | Schema + Module Index | CI/CD + Deploy | Artifact types + Package skeleton |
| 4-5 | Block rendering + Ports |  |  |  |
| 6-7 | Connections + Polish | AI block generation |  | ReAct loop + Tool system |
| 8-9 | Code viewer panel | AI validation | Docker sandbox | Confidence + Validation artifacts |
| 10-12 | Console + Inline previews | Code gen refinement | Execution API | Execution summary artifacts |
| 13-15 | NL command bar UI | NL-to-pipeline AI | Pipeline streaming | Planner + Plan artifacts |
| 14-17 | Export preview UI | Package structure | Docker/API export | Knowledge base patterns |
| 16-18 | Health indicators UI | Pipeline analyzer | Static analysis | Data shape artifacts + Self-heal |
| 19-23 | Tauri integration | Local AI (Ollama) | Local execution | Local ReAct + SQLite knowledge |
| 22-25 | Sharing UI + Gallery | Auth + Cloud storage | CDN + Caching | MCP support + Shared knowledge |
| 24-27 | VS Code webview | Code-to-canvas AI | Marketplace pub | Copilot agent integration |
[cite_start][cite: 1475-1535]

[cite_start]**Team Size Implications (Updated)** [cite: 1536]
* Solo developer: Follow Streams 1+2 linearly. Skip Stream 4 features initially add them later. [cite_start]Timeline -40 weeks. [cite: 1537, 1538]
* Two developers: Dev A on frontend (Stream 1), Dev B on AI + agentic (Streams 2+4). Shared infra (Stream 3). [cite_start]Timeline -27 weeks. [cite: 1539, 1540]
* Three developers: Each takes a stream. Stream 4 splits between the AI and frontend devs. Maximum parallelism. [cite_start]Timeline -27 weeks. [cite: 1541]
* Four developers: One per stream. Full parallel development. [cite_start]Timeline -24 weeks. [cite: 1542]

---

## [cite_start]17. Tech Stack Summary (Updated) [cite: 1544]

| Component | Technology | Why |
| :--- | :--- | :--- |
| Frontend Framework | React 18+ with TypeScript | Largest ecosystem, React Flow is React-native |
| Canvas Library | React Flow (xyflow) | Best node-based editor for React, MIT license |
| Styling | Tailwind CSS + Radix UI | Fast styling, accessible components |
| Code Editor | Monaco Editor | Same editor as VS Code, rich API |
| State Management | Zustand + immer | Simple, fast, great with React Flow |
| Build Tool | Vite | Fast builds, native TypeScript |
| Backend | Node.js + Fastify | Fast, great WebSocket support |
| AI (Cloud) | Claude API (Anthropic) | Best at code understanding and generation |
| AI (Local) | Ollama + Phi-3 / CodeLlama | Fast local inference, consumer hardware |
| Agentic Framework | Custom (@flowcode/agentic) | ReAct loop, tool system, artifact generation |
| Knowledge Base (Cloud) | PostgreSQL + Prisma | Structured patterns, user-scoped, encrypted |
| Knowledge Base (Local) | SQLite (via better-sqlite3) | Fast local storage, works offline |
| MCP Client | MCP SDK (@modelcontextprotocol/sdk) | Open protocol for external tool integration |
| AI Abstraction | AIProvider interface in @flowcode/types | Swap/add LLMs without rewriting services. Claude first, others later. |
| Rate Limiting | Fastify rate-limiter + Redis + PostgreSQL | Per-user token tracking, quota enforcement, tier management |
| Execution Sandbox | Docker + WebSocket | Isolated, reproducible, scalable |
| Database | PostgreSQL + Prisma ORM | Reliable, type-safe queries |
| Auth | Auth.js or Clerk | OAuth providers, minimal setup |
| Desktop | Tauri 2.0 | Lightweight, Rust backend |
| Monorepo | Turborepo | Fast builds, shared packages |
| Deployment | Vercel + Railway | Easy, auto-scaling |
[cite_start][cite: 1546]

---

## [cite_start]18. Risk Mitigation (Updated) [cite: 1548]

| Risk | Likelihood | Impact | Mitigation |
| :--- | :--- | :--- | :--- |
| AI generates incorrect ports | High | Medium | Confidence scores warn users. Manual port editor as fallback. Knowledge base improves over time. |
| AI API costs too high | Medium | High | 3-tier routing: ~70% of operations never hit cloud API. Aggressive caching. Knowledge base reduces repeat queries. Per-user quota limits prevent runaway costs. BYOK tier for power users. |
| No quota system in place | High (if skipped) | Critical | Implement rate-limiter middleware in Phase 1B Week 8. Track tokens per user in PostgreSQL. Show quota indicator in UI. Without this, one user can drain the entire API budget. |
| ReAct loop gets stuck | Medium | Medium | Max iteration limit (10). Timeout per step (5s). Graceful degradation: if loop fails, fall back to single-shot. |
| Artifacts clutter the canvas | Medium | Low | Artifacts are collapsible. User can toggle visibility per type. Clean/minimal by default, detailed on hover. |
| Knowledge base privacy concerns | Low | High | Knowledge base is user-scoped. No cross-user leakage. User can view and delete all stored patterns. Clear privacy policy. |
| MCP server security | Medium | Critical | Allowlist/denylist for MCP servers. Sandboxed tool execution. No auto-trust of external servers. |
| Canvas performance with 100+ blocks | Medium | High | React Flow virtualization. Lazy-load block details. Artifact tooltips render on hover only. |
| Execution sandbox security | Medium | Critical | Docker: no network, CPU/memory limits, auto-kill after timeout. |
| Scope creep | High | Critical | This document prevents it. Stick to phases. Agentic features are woven in, not bolted on. |
| Graph schema changes | Medium | High | Schema locked after Phase 0. Artifact schema is additive (new types don't break old ones). |
[cite_start][cite: 1549]

---

## [cite_start]19. Success Metrics Per Phase (Updated) [cite: 1553]
Binary checkboxes for each phase. [cite_start]New metrics marked with NEW [cite: 1554]

[cite_start]**Phase 0: Foundation** [cite: 1555]
* [cite_start]New developer can clone, run one command, see the app in browser [cite: 1556]
* [cite_start]Graph schema has full TypeScript types and at least 5 unit tests [cite: 1557]
* [cite_start]Artifact types are defined and have Zod schemas with tests [cite: 1558]
* [cite_start]AIProvider interface defined in @flowcode/types with Claude as first implementation target [cite: 1559]
* [cite_start]CI pipeline passes on every PR [cite: 1560]

[cite_start]**Phase 1A: Core Canvas** [cite: 1561]
* [cite_start]Drag 5 blocks, connect them, undo/redo works, state persists on reload [cite: 1562]
* [cite_start]Artifact overlay areas exist on blocks (empty but visible in dev mode) [cite: 1563]

[cite_start]**Phase 1B: AI Integration** [cite: 1564]
* [cite_start]Search any top-100 PyPI package, get correct block within 3 seconds [cite: 1565]
* [cite_start]NEW Every AI-generated block shows a confidence score badge [cite: 1566]
* [cite_start]Connecting incompatible ports shows meaningful error message [cite: 1566]
* [cite_start]Validation report artifact appears in the artifact panel [cite: 1566]
* [cite_start]"Fix it" button on errors triggers the agentic loop and resolves the issue [cite: 1567]
* [cite_start]Rate limiter blocks requests when quota exceeded with clear message and upgrade prompt [cite: 1568]
* [cite_start]NEW Quota indicator visible in UI showing tokens used vs. limit [cite: 1569]

[cite_start]**Phase 1C: Code Gen + Execution (MVP)** [cite: 1570]
* [cite_start]Build 5-block ML pipeline, click Run, see correct output [cite: 1571]
* [cite_start]Export as .py file, run outside FlowCode, works [cite: 1572]
* [cite_start]NEW Execution summary artifact shows per-block timing and data shapes [cite: 1573]
* [cite_start]Predicted data shapes match actual shapes within 10% margin [cite: 1574]
* [cite_start]At least 3 external testers have tried it and given feedback [cite: 1575]

[cite_start]**Phase 2A: NL Builder** [cite: 1578]
* [cite_start]Type 1 sentence, get valid 3+ block pipeline within 5 seconds [cite: 1579]
* [cite_start]Plan artifact appears BEFORE building, user can approve/modify/cancel [cite: 1580]
* [cite_start]Streaming execution: blocks appear one by one with plan checkmarks [cite: 1581]
* [cite_start]Follow-up refinements work without rebuilding entire pipeline [cite: 1582]

[cite_start]**Phase 2B: Advanced Export** [cite: 1583]
* [cite_start]Export produces pip-installable Python package with passing tests [cite: 1584]
* [cite_start]Jupyter notebook export produces runnable .ipynb [cite: 1585]
* [cite_start]NEW Export preview artifact shows full file tree before download [cite: 1586]

[cite_start]**Phase 2C: Pipeline Health** [cite: 1587]
* [cite_start]Build broken pipeline - system detects error before Run [cite: 1588]
* [cite_start]Data shape artifacts appear on every edge showing predicted types and shapes [cite: 1589]
* [cite_start]"Fix All Issues" button resolves all detected problems via agentic loop [cite: 1589]
* [cite_start]Proactive optimization suggestions appear for valid but improvable pipelines [cite: 1589]

[cite_start]**Phase 3A: Desktop** [cite: 1590]
* [cite_start]Install Tauri app, disconnect from internet, build and run pipeline with local AI [cite: 1591]
* [cite_start]ReAct loop works locally (local model for block gen and validation) [cite: 1591]
* [cite_start]Knowledge base persists in local SQLite between sessions [cite: 1591]

[cite_start]**Phase 3B: Collaboration + MCP** [cite: 1592]
* [cite_start]Share pipeline link, recipient clones and runs it [cite: 1593]
* [cite_start]Add an MCP server, see its tools appear as blocks in the module library [cite: 1594]
* [cite_start]NEW Build a pipeline that queries an external database via MCP and processes results [cite: 1595]

[cite_start]**Phase 3C: VS Code Extension** [cite: 1596]
* [cite_start]Open .py file in VS Code, visualize as pipeline, add block, .py file updates [cite: 1597]
* [cite_start]Tell Copilot "Build an ML pipeline in FlowCode" and it uses FlowCode's canvas [cite: 1602]

[cite_start]☑ After Phase 1C, you have a product. [cite: 1599, 1603]
[cite_start]After Phase 2A, you have a product that feels like magic. [cite: 1603]
[cite_start]After Phase 3, you have a platform. [cite: 1604]

Ship early. Ship often. [cite_start]Let users tell you what matters. [cite: 1605]

