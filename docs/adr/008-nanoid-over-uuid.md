# ADR-008: nanoid Over UUID

## Status

Accepted

## Context

Every entity in FlowCode (nodes, edges, artifacts, projects) needs a unique identifier. We considered UUIDs (v4), nanoid, cuid, and auto-increment integers.

## Decision

We chose **nanoid(10)** with entity-type prefixes (`node_`, `art_`) for all IDs.

## Alternatives Considered

- **UUID v4** — Industry standard but 36 characters (`550e8400-e29b-41d4-a716-446655440000`). Too long for display in node headers, URL embedding, and debug logs.
- **cuid2** — Good collision resistance but 24 characters, still longer than needed.
- **Auto-increment integers** — Rejected: Not suitable for distributed/offline-first scenarios. Conflict-prone in multi-user collaboration.
- **ULID** — 26 chars, sortable by time. Useful but longer than needed; sorting by creation time can be added via a `createdAt` field.

## Consequences

- **Positive:** 10 characters + prefix (e.g., `node_k8f9x2m1ab`) — short enough for UI display, URL-safe, copy-pasteable.
- **Positive:** 64^10 ≈ 1.15 × 10^18 possible values — collision probability negligible at our scale (hundreds of thousands of entities per project).
- **Positive:** Prefixes make IDs self-describing in logs and debug output.
- **Positive:** URL-safe alphabet by default (A–Z, a–z, 0–9, `_`, `-`).
- **Negative:** Not sortable by creation time (unlike ULID). Mitigated by explicit timestamp fields.
- **Negative:** Non-standard compared to UUID — external systems may expect UUIDs.
