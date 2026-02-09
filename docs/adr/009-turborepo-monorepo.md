# ADR-009: Turborepo Monorepo

## Status

Accepted

## Context

FlowCode consists of multiple apps (web, API, desktop, VS Code extension) and shared packages (types, UI, graph-engine, code-gen, ai-client, agentic). We needed a repository structure that supports code sharing, parallel builds, consistent tooling, and independent deployability.

## Decision

We chose **Turborepo** with **pnpm workspaces** for the monorepo.

## Alternatives Considered

- **Nx** — More features (generators, affected graph, remote caching) but heavier setup and steeper learning curve. Over-engineered for our size.
- **Lerna** — Historically popular but effectively deprecated in its original form. Nx-powered Lerna adds the Nx complexity.
- **pnpm workspaces alone** — Works for package linking but lacks task orchestration, caching, and pipeline parallelism.
- **Separate repositories** — Rejected: Code sharing between apps and packages would require publishing to npm. Painful for tightly-coupled types and UI components.

## Consequences

- **Positive:** Shared packages (`@flowcode/types`, `@flowcode/ui`) are imported directly — no npm publishing needed during development.
- **Positive:** Parallel builds via `turbo.json` pipeline declaration. `pnpm build` runs all 8 packages in dependency order in ~15 seconds.
- **Positive:** Local and remote caching — unchanged packages skip rebuild.
- **Positive:** Consistent configs — one ESLint config, one Prettier config, one tsconfig base shared across all packages.
- **Positive:** Atomic commits — a feature touching types + UI + web can be a single commit and PR.
- **Negative:** Monorepo requires all developers to clone the full repo even when working on a single package.
- **Negative:** CI pipelines are more complex (must filter affected packages or run everything).
