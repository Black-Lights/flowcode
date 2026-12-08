# Checking the indexer against a real repository

The unit tests cover the rules on small inputs. These three scripts check a whole real
project, using Python's own `ast` module as the reference. They need Python 3.10 or newer
and no packages.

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
