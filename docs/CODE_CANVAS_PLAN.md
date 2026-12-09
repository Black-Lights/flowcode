# FlowCode → Code Canvas: pivot plan and handoff

Written 2026-12-08 from a planning conversation with Ammar. This file is the full context
for continuing the work in Claude Code on the laptop. Put it at `docs/CODE_CANVAS_PLAN.md`
and reference it from `CLAUDE.md` (snippet at the bottom).

## 1. The idea in one paragraph

Turn FlowCode from a data-science pipeline builder into a "Cadence Virtuoso for software":
open any existing project folder (.py, .js/.ts, .html ...) and see it as blocks connected by
edges on a canvas. Double-click a block to descend one level (project → folder → file →
class → function), like descending into a sub-circuit. Edit the code inside a block, run a
block ("simulate"), and watch values on edges like probes. A built-in terminal lets any CLI
coding agent (Claude Code, Codex CLI) work inside the app while the graph updates live.

**Original and continuing goal of FlowCode: make it easy for AI agents to work inside the
system.** Every design choice below is checked against that goal (section 6).

## 2. Prior art (so we know what is new)

| Tool                                                              | What it covers                                         | What it lacks                                   |
| ----------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------- |
| Simulink / LabVIEW                                                | Hierarchical blocks, descend, edit, simulate           | Cannot import ordinary code                     |
| Code Canvas, Code Bubbles, Debugger Canvas (MSR / Brown, 2010-11) | Zoomable canvas of real code; debug values on bubbles  | Research prototypes, dead                       |
| Haystack Editor (YC S24)                                          | Functions/classes as a graph on a canvas, VS Code fork | Flat, no hierarchy descent, no block simulation |
| Sourcetrail (discontinued 2021, forks alive)                      | Dependency graph + code view                           | Read-only                                       |
| CodeViz                                                           | Architecture → function-call zoom levels               | Mostly explore, not edit/run                    |
| Enso, Unit                                                        | Code and graph are the same thing; collapsible nodes   | Own languages, not Python/JS                    |
| Graphify                                                          | AST knowledge graph for agents to save tokens          | No visual editing canvas                        |

**Gap we fill:** auto-built hierarchy from an existing codebase + edit real code in a block

- run one block in isolation with probes + agents working on the same graph.

## 3. Decisions already made

1. **Transform FlowCode itself** (it was idle since v0.6.0). The tag `v0.6.0` preserves the
   data-science pipeline builder that the CV refers to. Do the pivot on a long-lived branch
   (`feat/code-canvas`) until the MVP works; do not break `main`.
2. **Code is the single source of truth.** The graph is never stored as a second copy.
   - Code → graph: a parser regenerates the graph from files.
   - Graph → code: every canvas action is applied as a code edit, then the file is
     re-parsed. (Add block = create function; draw edge = insert call/import; rename block
     = rename symbol.)
   - The existing transpiler stays as the "build a new pipeline from blocks" path; its
     output is ordinary Python that the parser reads back.
   - Only layout (positions, collapsed state) is persisted separately, in a sidecar file
     keyed by stable node IDs.
3. **Local-first.** The app runs on the user's machine against a real folder. Start as a
   local server opened in the browser (`flowcode <folder>`); Tauri (old Phase 3A) comes
   later. Auth, quota, S3 and BullMQ are bypassed in local mode, not deleted.
4. **Terminal is in the MVP**, because "watch your agent work on the map" is the most
   distinctive feature and makes every CLI agent work with zero integration.
5. **MVP first, then dogfood.** Use it daily on FlowCode itself and on a real repo
   (e.g. deepagents) to find bugs and improvements.

## 4. What exists in the repo and how it is reused

| Existing piece                                                                                                    | Reuse                                                           |
| ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `apps/web` React Flow canvas, `BlockNode`, `CustomEdge`, minimap, undo/redo, resizable panels                     | Canvas shell for the hierarchical view                          |
| `packages/types/src/graph.ts` (`FlowGraph`, `FlowNode`, `NODE_TYPE.GROUP` declared but unused)                    | Extend with hierarchy fields (section 5)                        |
| `packages/graph-engine` (validate, traverse, topological sort)                                                    | Works per level of the hierarchy                                |
| `packages/code-gen` transpiler with `BlockMapping` (node → line range)                                            | Same idea in reverse: every node carries a source range         |
| `apps/api/src/services/execution-service.ts` Docker sandbox + WebSocket streaming, run modes full/selection/quick | Basis for "simulate one block"; add a local (non-Docker) runner |
| `packages/agentic` ReAct loop + typed tool registry                                                               | Tools become the shared command layer (section 6)               |
| `ConsolePanel` (read-only output)                                                                                 | Sits beside the new terminal panel                              |

Missing today: any code parser (no AST/tree-sitter anywhere), any hierarchy in the graph,
a terminal, a file watcher, a code editor component (only `CodeViewer`).

## 5. Architecture of the new parts

### 5.1 New package `packages/indexer` (headless, no UI imports)

- Input: a folder path. Output: a `CodeGraph` (JSON).
- Parser: **tree-sitter** (one library for Python, JS/TS, HTML). Deterministic, no tokens.
- Node kinds: `project`, `folder`, `file`, `class`, `function`, `method`,
  later `statement-group`.
- Edge kinds: `imports`, `calls`, `inherits`, `references`, and for HTML
  `loads-script` / `loads-style` / `links-to`.
- **Stable node IDs derived from the code, not random:**
  `py:src/app/parser.py::Parser.parse`. Layout, agents and URLs all key on this.
  - **Known limit: IDs are path-based, so they change when a file is moved or renamed**
    (and when a symbol is renamed). After a move, the old IDs disappear and new ones
    appear; saved layout and any agent reference to the old ID are orphaned.
  - **Fix, in Step 4:** every node carries a `hash` of its source text. The graph diff
    pairs a removed node with an added node of the same kind and hash and reports it as
    `moved { from, to }` instead of remove + add, and the layout sidecar is re-keyed from
    that. A file moved and edited in the same change falls back to remove + add.
- Every node carries `{ filePath, startLine, endLine, startByte, endByte }`.
- Every edge carries `confidence`: `exact` (resolved import) or `heuristic` (name match).
  Later an LSP pass (Pyright / tsserver) upgrades heuristic edges.
- Incremental: re-index a single changed file and emit a graph diff
  (`added / removed / changed` node IDs).
- CLI: `flowcode index <folder> --json` and
  `flowcode query callers <nodeId>` etc. (see 6).

### 5.2 Schema changes in `packages/types`

Add a `CodeGraph` alongside `FlowGraph` (do not mutate `FlowGraph` in place):

```ts
interface CodeNode {
  id: string; // stable symbol ID
  kind: CodeNodeKind;
  parentId: string | null;
  label: string;
  language: 'python' | 'javascript' | 'typescript' | 'html';
  source: { filePath: string; startLine: number; endLine: number };
  childCount: number; // lets the UI lazy-load a level
  signature?: string; // params + return annotation, becomes ports
}
interface CodeEdge {
  id: string;
  source: string;
  target: string;
  kind: CodeEdgeKind;
  confidence: 'exact' | 'heuristic';
}
```

Edges between deep nodes are **lifted** when viewing a higher level: a call from
`a.py::f` to `b.py::g` shows as one aggregated `a.py → b.py` edge at file level.

### 5.3 Web app

- **Level view:** the canvas shows the children of one container node. Double-click
  descends; breadcrumb (`Project › src › parser.py › Parser › parse`) ascends.
- **Layout:** `elkjs` layered layout per level; user-moved positions saved to
  `.flowcode/layout.json` keyed by node ID.
- **Editor:** Monaco inside a block panel, scoped to the node's line range, saves to the
  real file.
- **Terminal:** `xterm.js` in the bottom panel, `node-pty` in the API over WebSocket,
  cwd = project folder.
- **Live updates:** `chokidar` watcher → incremental re-index → graph diff over WebSocket →
  changed blocks pulse. This works for edits from the editor, the terminal, or any agent.

### 5.4 API (local mode)

`FLOWCODE_MODE=local` skips auth/quota middleware. New routes: `/index`, `/graph/:nodeId`
(children of a node), `/file` read/write by range, `/terminal` (WebSocket), `/watch`
(WebSocket graph diffs).

Local mode has no accounts, so the server must not be reachable by other web pages:

- It listens on `127.0.0.1` only.
- Every request passes an origin guard (`apps/api/src/local/origin-guard.ts`, since
  Step 2). The `Host` header must name this machine, which stops DNS rebinding. A request
  with an `Origin` header must come from the web app's own origin
  (`FLOWCODE_TRUSTED_ORIGINS`, default the dev server on port 5173). A request with no
  `Origin` is refused when the browser marks it as made by another site
  (`Sec-Fetch-Site`). Programs that are not browsers (curl, an agent) pass.
- _Since Step 4 the per-session token below is in place and required on every request._
- **That is enough for read-only routes and the layout sidecar, and not enough for
  Step 4.** `/file` writes and `/terminal` give whoever reaches them the user's shell, and
  a browser does not apply the same-origin policy to WebSocket connections. Step 4 adds a
  per-session token: created at server start, handed to the web app, and required on
  every HTTP request and on the WebSocket upgrade, in addition to the origin guard.

## 6. Designed for agents (the main goal)

1. **Headless core.** Indexer, graph queries and code edits are plain packages with a CLI.
   Nothing an agent needs requires the UI to be open.
2. **One command layer.** Every user action (descend, rename symbol, create function,
   connect, run block) is a typed command with a Zod schema, registered in the existing
   tool registry in `packages/agentic`. The UI, the built-in agent and external agents all
   call the same commands. No UI-only behaviour.
3. **Stable, readable IDs** so an agent can say `py:src/app.py::main` and both the human
   and the canvas know what it means.
4. **Query before read.** `flowcode query` answers "what calls X", "what does X import",
   "outline of file Y", "path from A to B" in a few hundred tokens instead of the agent
   grepping and reading whole files. This is the same token-saving mechanism Graphify
   uses, and it is our own product's index, so we dogfood it.
5. **MCP server** (after MVP) exposing the queries and commands, plus `focus(nodeId)` so an
   agent can point the human's canvas at what it is working on.
6. **Graph diffs as events.** Agents and UI subscribe to the same change stream.
7. **`AGENTS.md` + `CLAUDE.md` generated section** telling agents to use `flowcode query`
   before searching raw files.

## 7. Saving tokens during development

**Graphify is used for developing this project.** Set it up in Step 0 (section 9) before
any other work. Rules for Claude Code in this repo:

- If `graphify-out/GRAPH_REPORT.md` exists, read it before using Glob/Grep or opening
  files, and navigate via the graph to the few files that matter.
- If it does not exist, stop and do Step 0 first.
- After a large change (new package, many files moved), rebuild with `/graphify .`
  or keep `graphify . --watch` running in a second terminal so the graph stays current.
- The code/AST path is local and costs no tokens. Do not run deep/semantic extraction
  over `docs/` (large .md/.pdf/.docx files) without asking Ammar; that path uses an LLM
  and costs tokens.
- Treat the advertised "71x" saving as a best case, not a promise.
- Once our own `flowcode query` covers this repo (end of Step 3, when it reads
  JS/TS; Step 1 reads Python only and FlowCode is almost all TypeScript), prefer it for
  code-structure questions here and keep Graphify as the fallback. That is dogfooding.
- Keep `CLAUDE.md` short and point to this file; work one step per session; start each
  session from a fresh context with the step's section only.
- Add `graphify-out/` and `.flowcode/` to `.gitignore`.

## 8. MVP scope

In: local mode; Python + JS/TS + HTML indexing; hierarchical drill-down with breadcrumbs;
auto layout; Monaco editing that saves to file; terminal; live graph updates with change
highlights.

Also in (cheap join of the two modes): the existing pipeline builder saves its generated
Python as a normal `.py` file inside the open project folder (default
`pipelines/<name>.py`, plus the `.fc` file next to it). The watcher indexes it, so a
built pipeline appears in the code view as an ordinary file block. Do this in Step 5.

Out (after MVP): canvas actions that write code; run-one-block with probes; MCP server;
LSP-accurate edges; Tauri; statement-level dataflow inside a function.

**Full join of the modes (after MVP, not a separate feature).** The pipeline canvas and
the code canvas become one when the statement-level dataflow view exists: a pipeline is
that view applied to a script, and the pipeline builder is the same view started empty.
Until then, reopening a hand-edited generated `.py` as pipeline blocks is not supported;
the `.fc` file remains the way to reopen a pipeline as blocks. Do not build a one-off
code → `FlowGraph` converter in the meantime.

## 9. Build steps

Estimate: 3-5 focused days to a rough prototype, about 2 weeks to something dependable.
These are estimates; revise after step 1.

**Step 0 - Graphify setup (once, about 10 minutes).**
Needs Python 3.10+ on the laptop (Windows). Run in the repo root:

```bash
python --version                 # must be 3.10 or newer
pip install graphifyy            # note the double "y": PyPI package name
graphify install                 # registers the /graphify skill (Windows is auto-detected;
                                 # if not: graphify install --platform windows)
```

Then inside Claude Code, in the repo:

```
/graphify .
```

Then back in the terminal:

```bash
graphify claude install          # adds a CLAUDE.md section + a hook so Claude reads the
                                 # graph report before every Glob/Grep
```

Finally add `graphify-out/` and `.flowcode/` to `.gitignore` and commit
(`chore(deps): set up graphify for development`).
Done when `graphify-out/GRAPH_REPORT.md` and `graphify-out/graph.json` exist and a new
Claude Code session mentions the knowledge graph before searching.
If a command differs from the above, trust `graphify --help` and the project README
(github.com/safishamsi/graphify); the tool changes quickly.

**Step 1 - Indexer (Python).**
`packages/indexer` with tree-sitter; `CodeGraph` types + Zod schemas; stable IDs;
imports + calls (heuristic) + inherits edges; CLI `flowcode index` / `flowcode query`;
tests on fixtures and on the FlowCode-independent sample repo. Done when
`flowcode index <some python repo> --json` is correct on a real repo and
`flowcode query callers <id>` works.

_Status: done 2026-12-08 on `feat/code-canvas`. Details in `packages/indexer/README.md`;
the checks below are repeatable with the scripts in `packages/indexer/scripts/`._

- Checked against `langchain-ai/deepagents` at commit `8b778a3` (1,296 Python files,
  30 MB), using Python's own `ast` module as the reference: all 36,517 definitions found
  with the same kind and start line; all 199,823 call sites counted in the same scope;
  all 18,651 import statements accounted for; every byte range slices to its lines. 18
  definitions end later than in `ast` because trailing comment lines in the body are
  kept.
- Edges on that repo: all 4,643 import edges point at a module the statement names. Of
  59,001 call sites on `exact` edges, 58,913 have the target's name on the call line and
  the other 88 are import aliases. `heuristic` call edges (6,256) are name matches and
  their precision was not measured.
- _Measured 2026-12-09_ with Pyright as the reference
  (`scripts/check_heuristic_with_pyright.mjs`): of the 6,256 heuristic call edges it judges
  4,921, and 4,853 of those are right (98.6%). Of the 1,335 it cannot judge, a random
  sample of 100 read by hand has 86 right. Together about 96%, so the rule was not changed.
- Dropped calls are counted per node (`callStats`), not lost: 66,769 resolved, 27,828
  ambiguous, 105,226 unmatched on that repo.
- Speed: about 10 s for that repo, 7.5 s of it in per-file extraction. A query re-indexes
  every time unless given `--graph`. Per-file extraction is pure, so caching facts by
  file hash is the first thing to do in Step 4.
- `flowcode query` cannot be dogfooded on FlowCode itself until Step 3 adds JS/TS;
  Graphify stays the way to navigate this repo until then.

**Step 2 - Local mode + drill-down UI.**
`FLOWCODE_MODE=local`; `/index` and `/graph/:nodeId`; level view, double-click descend,
breadcrumbs, edge lifting, elkjs layout, layout sidecar. Read-only code panel.
Done when you can open a folder and navigate project → function.

_Status: done 2026-12-08 on `feat/code-canvas`._ Start it with `pnpm canvas <folder>`
(API, local mode, port 3001) and `pnpm --filter web dev` (UI, port 5173).

- **Routes** (all under `/api/v1`, shapes in `packages/types/src/code-level.ts`):
  `GET /index` and `POST /index` (state, summary, index again); `GET /graph/:nodeId` (one
  level: blocks, lifted edges, saved positions); `GET /node/:nodeId` (one block's edges
  across its boundary); `GET /source/:nodeId` (file text and the node's range);
  `PUT` and `DELETE /layout/:nodeId`. `GET /health` reports `mode`, which is how the web
  app chooses between the code canvas and the pipeline builder.
- **Index once, in memory.** The server indexes at start and on `POST /index`. It answers
  while it indexes (the graph routes answer 503 until the first graph is ready) and keeps
  the previous graph when a later index fails.
- **Lifting is headless.** `getLevelView` lives in `packages/indexer`
  (`flowcode query level <node>`), so an agent reads the same level the canvas draws.
  Edges inside one block are left out; edges with one end outside the level are counted
  on the block (`external.in` / `external.out`) and listed in the side panel.
- **Canvas.** Double-click descends (into a leaf too, where the code panel shows its
  text), the breadcrumb and the browser's back button ascend, and the open level is in the
  URL hash (`#/code/<node ID>`). A lifted edge is dashed only when every edge behind it
  is heuristic; a mixed edge is solid and its label gives the guessed share. A block's
  badge counts `ambiguous` calls only; the tooltip gives the full split.
- **Layout.** elkjs layered layout in a web worker for levels up to 150 blocks (in two
  passes since the UI pass: exact edges fix the layers, guessed edges are routed after), a
  grid in source order above that. The first drag in a level saves the position of every block of
  that level to `.flowcode/layout.json` (flat map by node ID, sorted keys); "Reset
  layout" forgets them.
- **Commands.** `open-level`, `select-node`, `set-positions`, `reset-layout` and
  `reindex` are a Zod union (`packages/types/src/code-commands.ts`) and the store's
  `dispatch` is the only way the UI acts. They are not in the `agentic` tool registry
  yet: no channel from an agent to an open canvas exists before Step 4.
- **Measured on deepagents** (1,296 files, 37,975 nodes, 61,530 edges; dev build):
  indexing takes about 10 s at server start; a level answers in 6 to 65 ms; five
  double-clicks lead from the project to a function in `graph.py`. The largest level, a
  class with 701 methods and 1,424 lifted edges, opens in about 0.5 s on the grid but
  zooming it runs at about 0.15 s per frame, against 7 ms on a 10-block level.

**Follow-ups after Step 2, in order:**

1. _Done 2026-12-09 (`docs/CODE_CANVAS_DESIGN.md`, section 6d): one pin per outside block
   at the nearest shared level, users on the left and used blocks on the right, at most
   eight a side; `LevelView.boundary` carries them, so `flowcode query level` lists them
   too._
   **Boundary pins for edges that leave the level.** Most edges cross the level boundary
   (in `libs/code/tests/unit_tests`, 12 edges stay inside the level and 14,893 leave it),
   and today they are only a pair of counts on the block. Draw them as pins on the edge of
   the canvas, one per outside block at the nearest shared ancestor level, like the pins
   of a sub-circuit, so a level shows what it depends on without opening the side panel.
2. Large levels. After the UI pass zooming the 701-block level takes about 38 ms per frame
   in the dev build (it was about 150 ms): wires no longer carry a second hit-test path and
   their labels are not drawn when zoomed out. It is still a wall of 701 blocks; grouping
   them (by prefix, or by what calls what) is the real fix.

   _Done 2026-12-08 (`docs/CODE_CANVAS_DESIGN.md`, section 6a):_ a level above 150 blocks
   opens as a sortable list; every level has a filter box; Ctrl+K searches the whole
   project (`GET /search`, the `find` query with loose matching); and a large level is
   divided into virtual groups with stable IDs (`<node>#prefix:<words>`,
   `<node>#calls:<block>`), shown as a Groups view and as one extra level per group. The
   graph and its node IDs are unchanged. New commands: `set-view`, `filter-level`, and
   `view` on `open-level`. On the 701-method class: 36 groups, the largest 59; grouping
   takes about 30 ms, a search about 30 ms.

_Done in the UI pass of 2026-12-08 (`docs/CODE_CANVAS_DESIGN.md`):_ the canvas was redrawn
against the project's design standard (block outlines by kind, ink / pencil / redline, light
and dark themes); dense levels are laid out in two passes so that guessed edges cannot
collapse the layers (`libs`: from one row to four layers), with wires routed at right angles;
and a signature no longer carries comments from the source line.

**Step 3 - Indexer (JS/TS).**
Moved here on 2026-12-08 from the last step, ahead of the editor and terminal. FlowCode is
almost all TypeScript, so until the indexer reads it neither `flowcode query` nor the
Step 2 canvas can be used on this repo.
Add the JavaScript and TypeScript grammars (`.js`, `.jsx`, `.ts`, `.tsx`; file IDs
`js:` and `ts:`) behind the existing `LanguageExtractor` interface: functions, classes,
methods and functions assigned to a name; `imports`, `calls` and `inherits` (`extends`)
edges with the same `exact` / `heuristic` rule and the same per-node `callStats`.
Module resolution for ES imports: relative paths, index files, `tsconfig` paths and
workspace package names (`@flowcode/*`).
The cross-file pass in `packages/indexer/src/resolve/` encodes Python's scoping today;
split it per language before adding JS/TS rules.
Check it the way Step 1 was checked: against an independent parser (the TypeScript
compiler API) on a whole real repo, with the scripts kept next to the Python ones.
Done when `flowcode index .` is correct on FlowCode itself and `flowcode query callers
<id>` answers code-structure questions about this repo.

_Status: done 2026-12-08 on `feat/code-canvas`. Details in `packages/indexer/README.md`;
the checks are repeatable with `packages/indexer/scripts/compare_with_tsc.mjs` and
`check_edges_with_tsc.mjs`._

- **Split first.** `resolve/` no longer names a language. Each family (Python; JavaScript
  and TypeScript together) supplies a `LanguageRules`: what `self` is called, whether a
  class body is a scope, the built-in names, how an import finds its file and what it
  binds. Names are only matched inside one family.
- **What is a block.** Function and class declarations, variables holding a function or a
  class, methods, class fields and object-literal properties holding a function. A JSX
  element counts as a call to its component.
- **Module resolution.** Relative paths with the extension and index rules, `tsconfig`
  `paths` and `baseUrl`, and workspace package names, where a `main` in a build folder is
  read as the source of the same name.
- **Checked on FlowCode itself** (364 JS/TS files) against the TypeScript compiler:
  all 1,153 definitions identical in kind, name and lines; all 20,568 call sites in the
  same scope; all 1,311 import statements accounted for. With the type checker: 891 of
  891 project imports resolve to the same file, 17 of 17 `extends` agree, none of 1,330
  exact call edges is contradicted (1,274 confirmed, 54 in files no tsconfig covers, 2
  unverifiable), and of 232 heuristic call edges it could judge, 228 are right (98.3%).
  The graph has the edge for 4,126 of the 4,203 call sites the checker resolves to a
  project definition (98.2%).
- **Speed.** Indexing this repository takes about 0.9 s; a query from a saved graph about
  1.1 s, most of it starting Node.
- **`flowcode query` is now the way to navigate this repository**, with Graphify as the
  fallback (section 7).
- **Left for later:** following the type of a local value (`const cache = createCache();
cache.get()`), which is most of the 77 missed call sites. (`references` edges for
  functions passed by reference came on 2026-12-09.)

**Step 4 - Editor, terminal, live updates.**
Monaco per block with save; xterm.js + node-pty; chokidar + incremental re-index + graph
diff stream; change highlights. Cache per-file facts by file hash first, so a re-index
only parses what changed. Before the terminal or any write route is reachable, add the
per-session token for HTTP and WebSocket described in 5.4; the Step 2 origin guard alone
does not protect a WebSocket. Done when running Claude Code in the built-in terminal
visibly updates the graph.

_Status: done 2026-12-09 on `feat/code-canvas`._

- **node-pty first.** Version 1.1.0 installs from a prebuilt Windows binary (no compiler)
  and was run on the development machine before anything was built on it.
- **Session token** (`apps/api/src/local/session-token.ts`). Made when the server starts,
  32 random bytes. Every HTTP request and every WebSocket upgrade must carry it, after the
  origin guard: HTTP as a bearer token, a WebSocket as a subprotocol it offers
  (`flowcode.token.<token>`; the server answers `flowcode.v1` only). No route hands it
  out. `pnpm canvas` prints a link with the token in the URL fragment; the web app keeps
  it for the tab and removes it from the address. Only a CORS preflight is exempt. The
  WebSocket plugin has to be registered before the guards, or a refused upgrade leaves
  its socket open.
- **Fact cache and updates** (`packages/indexer/src/project-indexer.ts`). Facts are kept
  in memory by language and content hash; `update(paths)` parses only changed files and a
  moved file is not parsed at all. (Since 2026-12-09 the facts are also kept on disk and
  the cross-file pass is incremental; see the speed pass below.)
- **Watcher and diff.** chokidar reports changes (120 ms after the last event), the graph
  is rebuilt, and `diffGraphs` gives added, removed, changed and moved node IDs, pushed on
  the `/watch` WebSocket. Moved nodes are found by kind and hash, files first; the layout
  sidecar is re-keyed from them.
- **Marks.** The server keeps the innermost changed nodes nobody has looked at
  (`LevelBlock.changes`, `IndexStatus.unseenChanges`, `POST /seen`). The canvas draws a
  revision cloud round a block that holds one; selecting the block shows its code and
  clears the mark. In a level the user arranged, a new block is placed beside the blocks it
  is connected to and nothing else moves.
- **Editing.** The code panel is an editor. `PUT /source/:nodeId` carries the hash of the
  file the edit started from; when the file on disk no longer has it the server writes
  nothing and answers 409 with the file as it is, and the panel compares the two and lets
  the user keep one. The write is atomic and the real path must be inside the project.
- **Terminal.** One shell per server through node-pty, in the project folder, kept across
  page reloads with its last output; `/terminal` WebSocket; xterm.js panel under the
  canvas. The shell's environment carries `FLOWCODE_API_URL` and `FLOWCODE_TOKEN`, so an
  agent run in it can query the graph.
- **Measured on deepagents** (1,328 files): from the file event to the new graph, nine
  saves took 1.29 to 1.75 s, median 1.41 s, of which about 1.1 s is the cross-file pass
  over all files, 0.09 s the diff and 0.12 s the wait for further events. A 33,000-line
  file took 1.73 s.
- **Checked in Chrome:** a command typed in the built-in terminal appended a function to a
  Python file and wrote a TypeScript file (deepagents has no TypeScript of its own); the
  graph followed both and the new blocks were marked.
- **Left for later:** canvas commands are still not in the `agentic` tool registry.

**Graph accuracy pass (2026-12-09, after first use on real projects).**

- **Variables and `references`.** A name assigned at module level is a block of kind
  `variable`, and a function, class or variable used as a value without being called gives
  a `references` edge, followed through the code's own bindings only. A registry such as a
  table of handlers is now a hub instead of a list of functions with "Used by (0)".
- **Sub-projects.** A folder with its own `.git`, `pyproject.toml`, `setup.py` or
  `package.json` is a separate scope: an import is followed into another one only when it
  names the one nearest candidate, and a name match leads only into the caller's scope or
  one it imports from. On a folder with twelve copies of one project the edges between
  copies went from 17,337 to 0.
- **Two name-match rules**: no match of `self.inner.method()` to the class the call is
  written in, and none from code outside the tests to a definition in a test file. Against
  Pyright on deepagents the judged precision is 98.9% (was 98.6%) and the estimate for all
  heuristic call edges about 98% (was 96%).
- Details and all numbers: `packages/indexer/README.md` and `scripts/README.md`.

**Speed pass (2026-12-09).**

- **Facts on disk.** The canvas server writes the facts of every file to
  `.flowcode/cache/facts.json` in the project and starts from them: a file whose size and
  modification time are unchanged is not read. A folder of twelve copies of one project
  (3,500 files) starts in 4.0 s instead of 13.7 s, the test repository in 1.9 s instead
  of 12.9 s (2.1 s and 13.9 s as the server reports them). What is left is the cross-file
  pass, which a start still does in full.
- **Incremental cross-file pass.** A change resolves only the files it can reach
  (`GraphBuilder`, `packages/indexer/README.md`). On the test repository, from the file
  being written to the block on screen: 0.26 to 0.28 s for an added function, 0.38 to
  0.41 s for a removed one, 0.24 to 0.26 s for an edit inside a function. It was 1.3 to
  1.75 s to the new graph alone. The watcher's 120 ms wait for further events is in
  those numbers.

**HTML and the join of the two modes (2026-12-09, from Step 5).**

- **HTML.** An HTML file is a file block with `loads-script`, `loads-style` and `links-to`
  edges to files of the project, and a CSS file is a file block with nothing inside.
  Checked against parse5 on six projects: 181 pages, 15,498 elements that load or link, no
  difference (`packages/indexer/scripts/README.md`).
- **The cheap join.** In local mode the pipeline builder opens at `#/pipeline` with no
  login, and "Save to project" writes `pipelines/<name>.py` and `pipelines/<name>.fc` into
  the open folder (`POST /api/v1/pipelines`). The server generates the Python from the
  blocks itself, the file name can only be a plain name inside `pipelines`, and a file
  that was edited by hand is not replaced without asking. The watcher indexes the file, so
  the pipeline is in the code canvas at once. Running a pipeline and the AI features still
  need the hosted server.

**One command and the agents' guide (2026-12-09).**

- **`flowcode <folder>`** (`bin/flowcode.mjs`, on the PATH after `npm link` in this
  repository) builds what is not built, starts one server on the first free port from 3001
  and prints the link. The local server serves the built page itself
  (`local/web-app.ts`), so the page and the API have one origin and no dev server is
  needed. The page's own files are given without the session token, since a page has to
  load before it can carry one; they hold no project data. Everything under `/api/` and
  every WebSocket still needs the token, the origin guard still runs first, and with a
  page of its own the server no longer trusts the dev server's origin. Another site may
  open the page in a tab (a link in a chat), but not in a frame and not as a script.
  `flowcode index` and `flowcode query` are passed to the indexer's command line.
- **`AGENTS.md`** at the root: the rule to query before reading files, how to start the
  canvas, the query commands, the ID format, and the two variables an agent finds in the
  canvas terminal.
- **`flowcode query users|uses`**: the `references` edges on the command line. Until
  now only the canvas showed who uses a function as a value.

**Release check of the hosted server (2026-12-09).**

Run once with a Postgres and an S3 store made for the check, the sandbox image built from
`Dockerfile.sandbox`, and a test user created through the server's own auth code (sign-in
is GitHub or Google only, and the dev user of the login page exists in the browser alone).
Signed in, the builder loaded, the quota and the file store answered, a CSV was uploaded
and dragged in as a Read CSV block, and the run reached the sandbox. It then failed: the
generated Python was not valid. Two defects of the transpiler, both also on `main`, and
one of the page:

- A wire was looked up by bare port id; the canvas and the graph engine name it
  `<node>-input-<port>`. A method block lost the block wired to it (`pd.to_csv(...)`).
- A parameter was passed by its label (`Write Index=False`); the type says the keyword is
  `pythonName` or the id. 8 of the 51 library blocks gave a syntax error on their own; now
  none does. A `code` parameter is written as Python, not as a string.
- The page ignored the exit code, so a failed run read "Completed" with ticks on the
  blocks. It now reads "Failed after ..., exit code 1" and ticks nothing.

After the fixes Read CSV → Write CSV ran in the browser with exit code 0. Not checked:
the other blocks at run time, the AI features (they call the paid API), sign-in through
GitHub or Google, and the hosted server on any machine but this one. What it needs to
start from the repository alone, a compose file and migrations, does not exist yet.

**Step 5 - HTML + dogfooding.**
Add the HTML grammar and the HTML edges (`loads-script`, `loads-style`, `links-to`); use
the tool on FlowCode itself and one external repo; fix performance (lazy levels), layout
and wrong edges. Write `AGENTS.md`.
Make the pipeline builder export into the project folder (see MVP scope) so built
pipelines show up in the code view.

**After MVP, in order:** graph → code commands (create/rename/connect) → run one block
with probes (local runner first, Docker optional) → MCP server → LSP edges → Tauri.

## 10. Known risks

- Python call resolution is fuzzy in dynamic code; label heuristic edges visibly.
- Path-based node IDs change on file move or rename; hash matching in the Step 4 graph
  diff is the fix (see 5.1). Until then a move looks like remove + add.
- Large repos need lazy loading per level and incremental indexing from the start.
- Auto layout usually needs several iterations to look good.
- `node-pty` needs native build tools on Windows (the dev machine is Windows:
  `C:\dev\FlowCode\FlowCode_V2_1`). Verify this early in Step 4.
- tree-sitter in Node: prefer `web-tree-sitter` (WASM) to avoid native builds on Windows.
- Local mode has no accounts. Until Step 4 adds the per-session token, the origin guard
  and the loopback address are the only protection, and the server must stay read-only
  apart from the layout sidecar.

## 11. Repo rules that still apply

From `CLAUDE.md`: never bypass Husky hooks; conventional commits with the scope enum
(`canvas, ai, agentic, graph, code-gen, execution, ui, api, quota, deps, ci`) - add new
scopes `indexer` and `terminal` to `commitlint.config.js` first; strict ESLint (no `any`);
const objects not enums; Zod schema mirrors every interface; tests alongside every module;
all existing 1,015 tests stay green.

## 12. Snippet to add to CLAUDE.md

```md
## Current direction (since 2026-12-08)

FlowCode is being transformed into a hierarchical code canvas ("Virtuoso for software").
Full plan, decisions and build steps: `docs/CODE_CANVAS_PLAN.md`. Read that file before
any work on branch `feat/code-canvas`. Work one build step per session.
Graphify is set up for this repo: read `graphify-out/GRAPH_REPORT.md` before searching
or opening files; if it is missing, do Step 0 of the plan first.
Code is the single source of truth; the graph is derived. Every user action must be a
typed command usable by agents.
```

## 13. First prompt to give Claude Code on the laptop

> Read `docs/CODE_CANVAS_PLAN.md`. Create branch `feat/code-canvas`. First do Step 0
> (Graphify setup) and confirm the graph report exists; from then on use the graph before
> searching files. Then add the `indexer` and `terminal` commit scopes and implement
> Step 1 only. Propose the `CodeGraph` types and
> the package layout first and wait for my OK before writing the parser.
