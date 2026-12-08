# Checking the indexer against a real repository

The unit tests cover the rules on small inputs. These scripts check a whole real project
against an independent parser: Python's own `ast` module for Python, and the TypeScript
compiler for JavaScript and TypeScript.

## Python

Three scripts. They need Python 3.10 or newer and no packages.

```bash
pnpm --filter @flowcode/indexer build
node packages/indexer/dist/cli.js index <project> --out graph.json

python -I packages/indexer/scripts/compare_with_ast.py   graph.json <project>
python -I packages/indexer/scripts/check_edge_targets.py graph.json <project>
python -I packages/indexer/scripts/heuristic_report.py   graph.json <project>
```

Run them with `-I`. The project being checked is someone else's code: `-I` keeps Python
from loading anything from the current folder or the environment. The scripts parse the
project's files and never import or run them.

| Script                  | What it checks                                                                                                                                                                                         | Exit code                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| `compare_with_ast.py`   | Nodes. Every definition with its kind and line range, every byte range, the number of call sites in each scope, that `callStats` add up, that every import statement is an edge or an external import. | 1 on any unexpected difference |
| `check_edge_targets.py` | Edges. A call's target is named on the call line or is an import alias of it; an import edge's target is a module the statement names; a base class is named on the class line.                        | 1 when an exact edge fails     |
| `heuristic_report.py`   | Nothing; it is a report. Which targets collect the most heuristic call sites, and a random sample of call sites to read. `--sample N` and `--seed S` control the sample.                               | always 0                       |

What they do not prove: `check_edge_targets.py` tests necessary conditions. A call to
`run()` linked to the wrong `run` still passes. Heuristic edges are name matches and their
precision has not been measured; `heuristic_report.py` exists so a person can judge them.

Two things to expect in the output:

- A definition can end later in the graph than in `ast`, because the graph keeps comment
  lines that trail the body. `compare_with_ast.py` counts these apart and does not fail.
- A file with a syntax error is listed as one this interpreter cannot parse. The fixture
  project has one on purpose (`broken.py`). Python 3.14's `except A, B:` with no
  parentheses is handled on older interpreters by adding the parentheses in memory.

## Result on deepagents

`langchain-ai/deepagents` at commit `8b778a3`, 1,296 Python files, checked on 2026-12-08
with Python 3.13.1.

```
compare_with_ast.py
  files compared: 1296
  definitions in ast: 36517        definitions in graph: 36517
  definitions identical (kind, start line, end line): 36499
  definitions that end later only by trailing comments (expected): 18
  byte ranges checked: 36517
  call sites in ast: 199823        call sites in graph: 199823
  import statements in ast: 18651
  unexpected differences: none

check_edge_targets.py
  call sites on exact edges: 59001
    name on the line: 58913
    import alias in the same file: 87
    import alias in another file (re-export): 1
  call sites on heuristic edges: 7478, all with the name on the line
  import edges: 4643, all pointing at a module the statement names (4602 exact, 41 heuristic)
  inherits edges: 482 (478 name on the line, 4 import alias)
  edges that fail their check: none
```

The first run of `heuristic_report.py` on this repository showed one test stub class
receiving 826 `.read_text()` calls from 229 files. That led to two rules in
`src/resolve/edges.ts`: no name match on a method name that is common in the standard
library, and no match to a class defined inside another function.

## JavaScript and TypeScript

Two scripts. They use the `typescript` package that the repository already installs.

```bash
pnpm --filter @flowcode/indexer build
node packages/indexer/dist/cli.js index <project> --out graph.json

node packages/indexer/scripts/compare_with_tsc.mjs     graph.json <project>
node packages/indexer/scripts/check_edges_with_tsc.mjs graph.json <project> [--list]
```

| Script                     | What it checks                                                                                                                                                                                                                                                                                           | Exit code                                                         |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `compare_with_tsc.mjs`     | Nodes, with the TypeScript parser alone (no type checking). Every definition with its kind, qualified name and line range, every byte range, the number of call sites in each scope, that `callStats` add up, that every import, re-export, `require()` and `import()` is an edge or an external import. | 1 on any difference                                               |
| `check_edges_with_tsc.mjs` | Edges, with the type checker. It builds a program for every `tsconfig.json` and asks where each import resolves, which declaration each call reaches and which class each `extends` names, then compares with the graph.                                                                                 | 1 when an exact edge is contradicted or an import or base differs |

`lib/ts-walk.mjs` holds the rules both scripts share: what counts as a definition, what
counts as a call site and which definition a call belongs to. They are written there a
second time, against the compiler's syntax tree, so the comparison is between two
independent readings of the same files.

How `check_edges_with_tsc.mjs` judges a call edge:

- **same declaration**: the checker resolves a call site on the edge's line, by the name
  of the edge's target, to that target.
- **consistent with the types**: the call goes through an interface or a type, so the
  checker names a member of the type and no implementation. The edge's target sits in a
  class or an object literal whose type is assignable to the receiver's type.
- **contradicted** / **inconsistent with the types**: the same two questions, answered no.
  These are wrong edges.
- **unverifiable**: the checker has no declaration (the callee is typed `any`).

What it does not prove: "consistent with the types" shows that the target can be what is
called, not that it is the only thing that can. Files that belong to no `tsconfig.json`
(configuration files, these scripts) are parsed but not type-checked.

## Result on FlowCode itself

This repository at the commit that added JavaScript and TypeScript indexing, checked on
2026-12-08 with TypeScript 5.9.3. 364 JavaScript and TypeScript files.

```
compare_with_tsc.mjs
  Files compared:       364
  Definitions:          1153 in TypeScript, 1153 identical in kind, name and lines
  Byte ranges checked:  1153
  Call sites:           20568 in 1517 scopes
  Import statements:    1311 (893 to project files, 418 outside)
  Differences:          0

check_edges_with_tsc.mjs
  Programs: 9, files checked: 354 of 364 (the rest are in no tsconfig)
  Imports:   891 resolve to the same project file, 0 differ, 401 leave the project in both
  Inherits:  17 agree, 0 differ, 0 missed
  Call edges, exact: 1330
    same declaration 1274, contradicted 0, unverifiable 2, in files of no tsconfig 54
  Call edges, heuristic: 257
    same declaration 16, consistent with the types 212
    contradicted 1, inconsistent with the types 3, unverifiable 24, in files of no tsconfig 1
    precision among the judged: 98.3% (228 of 232)
  Call sites the checker resolves to a project definition: 4203
    with the same edge in the graph: 4126 (recall 98.2%), missed: 77
```

The 77 missed call sites are almost all method calls on a value whose type only the
checker knows: an object returned by a factory (`cache.get()` after
`const cache = createResponseCache()`), or an instance held in a variable
(`modules.resolve()` after `const modules = new PythonModuleIndex(paths)`), where the
method's name is too common to match by name. The 4 wrong heuristic edges are name
matches to the only project method of that name when the call was to something else
(`tree.parse()`, `root.render()`).

## Python name matches against Pyright

`check_heuristic_with_pyright.mjs` checks the heuristic `calls` edges of a Python graph.
It starts Pyright's language server, asks it at every such call site where the called name
is defined, and reports the edge as right (Pyright's definition is the edge's target),
wrong (it is somewhere else) or could not judge (Pyright has no definition either). Pyright
is not a dependency of this repository: install it anywhere and pass its
`langserver.index.js`.

```bash
npm install pyright            # in any folder outside this repository
node packages/indexer/scripts/check_heuristic_with_pyright.mjs graph.json <project> \
  --pyright <that folder>/node_modules/pyright/langserver.index.js \
  --sample 100 --seed 7 --out report.json
```

On `langchain-ai/deepagents` at `8b778a3`, 2026-12-09, Pyright 1.1.414, with the packages
under `libs/` given as import roots and none of the project's dependencies installed:

```
Heuristic call edges: 6256
  right            4853
  wrong              68   (53 defined outside the project, 15 another definition in the project)
  could not judge  1335   (Pyright has no definition: 1334; call site not found: 1)
  precision among the judged: 98.6% (4853 of 4921)
  time: 22 s
```

The 15 edges Pyright sends to another project definition are calls of a callback held in
an attribute (`self._mount_message(...)` in an adapter). Pyright points at the line that
declares the attribute; the graph points at the one method of that name, which is what the
attribute holds at run time. Of the 53 that are defined outside the project, 23 are
`contains` of the `packaging` library and `_replace` of a named tuple.

**The edges Pyright could not judge, read by hand.** A random sample of 100 of the 1,335
(`--sample 100 --seed 7`) was read in the source: 86 are right and 14 are wrong, so about
86% (between 78% and 92% at 95% confidence).

- 61 of the 86 right ones are calls from a test into a script that the test imports after
  changing `sys.path`. Pyright cannot follow that import; the indexer finds the module by
  its name.
- The 14 wrong ones have three causes:
  - a wrapper class that calls the method of the same name on the object it wraps
    (`self.checkpointer.aget_tuple()` inside `ConversationSaver.aget_tuple`): 5;
  - code outside the tests matched to a fake that only a test file defines
    (`self._sandbox.read_file()` matched to `_Sandbox.read_file` in `test_sandbox.py`): 4;
  - a method of an outside library whose name one project method shares
    (`monkeypatch.context()`, `graph.update_state()`): 5.

Taking the two piles together, about 96% of the heuristic call edges are right
((4853 + 0.86 x 1335) / 6256). The name-match rule was left as it is. Two changes would
remove 9 of the 14 errors seen in the sample and are the first thing to do if this number
has to rise: do not match `self.<attribute>.<name>()` to a method of the class the call is
in, and do not match code outside test files to a definition inside one.
