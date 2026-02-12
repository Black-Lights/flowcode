# FlowCode

AI-powered visual pipeline builder — drag, connect, and configure data science modules on a canvas to build working Python pipelines.

## Quick Start

```bash
git clone https://github.com/Black-Lights/flowcode.git
cd flowcode
pnpm install
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173) to see the canvas.

## Tech Stack

| Layer       | Technology                                    |
| ----------- | --------------------------------------------- |
| Frontend    | React 18 + Vite + React Flow + Tailwind CSS 4 |
| State       | Zustand + immer                               |
| Backend     | Fastify 5 + Prisma 7                          |
| AI          | AIProvider abstraction (Claude, local models) |
| Agentic     | ReAct loop + typed tool system                |
| Code Engine | Graph-to-Python transpiler                    |
| Runtime     | Docker sandbox                                |
| Types       | TypeScript 5.9 strict + Zod schemas           |
| Monorepo    | Turborepo + pnpm workspaces                   |

## Monorepo Structure

```
flowcode/
├── apps/
│   ├── web/              # React + Vite frontend
│   └── api/              # Fastify backend
├── packages/
│   ├── types/            # Shared TS types + Zod schemas
│   ├── ui/               # Design system component library
│   ├── graph-engine/     # Graph validation + traversal
│   ├── code-gen/         # Graph-to-Python transpiler
│   ├── ai-client/        # AIProvider implementations + router
│   ├── agentic/          # ReAct loop, tools, artifacts, knowledge
│   └── eslint-config/    # Shared ESLint configuration
└── docs/
    ├── adr/              # Architecture Decision Records
    └── *.md              # Project documentation
```

## Scripts

```bash
pnpm build        # Build all packages + apps
pnpm dev          # Start web + api in parallel
pnpm lint         # Lint all packages
pnpm test         # Run all tests
pnpm type-check   # TypeScript type checking
```

## Development

### Prerequisites

- Node.js 20 LTS
- pnpm 9+
- Git 2.40+
- Docker Desktop (for execution runtime)

### Environment Setup

```bash
cp .env.example .env
# Edit .env with your values
```

### Conventional Commits

All commits must follow conventional commit format:

```
type(scope): description
```

Types: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `style`, `perf`
Scopes: `canvas`, `ai`, `agentic`, `graph`, `code-gen`, `execution`, `ui`, `api`, `quota`

Enforced by Husky + commitlint on every commit.

## Architecture Decisions

See [docs/adr/](docs/adr/) for all Architecture Decision Records:

- [ADR-001](docs/adr/001-choose-react-flow.md) — React Flow for canvas
- [ADR-002](docs/adr/002-graph-schema-design.md) — Graph schema design
- [ADR-003](docs/adr/003-choose-zustand-over-redux.md) — Zustand over Redux
- [ADR-004](docs/adr/004-choose-fastify-over-express.md) — Fastify over Express
- [ADR-005](docs/adr/005-ai-provider-abstraction.md) — AI provider abstraction
- [ADR-006](docs/adr/006-agentic-react-loop.md) — Agentic ReAct loop
- [ADR-007](docs/adr/007-artifact-verification-system.md) — Artifact verification
- [ADR-008](docs/adr/008-nanoid-over-uuid.md) — nanoid over UUID
- [ADR-009](docs/adr/009-turborepo-monorepo.md) — Turborepo monorepo
- [ADR-010](docs/adr/010-quota-management-system.md) — Quota management
- [ADR-011](docs/adr/011-unified-auth-quota-scalability.md) — Unified auth, quota & scalability

## Project Status

### Current Stats (after Phase 1C)

| Metric                 | Value                                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| React Components       | 25+ across 5 directories                                                                                                                       |
| Custom Hooks           | 8 (useAutoSave, useCodeGeneration, useEdgeValidation, useExecution, useExecutionArtifacts, useKeyboardShortcuts, useModuleSearch, useUndoRedo) |
| Zustand Stores         | 7 (canvas, history, project, ui, artifact, quota, execution)                                                                                   |
| Graph Engine Functions | 11 exported (validate, traverse, compile)                                                                                                      |
| AI Client              | Claude provider, model router, response cache, 3 prompt templates                                                                              |
| Agentic Layer          | ReAct loop + tool registry + 7 real tools                                                                                                      |
| Code-Gen               | Full graph-to-Python transpiler, imports resolver, naming strategy                                                                             |
| API Routes             | 11 (health, AI gen/validate, quota, PyPI, code-gen/export, execution start/stop/stream/status)                                                 |
| Module Index           | 50 curated + dynamic PyPI discovery                                                                                                            |
| Test Cases             | 555 (all passing)                                                                                                                              |
| Turbo Build Tasks      | 13/13 passing                                                                                                                                  |
| Lint Errors            | 0                                                                                                                                              |

### Phase Roadmap

| Phase | Name                                    | Status      | Tag      |
| ----- | --------------------------------------- | ----------- | -------- |
| 0     | Foundation                              | ✅ Complete | `v0.1.0` |
| 1A    | Core Canvas & Block System              | ✅ Complete | `v0.2.0` |
| 1B    | AI Integration with Agentic Loop        | ✅ Complete | `v0.3.0` |
| 1C    | Code Generation & Execution             | ✅ Complete | `v0.4.0` |
| 2A    | Authentication, Workspace & File System | 🔜 Next     |          |
| 2B    | Agentic NL Pipeline Builder             | Planned     |          |
| 3A    | Desktop Companion (Tauri)               | Planned     |          |
| 3B    | Collaboration & MCP                     | Planned     |          |
| 3C    | VS Code Extension                       | Planned     |          |

### What Works Today (after Phase 1C)

- **Visual Pipeline Building:** Drag modules from a searchable library onto the canvas, connect them with type-validated edges, configure parameters in the property editor
- **AI Block Generation:** Search any Python module → static index (instant) or PyPI discovery (AI-generated) → block with typed ports and confidence badges
- **ReAct Agentic Loop:** Generic agentic loop with planner, executor, observer — max 10 iterations, 5s per step, 7 real tools
- **Connection Validation:** 3-tier routing — rules engine (instant) → cloud AI (semantic) → validation report artifact
- **Code Generation:** Full graph-to-Python transpiler — topological execution, imports resolver, naming strategy, code preview + export
- **Execution Engine:** Docker sandbox with WebSocket streaming, console output panel, 3 run modes (full/selection/quick), execution status per block
- **Artifact System:** Full CRUD artifact store, validation reports, confidence scores, code preview artifacts, execution summary artifacts
- **Quota Management:** Per-user token tracking, rate limiter middleware, QuotaBar in toolbar, tier system (Free/Pro/Team/BYOK)
- **Canvas Features:** Undo/redo (50-entry), auto-save to localStorage, keyboard shortcuts, selection, custom bezier edges, minimap, zoom controls
- **Dark Theme:** Full Catppuccin Mocha–inspired design token system via Tailwind CSS v4

## Documentation

| Document                                                      | Description                              |
| ------------------------------------------------------------- | ---------------------------------------- |
| [Dev Pipeline](docs/FlowCode_Dev_Pipeline_V2.1_Agentic_v2.md) | Master development pipeline & phase plan |
| [Coding Standards](docs/FlowCode_Coding_Standards.md)         | Mandatory coding conventions             |
| [Phase 0 Guide](docs/Phase_0_Implementation_Guide.md)         | Phase 0 implementation details           |
| [Phase 1A Guide](docs/Phase_1A_Implementation_Guide.md)       | Phase 1A implementation details          |
| [Phase 1B Guide](docs/Phase_1B_Implementation_Guide.md)       | Phase 1B implementation details          |
| [Phase 1C Guide](docs/Phase_1C_Implementation_Guide.md)       | Phase 1C implementation details          |
| [Phase 1C Context](docs/Phase_1C_Context.md)                  | Phase 1C scope & starting state          |
| [Phase 2A Guide](docs/Phase_2A_Implementation_Guide.md)       | Phase 2A implementation details          |
| [Phase 2A Context](docs/Phase_2A_Context.md)                  | Phase 2A scope & starting state          |

## License

Private — All rights reserved.
