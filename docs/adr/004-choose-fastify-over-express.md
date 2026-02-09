# ADR-004: Choose Fastify Over Express

## Status

Accepted

## Context

FlowCode needs an HTTP + WebSocket server to handle project CRUD, AI proxy requests, pipeline execution, and real-time event streaming. We evaluated Express, Fastify, Hono, and NestJS.

## Decision

We chose **Fastify v5** as the backend framework.

## Alternatives Considered

- **Express** — Most popular, but no native TypeScript support, slower performance, middleware-based architecture is less structured.
- **Hono** — Ultra-fast and multi-runtime, but younger ecosystem and less WebSocket tooling.
- **NestJS** — Full-featured but heavy (decorators, DI container, modules) — overkill for our thin-route + service-layer architecture.
- **tRPC** — Great for full-stack type safety but harder to integrate with non-TS clients (desktop CLI, potential Go services).

## Consequences

- **Positive:** Native TypeScript support with type-safe route schemas.
- **Positive:** Built-in JSON schema validation (we use Zod via `@flowcode/types` instead but could add).
- **Positive:** ~2x faster than Express in benchmarks due to Find-My-Way router.
- **Positive:** First-party WebSocket plugin (`@fastify/websocket`) for real-time execution events.
- **Positive:** Plugin architecture keeps concerns separated.
- **Negative:** Smaller community than Express — fewer tutorials and Stack Overflow answers.
- **Negative:** Plugin registration order matters; can cause subtle bugs if misconfigured.
