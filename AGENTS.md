# FlowCode for coding agents

FlowCode reads a project (Python, JavaScript, TypeScript, HTML) and keeps a graph of it:
folders, files, classes, functions and module-level variables as nodes; calls, imports,
inheritance and uses-as-a-value as edges. A person sees the graph as a canvas of blocks. An
agent asks it questions on the command line. Both read the same graph, and the graph is
always derived from the files on disk.

This file is for an agent that works in a project opened with FlowCode, and for an agent
that works on FlowCode itself.

## The rule: query before you read

Before you open files to find out how code hangs together, ask the graph. One query
answers "who calls this", "what does this file define" or "how does A reach B" in a few
lines, where reading would cost several files.

1. `flowcode query find <text>` when you know a name but not where it lives.
2. `flowcode query outline <file or folder>` to see what is inside before reading it.
3. `flowcode query callers <node>` and `flowcode query users <node>` before you change or
   remove something. A function with no callers may still be stored in a table or passed
   as an argument: `users` finds that.
4. Read the file only then, and only the lines the answer names (`L352-386`).

After you edit a file, query again. A query reads the files as they are now, so the answer
is never stale.

What the graph does not know: a function reached only through a string or `getattr`, the
type of a local value, anything decided at run time. An edge marked `heuristic` is a guess
from the name; check it in the code before you rely on it. `exact` edges were resolved
through imports and scopes.

## Starting the canvas

```bash
flowcode <folder>        # "flowcode ." for the folder you are in
```

It builds what is not built yet (about a minute the first time, a second after that),
starts one server on a free port from 3001, and prints the link to open:

```
Open the canvas with this link. It carries the token of this session:
  http://localhost:3001/#token=...
```

Give that link to the person you work for. The token is a secret of this run of the
server: do not write it into a file, a commit or a message to anyone else. The server
listens on this machine only. Ctrl+C stops it.

`flowcode` is on the PATH after `npm link` was run once in the FlowCode repository. Without
it, the same command is `node <FlowCode repository>/bin/flowcode.mjs <folder>`. Options:
`--port <n>` to choose the port, `--no-build` to skip the build check.

To work on FlowCode itself with hot reload, use the two development servers instead:
`pnpm canvas <folder>` (API, port 3001) and `pnpm --filter web dev` (page, port 5173).

## The query commands

They need no server. Run them in the project folder, or name it with `--root <folder>`.

```bash
flowcode query find <text> [--kind class] [--limit n]   # search nodes by name
flowcode query node <node>          # kind, file, lines, signature, call-site counts
flowcode query outline <node> [--depth n]               # the tree below a node
flowcode query children <node>      # one level below it
flowcode query callers <node>       # who calls it
flowcode query callees <node>       # what it calls
flowcode query users <node>         # who uses it as a value without calling it
flowcode query uses <node>          # what it uses as values
flowcode query imports <node>       # what its file imports
flowcode query importers <node>     # which files import its file
flowcode query path <from> <to>     # shortest path along calls, imports, inheritance
flowcode query level <node>         # one canvas level: blocks, lifted edges, pins
flowcode query stats                # counts for the whole graph
flowcode index [folder]             # summary; --json for the whole graph
```

- `--json` on any command gives machine-readable output. An error is then
  `{ "error": { "code", "message" } }` on stdout.
- Exit codes: 0 success, 1 failure (unknown or ambiguous node, unreadable folder), 2 usage
  error.
- `--deep` on callers, callees, users and uses includes everything inside the node. It is
  the default for a file or a folder.
- On a large project, index once and reuse the result:
  `flowcode index . --out .flowcode/graph.json`, then add `--graph .flowcode/graph.json`
  to each query. Index again after you change files.

## Node IDs

`<node>` in a command is a full ID, the end of one, or a name. `py:shop/cart.py::Cart.total`,
`cart.py::Cart.total`, `Cart.total` and `total` all work when they match one node. An
ambiguous reference fails and lists the candidates; pick one and ask again.

| Kind                    | ID                                          |
| ----------------------- | ------------------------------------------- |
| project                 | `project:.`                                 |
| folder                  | `dir:shop/util`                             |
| file                    | `py:shop/cart.py`                           |
| class                   | `py:shop/cart.py::Cart`                     |
| method                  | `py:shop/cart.py::Cart.total`               |
| nested function         | `py:a.py::outer.inner`                      |
| module-level variable   | `py:shop/pricing.py::TAX`                   |
| second `f` in one scope | `py:a.py::f~2`                              |
| TypeScript file         | `ts:src/cart.ts`                            |
| JavaScript method       | `js:src/cart.js::Cart.total`                |
| HTML page, stylesheet   | `html:site/index.html`, `css:site/main.css` |

The form is `<language>:<path from the project root>::<qualified name>`, with `/` in paths
on every system. An ID changes when the file moves or the symbol is renamed, so do not keep
one across such an edit: find the node again.

## Inside the canvas terminal

A shell started in the terminal panel of the canvas has two variables set:
`FLOWCODE_API_URL` (the server's API, `http://127.0.0.1:<port>/api/v1`) and
`FLOWCODE_TOKEN`. An agent run there can ask the running server instead of indexing again:

```bash
curl -s -H "Authorization: Bearer $FLOWCODE_TOKEN" "$FLOWCODE_API_URL/search?q=parse"
curl -s -H "Authorization: Bearer $FLOWCODE_TOKEN" "$FLOWCODE_API_URL/node/py%3Ashop%2Fcart.py"
```

`GET /index` reports the state of the index, `GET /search?q=` finds nodes, `GET /node/:id`
describes one node with its edges, `GET /graph/:id` is one canvas level and `GET /source/:id`
is the text of a node. The ID is URL-encoded. Every request needs the token. The person
watching the canvas sees the blocks you change marked as changed, so edit files in place
and let the graph follow.

## Working on FlowCode itself

Read `CLAUDE.md` for the rules of the repository and `docs/CODE_CANVAS_PLAN.md` for the plan.
FlowCode reads TypeScript, so the rule above holds here too:

```bash
flowcode query callers getLevelView
flowcode query outline apps/web/src/lib/level-layout.ts
```
