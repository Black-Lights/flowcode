---
applyTo: "packages/agentic/**/*.ts"
---

# Agentic Layer Conventions for FlowCode (V2.1)

The `@flowcode/agentic` package is the "brain" of FlowCode. It orchestrates all AI interactions through a ReAct loop, manages the tool system, produces verification artifacts, and maintains the knowledge base.

## Package Structure
```
packages/agentic/src/
├── agent.ts                    # Core ReAct loop
├── planner.ts                  # Breaks NL requests into step plans
├── executor.ts                 # Executes plan steps by calling tools
├── observer.ts                 # Evaluates results, decides next action
├── router.ts                   # Routes to correct AI tier
├── tools/                      # Tool implementations
│   ├── tool-registry.ts        # Central registry of all tools
│   ├── create-block.ts
│   ├── remove-block.ts
│   ├── connect-ports.ts
│   ├── disconnect-ports.ts
│   ├── update-parameters.ts
│   ├── validate-connection.ts
│   ├── validate-pipeline.ts
│   ├── generate-code.ts
│   ├── predict-data-shape.ts
│   ├── suggest-fix.ts
│   ├── search-modules.ts
│   └── knowledge-base.ts
├── artifacts/                  # Artifact generators
│   ├── plan-artifact.ts
│   ├── validation-report.ts
│   ├── data-shape-artifact.ts
│   ├── code-preview-artifact.ts
│   ├── execution-summary.ts
│   └── confidence-score.ts
└── knowledge/                  # Knowledge base
    ├── knowledge-store.ts      # CRUD operations
    ├── pattern-extractor.ts    # Learns from user actions
    └── pattern-applier.ts      # Applies patterns to suggestions
```

## The ReAct Loop (`agent.ts`)
Every complex AI operation follows this loop:
1. **REASON**: Analyze the request and current context.
2. **PLAN**: Break the task into steps (visible as a Plan Artifact).
3. **ACT**: Execute the current step by calling a tool.
4. **OBSERVE**: Check the result. Did it succeed? Any errors?
5. **ITERATE**: If observation requires revision, revise the plan and continue.
6. **COMPLETE**: Produce a verification artifact with the final result.

Guardrails:
- Max iterations: 10. If exceeded, fail gracefully and return partial result.
- Timeout per step: 5 seconds. If exceeded, skip step and note in artifact.
- If the entire loop fails, fall back to single-shot (non-agentic) operation.
- Every loop execution is logged for debugging.

## Tool System
- Each tool is a typed async function with `ToolInput` and `ToolOutput` schemas (Zod).
- Tools are registered in `ToolRegistry` by name. The agent selects tools by name.
- Tools do NOT know about the agent — they are pure functions.
- Tools do NOT call AI providers directly — they call the `AIProvider` interface through the router.
- Tools operate on the graph (FlowGraph) and artifact store. They return mutations, not side effects.

```typescript
interface Tool {
  name: string;
  description: string;
  inputSchema: ZodSchema;
  outputSchema: ZodSchema;
  execute(input: unknown, context: AgentContext): Promise<unknown>;
}
```

- Any future multi-agent system can call the same ToolRegistry — tools are agent-agnostic.
- When adding a new tool: implement Tool interface, register in tool-registry.ts, add tests.

## Verification Artifacts
Every significant AI operation produces an artifact:

| Type | When | What It Shows |
|------|------|---------------|
| `plan` | Before NL pipeline creation | Step list, reasoning, estimated blocks/connections |
| `validation-report` | After connection validated | OK/warning/error, reasoning, suggested fix |
| `data-shape` | After pipeline built/modified | Predicted types, shapes, columns at each edge |
| `code-preview` | Before execution | Generated code mapped to visual blocks |
| `execution-summary` | After Run completes | Per-block timing, memory, actual vs predicted shapes |
| `confidence-score` | On every AI-generated block | 0-100% based on documentation coverage |

- Artifacts implement the `Artifact` interface from `@flowcode/types`.
- Artifacts are stored in the `artifact-store` (Zustand on frontend, PostgreSQL on backend).
- Artifacts are immutable once created. New operation = new artifact.
- Artifacts are serializable (JSON). No functions, no circular refs.

## Knowledge Base
- Stores user patterns for improving future AI suggestions.
- What gets stored: block co-occurrence, parameter preferences, connection patterns, error resolutions.
- Cloud: PostgreSQL per user (encrypted at rest). Desktop: SQLite.
- Max 50MB per user. LRU pruning for old patterns.
- Read: `patternApplier.getRelevantPatterns(context)` — returns patterns matching current context.
- Write: `patternExtractor.extractPatterns(userAction, context)` — runs after every user action.
- User can view, edit, and delete patterns from Settings.
- Shared knowledge bases (team-scoped) available in Phase 3B.

## Testing the Agentic Layer
- Mock the `AIProvider` in all agentic tests — never make real API calls.
- Test each tool independently with typed input/output.
- Test the ReAct loop with a mock provider that returns scripted responses.
- Test artifacts for correct shape and content.
- Test knowledge base CRUD with an in-memory SQLite instance.
- Test the router's tier selection logic with various task types.
