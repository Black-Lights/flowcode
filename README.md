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

## Phase Status

- **Phase 0** — Foundation (complete, tagged `v0.1.0`)
- **Phase 1A** — Core Canvas & Connections
- **Phase 1B** — AI Service Integration
- **Phase 1C** — Code Generation & Execution

## License

Private — All rights reserved.
