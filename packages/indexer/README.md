# @flowcode/indexer

Turns a project folder into a `CodeGraph`: a hierarchy of project, folders, files, classes,
functions and methods, connected by `imports`, `calls` and `inherits` edges. Headless, with a
CLI. It reads Python, JavaScript and TypeScript (`.py`, `.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`,
`.tsx`, `.mts`, `.cts`); the parser is tree-sitter compiled to WASM, so nothing is built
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
pnpm flowcode query users <node>             # who uses it as a value without calling it
pnpm flowcode query uses <node>              # what it uses as values
pnpm flowcode query imports <node>
pnpm flowcode query importers <node>
pnpm flowcode query outline <node> [--depth n]
pnpm flowcode query children <node>
pnpm flowcode query level <node>             # one canvas level: blocks and lifted edges
pnpm flowcode query level <node> --groups    # a large level as its virtual groups
pnpm flowcode query level "<node>#prefix:on" # the level of one of those groups
pnpm flowcode query node <node>
pnpm flowcode query path <from> <to>
pnpm flowcode query find <text> [--kind class] [--limit n]
pnpm flowcode query stats
```

`flowcode <folder>` (the launcher in `bin/flowcode.mjs` at the root, on the PATH after
`npm link`) opens a folder as a canvas, and passes `index` and `query` to this command line,
so the commands above work from any folder as `flowcode query ...`.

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

### Virtual groups of a large level

A level with more than 150 blocks (`LARGE_LEVEL_BLOCKS`) is also divided into groups, so a
class with 700 methods can be read a part at a time. `groupLevel` tries two divisions:

- **By name.** Blocks are grouped by the first word of their name (`on_mount` and
  `_on_key` both start with `on`; `handleKeyDown` starts with `handle`). A group that is
  still large is split by the next word.
- **By calls.** Blocks tied together by the level's edges are grouped by maximising
  modularity (the Louvain method, visiting blocks in the order of the code, so the result is
  the same every time). An edge matched by name only counts a quarter of an exact one.

The division whose largest group is smaller is used. Groups under 3 blocks, and the
smallest ones beyond 40 groups, go to a group called `others`.

A group has an ID made of the container's ID, `#`, and a key taken from the code:
`py:app.py::App#prefix:on_key`, `py:app.py::App#calls:run_agent` (the best connected block of
the cluster), `py:app.py::App#rest`. The key stays the same while that part of the code
does, so a link or a saved position of a group survives edits elsewhere. Groups exist in the
level view only. The graph has no group nodes, and every block keeps its own ID and parent.

`getLevelView(index, id)` names each block's group and lists the groups;
`getLevelView(index, id, { groups: true })` returns the groups as the blocks, with edges
lifted between groups; a group ID in place of the node ID returns that group's own level.
`getNodeDetails` accepts a group ID too.

On `DeepAgentsApp` in the test repository (701 methods): by name gives 40 groups with a
largest of 253, by calls gives 36 groups with a largest of 59, so the calls division is
used. Grouping that level takes about 30 ms.

## Indexing again, and what changed

`createProjectIndexer(root)` indexes a folder more than once and does as little as it can
each time.

**Parsing.** The facts of every file are kept by language and content hash, so a later
`indexAll()` and an `update(paths)` parse only files whose content is new. A file that was
moved or renamed is not parsed again.

**Between runs.** With `{ cache: true }` the facts are also written to
`.flowcode/cache/facts.json` in the project (`saveCache()`), once per content, with the size
and modification time of each file. The next start takes a file's facts from there without
reading the file when both are unchanged. `indexAll({ fresh: true })` reads every file
anyway, for a refresh the user asks for. A cache written by another version of the
extractors is ignored (`FACTS_VERSION`; a test fails when an extractor changes and the
version does not). The folder gets a `.gitignore` for `cache/`. The option is off by
default, so indexing a folder writes nothing into it; the canvas server turns it on.

**The cross-file pass.** `GraphBuilder` keeps the symbol tables and each file's edges. It
records what the resolution of a file looked at outside the file: other files' tables, the
lists of definitions that share a name, and names it looked for in a file and did not find.
After a change it resolves again only:

- the changed files;
- when a changed file only gained definitions, the files that had looked for one of the
  new names in it;
- when it changed in any other way that others can see (a definition, import or export
  removed or renamed), every file that looked into it;
- every file that looked up a name whose list of definitions changed, and on through any
  file whose imports bind something else as a result.

An edit inside a function body resolves one file. A file added or removed resolves
everything, because where an import leads depends on the whole set of paths. The graph is
the same one a build from nothing gives; `build.test.ts` checks that after every step of a
series of edits, and the same was checked on the test repository over 70 edits of 12
files (comments, added and removed and renamed functions, added imports).

`diffGraphs(before, after)` gives the added, removed and changed node IDs and the nodes
that moved: a removed and an added node with the same kind and hash are one node under a
new ID (files first, then what they define, then the folders around them). A file moved
and edited in one step is reported as removed and added. `getChangeLoci` narrows a diff to
the innermost changed nodes, the places a reader has to look at. Both graphs are sorted by
ID, so the diff is one walk over the two.

Measured on 2026-12-09 (Windows, Node 24; times in the indexer, without the file watcher):

| What                                                       | Before   | After  |
| ---------------------------------------------------------- | -------- | ------ |
| Test repository (1,328 files): update after a body edit    | 1.59 s   | 0.11 s |
| the same, after a function was added                       | 1.59 s   | 0.11 s |
| the same, after a function was removed (83 files resolved) | 1.59 s   | 0.25 s |
| the same, in a file of 33,000 lines (parsing it is 0.38 s) | 1.73 s\* | 0.52 s |
| Test repository: second start                              | 12.9 s   | 1.9 s  |
| Twelve copies of one project (3,500 files): second start   | 13.7 s   | 4.0 s  |

\* Measured the day before, to the new graph only and before `references` edges existed.

An update is the parse of the changed file, the cross-file pass, the lookup tables
(`createGraphIndex`, about 45 ms) and the diff (about 4 ms). The cache file is 45 MB for
the test repository and 18 MB for the twelve copies, where most files share their facts.

## Search

`query find` (and `searchNodes` in code) searches names and paths. The text is split into
words and every word must match. A word is tried as: the whole label, the start of the
label, a part of the label, a part of the ID (which covers the path), the label's initials
(`daa` finds `DeepAgentsApp`), the label's letters in order, and the ID's letters in order
when they stay close together. Results are ordered by the sum of those ranks, then by how
far apart the letters of a loose match are, then by the length of what was matched. A search
over the 38,621 nodes of the test repository takes about 30 ms.

## Node IDs

| Kind                    | ID                            |
| ----------------------- | ----------------------------- |
| project                 | `project:.`                   |
| folder                  | `dir:shop/util`               |
| file                    | `py:shop/cart.py`             |
| class                   | `py:shop/cart.py::Cart`       |
| method                  | `py:shop/cart.py::Cart.total` |
| nested function         | `py:a.py::outer.inner`        |
| module-level variable   | `py:shop/pricing.py::TAX`     |
| second `f` in one scope | `py:a.py::f~2`                |
| TypeScript file         | `ts:src/cart.ts`              |
| JavaScript method       | `js:src/cart.js::Cart.total`  |

IDs are derived from the path and the qualified name, so they change when a file is moved or a
symbol renamed. Every node carries a `hash` of its source text so that a later graph diff can
match a moved node to its old ID.

## How edges are resolved

`imports` edges run file to file. A module is found from the file layout: relative imports
from the importing file's folder, absolute imports from the root of the file's own package, its
own folder for a loose script, the project root, and then other packages in the repository.
Imports that leave the project are listed in `externalImports` and get no node.

`calls`, `inherits` and `references` edges carry a confidence.

- `exact`: the name was followed through the code's own bindings. That covers a definition
  in an enclosing scope, a name imported from a project module (through aliases and
  re-exports), `self.method()` and `super().method()` found on the class or its resolved
  bases, and `module.function()` or `Class.method()`.
- `heuristic`: a method call on a receiver of unknown type (`parser.parse()`), linked only
  when exactly one reachable project method has that name and the name is not common outside
  the project (methods of built-in types and of everyday standard-library objects). It is a
  name match and can be wrong. Two cases are never matched: `self.inner.send()` to the
  `send` of the class the call is written in (a wrapper calls what it wraps), and code
  outside the tests to a definition in a test file (a fake shares its names with the real
  thing on purpose).

A call outside any definition starts at the file node. A parameter or local variable shadows
an outer name, so calling it resolves to nothing.

Calls that get no edge are counted, not lost. Every file, class, function and method has
`callStats: { total, resolved, ambiguous, unmatched }`, with
`total = resolved + ambiguous + unmatched`:

- `ambiguous`: the project defines that name but the target could not be chosen. Dropped.
- `unmatched`: no project definition has that name (builtins, third-party code, parameters).

## Variables and `references` edges

A name assigned at module level is a block of kind `variable`: a registry, a table, a
setting. In Python that is `NAME = value`, `NAME: Type = value` and `a, b = value` anywhere in
the module's own statements; in JavaScript and TypeScript, a `const`, `let` or `var` written
as a statement of the module whose value is not a function, a class or a loaded module. A
name assigned twice is one block (the first assignment), a name that is also a function or a
class is that definition, and `__all__` and the other dunder names are left out. The calls
and uses written in the value belong to the variable, not to the file.

A `references` edge says that the source uses the target as a value without calling it:

- a function, class or method that is stored (`{"ndvi": _ndvi}`), passed (`register(handler)`),
  assigned, returned, compared (`isinstance(x, Kind)`) or read from (`Kind.RASTER`);
- a module-level variable that is read, including to call through it (`EFFECTS.get(name)`);
- a method passed through the instance (`bus.subscribe(self.on_click)`).

So a registry is a hub: the functions listed in it are its `references`, and the code that
looks things up in it references the registry.

References are followed through the code's own bindings only (the scope, imports and
re-exports, class members). Nothing is matched by name, so a `references` edge is `exact`
unless the import it went through was a guess. A name in a type annotation is not a use, a
base class is an `inherits` edge and a decorator is a call. An edge between a block and a
block inside it is left out.

## Sub-projects

A folder with a `.git`, a `pyproject.toml`, a `setup.py` or a `package.json` of its own is a
project of its own, and a separate scope for resolving names. The indexed folder is always
one. This matters when one folder holds several copies of a project (worktrees, forks side
by side) or unrelated projects.

- **Imports.** An absolute Python import is first looked for in the file's own package and
  in each project around the file. A package of another sub-project is followed only when
  it is the one nearest candidate; when two copies are equally near, the import stays
  unresolved (it is listed in `externalImports`) instead of being tied to one by chance. A
  loose script in another folder is guessed at only inside the file's own project, and never
  for the name of a standard-library module. A JavaScript package name means the copy
  nearest to the importing file.
- **Name matches.** A name match leads only into the caller's own sub-project or one it
  imports from. The same definition in several copies (the same path inside each
  sub-project, the same qualified name) counts as one candidate, and the caller's own copy
  stands for it. A definition in an unrelated sub-project is still a second candidate: two
  projects that each define `commit` do not make the name unique in either.

## JavaScript and TypeScript

The two languages are one family: a `.ts` file can import a `.js` file and the other way
round. Names are never matched across families, so a Python call is not linked to a
TypeScript method of the same name.

A definition is a function or class declaration, a variable whose value is a function or a
class (`const f = () => {}`), a method, accessor or constructor with a body, and a class field
or an object-literal property whose value is a function. A function on an object literal
(`{ run() {} }`) is a child of the definition it is written in and can only be reached through
a value (`service.run()`), never by its bare name. Interfaces, type aliases, overload
signatures and `.d.ts` files give no nodes.

A call site is a call, a `new`, a JSX element whose tag is a component (`<Panel />` calls
`Panel`), and a decorator written without parentheses. A call belongs to the innermost
enclosing definition; a function with no name of its own (a callback) passes its calls to the
definition it is written in.

An import specifier is resolved to a project file by:

- a relative path, with the extension and `index` rules (`./x.js` in TypeScript means `x.ts`);
- an alias from the nearest `tsconfig.json` with `paths` or `baseUrl` (a relative `extends` is
  followed);
- the name of a package of the same repository, to its entry. A `main` that points into a
  build folder (`dist/index.js`) is read as the source of the same name (`src/index.ts`).

`import type`, re-exports (`export { a } from`, `export * from`), `require('m')` and
`import('m')` with a literal name all count as imports. Everything else (`react`, `node:fs`)
is listed in `externalImports`.

What differs from Python in resolution:

- `this.method()` and `super.method()` are looked up on the class and its bases; `super()`
  reaches the constructor the base class writes, or the base class itself.
- A class member is never a bare name, so `helper()` inside a method means a function of the
  module, not a method called `helper`.
- When one scope defines a name more than once (two test blocks that each declare `const x`),
  a call means the nearest definition written before it, not the last one.
- `console.log()`, `Math.max()`, `setTimeout()` and the other names JavaScript provides are
  known, so they are never matched to a project method that happens to share the name.

## Checking against a real repository

`scripts/` holds scripts that compare a graph with an independent parser and check where its
edges point: Python's own `ast` module for Python, the TypeScript compiler (its parser, and
its type checker for edges) for JavaScript and TypeScript. See `scripts/README.md` for how to
run them and for the results on a 1,296-file Python repository and on this repository.

## Known limits

- There is no type inference. `x = Parser(); x.parse()` is resolved by method name only.
  Measured against Pyright on the test repository, 98.9% of the name-matched call edges it
  could judge are right, and about 98% of all of them (`scripts/README.md`). The known
  wrong case that is left: a library method that shares its name with one project method.
- Assignments are not followed as calls: `alias = function` followed by `alias()` gets no
  `calls` edge. At module level it gives two `references` edges instead: the caller uses
  `alias`, and `alias` uses `function`.
- Variables are module-level only. A class attribute and a local variable are not blocks,
  and in JavaScript a destructured declaration (`const { a, b } = config`) is not either.
- A definition's range includes comment lines that trail its body at the body's indentation,
  where Python's `ast` ends at the last statement.
- `.pyi` stubs are not indexed. Files over 2 MB are skipped and reported in `diagnostics`.
- JavaScript and TypeScript: a method call on a value is resolved by name only, so
  `const cache = createCache(); cache.get()` gets no edge when `get` is a common name. On this
  repository that is most of the 2% of calls the type checker resolves and the graph does not.
- JavaScript and TypeScript: a function passed by reference (`onClick={handleClick}`,
  `items.map(format)`) is not a call; it is a `references` edge. `Foo.prototype.bar = function () {}` and
  `module.exports.x = function () {}` are not definitions. A `this` inside an object-literal
  method is read as the enclosing class's `this`.

## Layout

```
src/
  index-project.ts        scan, extract each file, resolve, assemble
  scan/                   file discovery, default ignores and .gitignore
  parse/                  tree-sitter setup, byte offsets, hashing
  languages/language.ts   FileFacts: what one file says on its own
  languages/shared.ts     ranges, signatures and diagnostics, for every extractor
  languages/python/       extraction, module resolution, builtin names, rules
  languages/ecmascript/   the same for JavaScript and TypeScript, plus package.json and tsconfig
  resolve/                symbol tables, then imports, calls and inherits edges; what differs
                          between languages comes from each family's LanguageRules
  graph/                  graph assembly, queries, and levels with lifted edges
  cli/                    the flowcode command
fixtures/sample-project/  a small Python project the integration tests index
scripts/                  checks of a whole real repository against Python's ast and the
                          TypeScript compiler
```

Extraction is per file and knows nothing about other files; resolution is a second pass over
all files' facts (`buildCodeGraph`). Re-indexing one changed file means replacing that file's
facts and running the second pass again.
