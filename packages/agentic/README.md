# @flowcode/agentic

ReAct loop, tool system, artifacts, and knowledge base for FlowCode's agentic AI layer.

## Contents

- **agent.ts** — Core ReAct loop (reason → plan → act → observe → iterate → complete)
- **planner.ts** — Natural language to step plans
- **executor.ts** — Step execution engine
- **observer.ts** — Result evaluation and iteration decisions
- **router.ts** — AI tier routing
- **tools/** — Typed tool definitions and registry
- **artifacts/** — Verification artifact producers
- **knowledge/** — User pattern storage and application

## Architecture

```
User Input → Planner → ReAct Loop → Tool Calls → Artifacts → User
                ↑                        ↓
             Observer ← Executor ← Tool Registry
```

## Critical Rules

1. **Max 10 iterations** per ReAct loop invocation
2. **5 second timeout** per step
3. Every significant operation produces a **verification artifact**
4. All tools are **typed** with input/output Zod schemas
