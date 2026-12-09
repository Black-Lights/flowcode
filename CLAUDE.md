# FlowCode — context for Claude Code

Visual pipeline builder for data science. Wire module blocks into a directed graph on an
infinite canvas; a graph engine validates the connections, a template-driven transpiler turns
the graph into Python, and the result runs in a Docker sandbox. An agentic ReAct layer can
assemble a whole pipeline from a plain-English prompt.

**Owner:** Mohammad Ammar Mughees (github.com/Black-Lights). Sole author.
**Repo:** public, github.com/Black-Lights/flowcode. **Local:** `C:\dev\FlowCode\FlowCode_V2_1`.

## State as of 2026-08-11

`main` is at v0.6.0 with Phase 2B merged and pushed. Before today the project had been dormant
since 13 February: Phase 2B was finished on `fix/phase-2b-fixes` but never merged, the working
tree was dirty with 13 files, and the README still advertised 2B as "Next". That is all resolved.

- **1,015 tests across 84 files, all green.** Per package: types 75, graph-engine 65,
  ai-client 99, code-gen 90, agentic 246, web 271, api 169. Verify with
  `pnpm turbo test --force`. (The README's old "712" and the docs' "1010" are both stale.)
- **The end-to-end chain is verified and reproducible**, which it never was before:
  ```bash
  docker build -f apps/api/Dockerfile.sandbox -t flowcode-sandbox:python3.11 apps/api
  cd apps/api && npx tsx src/scripts/e2e-demo.ts
  ```
  It builds a three-node graph (`pandas.read_csv` → `DataFrame.describe` → `builtins.print`),
  transpiles it, mounts a CSV at `/workspace/data/`, runs it in the container and prints the
  real pandas output. Expect `status: success`, `exitCode: 0`, roughly 4 seconds.

## Still open

1. **The natural-language path has never been driven against the live Claude API.** It is merged
   and unit-tested, but prompt → assembled pipeline has not been demonstrated end to end. Do not
   claim it as demonstrated until it has been. `FLOWCODE_CLAUDE_API_KEY` is in `.env`.
2. No demo GIF. The README quotes the run's generated code and output as text instead.
3. Phase 2C (advanced export, pipeline health) and 3A (Tauri desktop companion) never started.
   Decide whether to continue or declare 2B the delivered scope.
4. `pnpm lint` passes with no errors (checked 2026-12-08). Nine `no-non-null-assertion`
   warnings remain in `packages/agentic`: `pattern-extractor.ts`, `pattern-extractor.test.ts`
   and `planner.test.ts`.
5. **The hosted server cannot be started from the repository alone** (release check,
   2026-12-09, on `feat/code-canvas`). There is no compose file and no `prisma/migrations`
   folder: the check created a Postgres and an S3 store by hand and made the tables with
   `prisma db push`. Sign-in is GitHub or Google only. "Continue as Dev User" is a user of
   the browser alone, so the server answers 401 to it for quota, files and run.
6. **The pipeline builder had never run a pipeline built in its own canvas.** The transpiler
   looked a wire up by bare port id while the canvas names it `<node>-input-<port>`, and it
   passed a parameter by its label (`Write Index=False`). `e2e-demo.ts` passed because its
   graph is written by hand. Fixed on `feat/code-canvas` (2026-12-09) and run in the
   browser: Read CSV → Write CSV, exit code 0. Only that chain was run. The other 49 blocks
   of the library produce Python that parses, and whether each runs is not checked. A block
   such as Sort Values has a required input (the column) that can only be wired, not typed.
   `main` still has both defects.

## Working rules

- **Never bypass the git hooks.** Husky runs lint-staged (eslint --fix + prettier) on pre-commit
  and commitlint on commit-msg. If a commit is rejected, fix the cause.
- **commitlint enforces a scope enum.** Valid scopes only: `canvas, ai, agentic, graph, code-gen,
execution, ui, api, quota, deps, ci, indexer, terminal` (the last two exist on
  `feat/code-canvas` only). `readme`, `docs` and similar are rejected.
- ESLint is strict: no `any`, no unnecessary conditionals, `no-console` except `warn`/`error`.
  When a rule fires, prefer fixing the types over silencing it. A real bug was found this way on
  2026-08-11: `create-block` mapped parameters through `{ ...p, value: p.default }`, but
  `Parameter` has no `default` field, so every AI-generated block got `value: undefined`. A
  `(p: any)` cast was the only reason TypeScript stayed quiet.
- **On `feat/code-canvas`, work without stopping for approval** (rule set by Ammar on
  2026-12-08). Make design decisions yourself using `docs/CODE_CANVAS_PLAN.md` and list them
  in the final summary under "Decisions I made". When a piece of work passes tests, lint and
  type-check, commit it and push to `feat/code-canvas` without asking. Stop and ask only if
  something contradicts the plan, cannot be undone, touches `main`, opens a PR, adds a paid
  service, or needs a secret.
- **All UI work must follow `C:\dev\design-without-ai-slop.md`; read it before any UI
  change.** That file stays outside this repository. The decisions taken from it for the
  code canvas are recorded in `docs/CODE_CANVAS_DESIGN.md`.
- Docker Desktop must be running for anything that executes a pipeline.
- pnpm workspaces + Turborepo. `pnpm test`, `pnpm lint`, `pnpm type-check`, `pnpm dev`.

## Layout

```
apps/web     React 18 + Vite + React Flow canvas
apps/api     Fastify 5 + Prisma 7; execution-service.ts owns the Docker sandbox
packages/    types, graph-engine, code-gen (transpiler), ai-client, agentic, ui, eslint-config
```

Key types live in `packages/types/src/graph.ts`: `FlowGraph`, `FlowNode`, `FlowNodeData`,
`Parameter`, `Port`, `NodeCategory`. `ModuleDefinition` is in `modules.ts`.

## Why this project matters beyond itself

It is the lead item on Ammar's CV for GeoAI and workflow-engineering roles, in particular the
Utrecht University GeoTrAnsQData application (Scientific Engineer, deadline 27 Aug 2026). The
pitch there is that FlowCode is an untyped, informal version of the conceptual transformation
graphs that Scheider's CCT algebra formalises. Anything claimed about this repo in an
application has to be true of the pushed code, because the repo is public and the reader is
exactly the sort of person who will clone it.

The canonical record of the project lives in the career database at `C:\dev\career-db`
(card: `projects/prj-flowcode.md`).

## Current direction (since 2026-12-08)

FlowCode is being transformed into a hierarchical code canvas ("Virtuoso for software").
Full plan, decisions and build steps: `docs/CODE_CANVAS_PLAN.md`. Read that file before
any work on branch `feat/code-canvas`. Work one build step per session.
Graphify is set up for this repo: read `graphify-out/GRAPH_REPORT.md` before searching
or opening files; if it is missing, do Step 0 of the plan first.
Code is the single source of truth; the graph is derived. Every user action must be a
typed command usable by agents.

Progress on `feat/code-canvas`: Step 0 (Graphify), Step 1 (Python indexer,
`packages/indexer`, `pnpm flowcode index|query`), Step 2 (local mode and the drill-down
canvas), the UI pass (`docs/CODE_CANVAS_DESIGN.md`), Step 3 (JS/TS indexing) and the
large-level work (search, filter, list view, virtual groups) done 2026-12-08; Step 4
(session token, live updates, editing, terminal) done 2026-12-09. Also done 2026-12-09:
terminal usability, `references` edges and `variable` blocks, sub-project scopes, the fact
cache on disk and the incremental cross-file pass, the neutral dark theme, boundary pins,
HTML and CSS, saving a built pipeline into the open project, and the `flowcode <folder>`
command with `AGENTS.md`. Open: the rest of Step 5 (dogfooding), then the list under
"After MVP" in the plan.
The branch has 1,761 tests (types 131, indexer 340, api 308, web 477, code-gen 95, the rest
unchanged);
`main` is still at 1,015.

**For code-structure questions about this repository, use `flowcode query` first** (since
Step 3 it reads TypeScript, so it reads FlowCode). Save a graph once per session and query
it; the node reference can be a full ID, the end of one, or a name:

```bash
pnpm -s flowcode index . --out .flowcode/self-graph.json
pnpm -s flowcode query callers getLevelView --graph .flowcode/self-graph.json
pnpm -s flowcode query callees "level-layout.ts::computeLevelLayout" --graph .flowcode/self-graph.json
pnpm -s flowcode query outline apps/web/src/lib/level-layout.ts --graph .flowcode/self-graph.json
```

`query users <node>` lists who uses a function, class or variable as a value without
calling it (a table of handlers, a callback); check it as well as `callers` before removing
anything. `AGENTS.md` has the whole list of commands and the ID format.

It answers who calls what, what a file defines and imports, and the path between two nodes.
It does not follow a function passed by reference or the type of a local value. Graphify
stays as the fallback, and for questions about documents.

Running the code canvas on a project (Python, JavaScript, TypeScript, HTML; `.` opens the
folder you are in):

```bash
flowcode <folder>             # from any folder: builds if needed, one server, prints the link
```

`flowcode` is `bin/flowcode.mjs`, put on the PATH by `npm link` in this repository (undo:
`npm unlink -g flowcode`). It serves the built page and the API from one port, the first
free one from 3001. It serves the last build, so for work on FlowCode itself use the two
development servers, which reload on change:

```bash
pnpm --filter @flowcode/types build && pnpm --filter @flowcode/indexer build
pnpm canvas <folder>          # API in local mode on 127.0.0.1:3001, indexes at start
pnpm --filter web dev         # UI on http://localhost:5173
```

Both commands print a link that ends in `#token=...`. Open the canvas through that link:
the server answers only requests that carry the token of its current run. Never paste the
token into a file that is committed.

Local mode (`FLOWCODE_MODE=local`, or `pnpm canvas`) loads no database, auth, quota or
storage code: `apps/api/src/index.ts` picks `local/local-server.ts` or `cloud-server.ts`.
It has no accounts, so it binds to loopback, refuses requests that do not come from the
web app (`local/origin-guard.ts`) and requires a per-session token on every HTTP request
and WebSocket (`local/session-token.ts`). Register any new route after those two guards,
and register the WebSocket plugin before them (see the note in `local-server.ts`). The one
thing served without the token is the built page's own files (`local/web-app.ts`): a plain
GET outside `/api/`, never a WebSocket upgrade. Keep project data out of that path.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:

- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
