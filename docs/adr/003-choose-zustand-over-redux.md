# ADR-003: Choose Zustand Over Redux

## Status

Accepted

## Context

FlowCode needs client-side state management for the canvas (nodes, edges, selection), project metadata, UI panels, artifacts, and quota info. We evaluated Redux Toolkit, Zustand, Jotai, and React Context.

## Decision

We chose **Zustand v5** with the **immer middleware** for all client-side state management.

## Alternatives Considered

- **Redux Toolkit** — Industry standard but significantly more boilerplate (slices, reducers, selectors, middleware). Overkill for our relatively contained state domains.
- **Jotai** — Atom-based model is great for fine-grained reactivity but awkward for large interconnected state like a graph.
- **React Context** — No memoization by default, causes unnecessary re-renders. Not designed for high-frequency updates (node dragging).
- **MobX** — Powerful but class-based API conflicts with our functional component conventions.

## Consequences

- **Positive:** ~1 KB gzipped. Minimal boilerplate — one `create()` call per store with inline actions.
- **Positive:** Native immer support lets us write mutable-style updates that produce immutable state.
- **Positive:** Selector-based subscriptions prevent unnecessary re-renders — critical for React Flow performance.
- **Positive:** Better React Flow integration (React Flow itself recommends Zustand).
- **Negative:** Less ecosystem tooling than Redux (no Redux DevTools equivalent, though Zustand devtools middleware exists).
- **Negative:** Team must learn Zustand patterns — though the API surface is small.
