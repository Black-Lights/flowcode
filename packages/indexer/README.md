# @flowcode/indexer

Turns a project folder into a `CodeGraph`: a hierarchy of project, folders, files, classes,
functions and methods, connected by `imports`, `calls` and `inherits` edges. Headless, with a
CLI. Python only for now; the parser is tree-sitter compiled to WASM, so nothing is built
natively.

The graph is derived from the files and never stored as a second copy. The same folder gives
byte-identical JSON on every run: nodes and edges are sorted, and there are no timestamps or
absolute paths.

## CLI

```bash
pnpm flowcode index <folder>                 # summary
pnpm flowcode index <folder> --json          # the whole graph on stdout
pnpm flowcode index <folder> --out graph.json

pnpm flowcode query callers <node> --root <folder>
pnpm flowcode query callees <node>
pnpm flowcode query imports <node>
pnpm flowcode query importers <node>
pnpm flowcode query outline <node> [--depth n]
pnpm flowcode query children <node>
pnpm flowcode query level <node>             # one canvas level: blocks and lifted edges
pnpm flowcode query node <node>
pnpm flowcode query path <from> <to>
pnpm flowcode query find <text> [--kind class] [--limit n]
pnpm flowcode query stats
```

`pnpm flowcode` runs the TypeScript source through `tsx`. `pnpm --filter @flowcode/indexer build`
also bundles `dist/cli.js`, which is the package's `flowcode` bin.

A query indexes `--root` (default: the current folder) every time, so the answer is never
stale. Pass `--graph <file>` to reuse a graph saved with `index --out`. Add `--json` to any
command for machine-readable output; errors then go to stdout as `{ "error": { code, message } }`.
Exit codes: 0 success, 1 failure (unknown or ambiguous node, unreadable folder), 2 usage error.

`<node>` is a full node ID, the end of one, or a name: `py:shop/cart.py::Cart.total`,
`cart.py::Cart.total`, `Cart.total` and `total` all work when they match one node. An ambiguous
reference lists the candidates.

## Levels

`query level` (and `getLevelView` in code) answers what the canvas draws for one container:
its direct children as blocks, and every graph edge lifted onto those blocks. A call from
`a.py::f` to `b.py::g` shows as `a.py -> b.py` on the level that holds the two files, and as
`pkg -> lib` one level up. A lifted edge carries the number of edges behind it per kind and how
many are `exact` and `heuristic`; it is a guess only when none is exact. Edges inside one block
are left out, edges with one end outside the container are counted on the block
(`external.in`, `external.out`), and each block carries the call stats of everything inside it.
`getNodeDetails` lists the edges that cross one node's boundary.

## Node IDs

| Kind                    | ID                            |
| ----------------------- | ----------------------------- |
| project                 | `project:.`                   |
| folder                  | `dir:shop/util`               |
| file                    | `py:shop/cart.py`             |
| class                   | `py:shop/cart.py::Cart`       |
| method                  | `py:shop/cart.py::Cart.total` |
| nested function         | `py:a.py::outer.inner`        |
| second `f` in one scope | `py:a.py::f~2`                |

IDs are derived from the path and the qualified name, so they change when a file is moved or a
symbol renamed. Every node carries a `hash` of its source text so that a later graph diff can
match a moved node to its old ID.

## How edges are resolved

`imports` edges run file to file. A module is found from the file layout: relative imports
from the importing file's folder, absolute imports from the root of the file's own package, its
own folder for a loose script, the project root, and then other packages in the repository.
Imports that leave the project are listed in `externalImports` and get no node.

`calls` and `inherits` edges carry a confidence.

- `exact`: the name was followed through the code's own bindings. That covers a definition
  in an enclosing scope, a name imported from a project module (through aliases and
  re-exports), `self.method()` and `super().method()` found on the class or its resolved
  bases, and `module.function()` or `Class.method()`.
- `heuristic`: a method call on a receiver of unknown type (`parser.parse()`), linked only
  when exactly one reachable project method has that name and the name is not common outside
  the project (methods of built-in types and of everyday standard-library objects). It is a
  name match and can be wrong.

A call outside any definition starts at the file node. A parameter or local variable shadows
an outer name, so calling it resolves to nothing.

Calls that get no edge are counted, not lost. Every file, class, function and method has
`callStats: { total, resolved, ambiguous, unmatched }`, with
`total = resolved + ambiguous + unmatched`:

- `ambiguous`: the project defines that name but the target could not be chosen. Dropped.
- `unmatched`: no project definition has that name (builtins, third-party code, parameters).

## Checking against a real repository

`scripts/` holds three Python scripts that compare a graph with Python's own `ast` module
and check where its edges point. See `scripts/README.md` for how to run them and the result
on a 1,296-file repository.

## Known limits

- There is no type inference. `x = Parser(); x.parse()` is resolved by method name only.
- Assignments are not followed: `alias = function` followed by `alias()` gets no edge.
- A definition's range includes comment lines that trail its body at the body's indentation,
  where Python's `ast` ends at the last statement.
- `.pyi` stubs are not indexed. Files over 2 MB are skipped and reported in `diagnostics`.

## Layout

```
src/
  index-project.ts        scan, extract each file, resolve, assemble
  scan/                   file discovery, default ignores and .gitignore
  parse/                  tree-sitter setup, byte offsets, hashing
  languages/language.ts   FileFacts: what one file says on its own
  languages/python/       extraction, module resolution, builtin names
  resolve/                symbol tables, then imports, calls and inherits edges
  graph/                  graph assembly, queries, and levels with lifted edges
  cli/                    the flowcode command
fixtures/sample-project/  a small Python project the integration tests index
scripts/                  checks of a whole real repository against Python's ast
```

Extraction is per file and knows nothing about other files; resolution is a second pass over
all files' facts (`buildCodeGraph`). Re-indexing one changed file means replacing that file's
facts and running the second pass again.
