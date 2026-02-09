# ADR-006: Agentic ReAct Loop

## Status

Accepted

## Context

FlowCode's AI operations go beyond simple request-response: building a pipeline from natural language requires planning (which blocks? what connections?), executing (creating nodes), observing (does the graph validate?), and iterating (fix issues). A single-shot LLM call cannot reliably accomplish this. We needed a multi-step orchestration pattern.

## Decision

We adopted the **ReAct (Reason + Act)** pattern for all complex AI operations:

1. **Reason** — Analyze the request and current graph context.
2. **Plan** — Break the task into steps (visible as a Plan Artifact to the user).
3. **Act** — Execute the current step by calling a typed tool.
4. **Observe** — Check the result. Did it succeed? Any validation errors?
5. **Iterate** — If observation requires revision, update the plan and continue (max 10 iterations).
6. **Complete** — Produce a verification artifact with the final result.

Guardrails: max 10 iterations, 5-second timeout per step, graceful fallback to single-shot operation on total failure.

## Alternatives Considered

- **Single-shot LLM call** — Rejected for complex tasks: unreliable for multi-block pipeline creation. Still used as fallback.
- **Chain-of-Thought without tools** — Rejected: CoT alone can't mutate the graph or validate connections.
- **LangChain Agents** — Rejected: Dependency overhead, opinionated patterns, and our tool interface is simpler and more type-safe.
- **Plan-and-Execute (no observation)** — Rejected: No self-correction means the first error cascades.

## Consequences

- **Positive:** Self-correcting AI — validation errors trigger plan revision.
- **Positive:** Transparent reasoning — every step is logged as an artifact the user can inspect.
- **Positive:** Graceful degradation — if the loop fails, fall back to manual editing.
- **Positive:** The loop is provider-agnostic — works with any `AIProvider` implementation.
- **Negative:** Higher token usage per operation due to multi-turn reasoning.
- **Negative:** Latency: multi-step operations take 5–30 seconds vs. 1–3 seconds for single-shot.
- **Negative:** Debugging the loop requires good logging — partial failures can be confusing.
