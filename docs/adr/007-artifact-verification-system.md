# ADR-007: Artifact Verification System

## Status

Accepted

## Context

AI-generated code and pipeline modifications need user trust. Users asked "why did the AI do this?" and "is this correct?" without clear answers. We needed a system where every significant AI operation produces visible, inspectable evidence of its reasoning and results.

## Decision

We implemented a **Verification Artifact System** with six artifact types:

- **Plan** — Step list shown before NL pipeline creation.
- **Validation Report** — OK/warning/error after connection or graph validation.
- **Data Shape** — Predicted types and column shapes at each edge.
- **Code Preview** — Generated Python code mapped to visual blocks.
- **Execution Summary** — Per-block timing, memory, actual vs. predicted data shapes.
- **Confidence Score** — 0–100% badge on every AI-generated block.

Artifacts are immutable after creation, JSON-serializable, stored in a Zustand store (frontend) and PostgreSQL (backend).

## Alternatives Considered

- **No artifacts (just show results)** — Rejected: Users can't verify AI reasoning. Trust is essential for adoption.
- **Chat-style explanation** — Rejected: Verbose, not structured, hard to scan. Artifacts are structured and inline on the canvas.
- **External audit log** — Considered: Good for compliance but not for in-context user trust. Artifacts are visible next to the blocks they describe.

## Consequences

- **Positive:** User trust through visible AI reasoning — users see the plan before execution.
- **Positive:** Canvas-inline display — confidence badges, data shape tooltips, validation reports appear right where users need them.
- **Positive:** Immutability makes audit trails reliable — artifacts can't be retroactively modified.
- **Positive:** Structured data enables programmatic analysis (e.g., "show me all low-confidence blocks").
- **Negative:** Storage overhead — each artifact is 1–10 KB. Mitigated by pruning old artifacts.
- **Negative:** UI complexity — showing artifacts without cluttering the canvas requires careful design.
