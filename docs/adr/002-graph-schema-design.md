# ADR-002: Graph Schema Design

## Status

Accepted

## Context

FlowCode's core data structure is a directed acyclic graph (DAG) representing the user's pipeline. This graph is the primary source of truth: it is serialized, stored, validated, compiled to Python, and displayed on the canvas. We needed to decide on the schema format, ID strategy, validation approach, and versioning plan.

## Decision

We designed a **JSON-serializable DAG schema** (`FlowGraph`) with the following characteristics:

- **nanoid(10)** for all entity IDs (nodes, edges, artifacts) — prefixed (`node_`, `art_`).
- A **`version: '1.0'`** field on every graph for future migrations.
- **Dual validation**: TypeScript interfaces for compile-time safety + Zod schemas for runtime validation.
- **Ports** are first-class citizens on nodes with typed data types (dataframe, series, model, etc.).
- **Edges** encode source/target with handle IDs for port-level connections.

## Alternatives Considered

- **UUIDs** — Rejected: 36 chars is too long for display and URL embedding. nanoid(10) gives same collision resistance at our scale.
- **Auto-increment IDs** — Rejected: Not suitable for distributed/offline-first use.
- **Protobuf / FlatBuffers** — Rejected: Overkill for our scale, worse DX, not human-readable.
- **Runtime-only validation (no Zod)** — Rejected: TypeScript types are erased at runtime; Zod catches malformed data from API, file import, and AI output.

## Consequences

- **Positive:** A single schema.ts file is the single source of truth for the entire system.
- **Positive:** Version field enables non-breaking schema migrations in future phases.
- **Positive:** Zod schemas can be reused for API request validation on the backend.
- **Negative:** Dual definition (interface + Zod) creates maintenance overhead — must keep both in sync.
