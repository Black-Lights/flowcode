"""Compare a FlowCode code graph of a Python project with Python's own ast module.

Usage:
    python -I compare_with_ast.py <graph.json> <project-root>

<graph.json> is the output of `flowcode index <project-root> --out graph.json`.

For every indexed file this checks, against ast as the reference:
  - the set of definitions, each with its kind, start line and end line; a name assigned
    at module level is a definition of kind "variable"
  - that each definition's byte range slices to exactly its lines
  - the number of call sites in every scope (the graph's callStats.total); a call in the
    value of a module-level variable belongs to that variable
  - that callStats add up: resolved + ambiguous + unmatched == total
  - that every import statement became an import edge or an external import

One difference is expected and reported apart: the graph keeps comment lines that trail
a definition's body, so its end line can be later than ast's.

The script only parses the project. It imports and runs none of it. Exit code 1 when
anything unexpected differs.
"""

import ast
import collections
import json
import os
import re
import sys

# Python 3.14 allows `except A, B:` with no parentheses (PEP 758). Older interpreters
# reject it, so the parentheses are added in memory. Line numbers do not change.
BARE_EXCEPT = re.compile(r"^([ \t]*except\*?[ \t]+)([^():\n]+,[^():\n]+):", re.M)

DEF_KINDS = ("class", "function", "method", "variable")
DUNDER = re.compile(r"^__\w+__$")
SHOWN_PER_PROBLEM = 8


class Scope:
    def __init__(self, qualified_name, kind, variable=False):
        self.qualified_name = qualified_name
        self.kind = kind
        self.counters = collections.Counter()
        # True in the value of a module-level variable: calls there belong to the variable.
        self.variable = variable


def target_names(target):
    """The names a plain assignment target binds; none for `obj.x = 1` and `d[k] = 1`."""
    if isinstance(target, ast.Name):
        return [target.id]
    if isinstance(target, ast.Tuple) and all(isinstance(item, ast.Name) for item in target.elts):
        return [item.id for item in target.elts]
    return []


def analyse(tree):
    """Returns definitions, call sites per scope and import lines, as ast sees them."""
    defs = {}  # qualified name -> (kind, start line, end line)
    calls = collections.Counter()  # scope qualified name, or None for the module
    imports = set()
    variables = {}  # name -> Scope of its value, for names assigned at module level

    def visit_assignment(node, scope):
        targets = node.targets if isinstance(node, ast.Assign) else [node.target]
        names = [name for name in target_names(targets[0]) if name != "_" and not DUNDER.match(name)]
        for name in names:
            if name not in variables:
                variables[name] = Scope(name, "module", variable=True)
                defs[name] = ("variable", node.lineno, node.end_lineno)
        value_scope = variables[names[0]] if names else scope
        for target in targets:
            visit(target, scope)
        if isinstance(node, ast.AnnAssign):
            visit(node.annotation, scope)
        if node.value is not None:
            visit(node.value, value_scope)

    def visit(node, scope):
        if isinstance(node, (ast.Assign, ast.AnnAssign)) and scope.kind == "module" and not scope.variable:
            visit_assignment(node, scope)
            return
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            is_class = isinstance(node, ast.ClassDef)
            # A repeated name in one scope is numbered from the second: f, f~2, f~3.
            scope.counters[node.name] += 1
            seen = scope.counters[node.name]
            segment = node.name if seen == 1 else f"{node.name}~{seen}"
            qualified = segment if scope.qualified_name is None else f"{scope.qualified_name}.{segment}"
            kind = "class" if is_class else ("method" if scope.kind == "class" else "function")
            start = min([node.lineno] + [d.lineno for d in node.decorator_list])
            defs[qualified] = (kind, start, node.end_lineno)

            # Decorators, base classes, default values and annotations are evaluated in
            # the enclosing scope. A decorator with no parentheses is still a call.
            for decorator in node.decorator_list:
                if not isinstance(decorator, ast.Call):
                    calls[scope.qualified_name] += 1
                visit(decorator, scope)
            outer = (node.bases + node.keywords) if is_class else [node.args, node.returns]
            for part in outer:
                if part is not None:
                    visit(part, scope)
            for type_param in getattr(node, "type_params", None) or []:
                visit(type_param, scope)

            inner = Scope(qualified, "class" if is_class else "function")
            for statement in node.body:
                visit(statement, inner)
            return
        if isinstance(node, ast.Import):
            imports.add(node.lineno)
            return
        if isinstance(node, ast.ImportFrom):
            if node.module != "__future__":
                imports.add(node.lineno)
            return
        if isinstance(node, ast.Call):
            calls[scope.qualified_name] += 1
        for child in ast.iter_child_nodes(node):
            visit(child, scope)

    module = Scope(None, "module")
    visit(tree, module)
    # A name that is also a function or a class of the module is that definition: the
    # assignment makes no second block, and the calls in its value stay with the module.
    for name in [name for name in variables if name in module.counters]:
        del defs[name]
        calls[None] += calls.pop(name, 0)
    return defs, calls, imports


def only_comments(lines):
    return all(line.strip() == "" or line.strip().startswith("#") for line in lines)


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    graph_path, root = sys.argv[1], sys.argv[2]
    with open(graph_path, encoding="utf-8") as handle:
        graph = json.load(handle)
    sys.setrecursionlimit(20000)

    defs_by_path = collections.defaultdict(list)
    for node in graph["nodes"]:
        if node["kind"] in DEF_KINDS:
            defs_by_path[node["path"]].append(node)
    edge_lines = collections.defaultdict(set)
    for edge in graph["edges"]:
        if edge["kind"] == "imports":
            edge_lines[edge["source"]].update(edge["lines"])
    external_lines = collections.defaultdict(set)
    for external in graph["externalImports"]:
        external_lines[external["source"]].add(external["line"])

    stats = collections.Counter()
    problems = collections.defaultdict(list)
    for file in (node for node in graph["nodes"] if node["kind"] == "file" and node["language"] == "python"):
        path = os.path.join(root, file["path"])
        with open(path, encoding="utf-8-sig") as handle:
            source = handle.read()
        fixed, rewritten = BARE_EXCEPT.subn(lambda m: f"{m.group(1)}({m.group(2)}):", source)
        stats["except clauses rewritten for this interpreter"] += rewritten
        try:
            tree = ast.parse(fixed)
        except SyntaxError as error:
            problems["file this interpreter cannot parse"].append(f"{file['path']}: {error.msg}")
            continue
        stats["files compared"] += 1
        defs, calls, imports = analyse(tree)
        lines = source.split("\n")

        # Definitions: same names, kinds and lines.
        ours = {
            node["id"].split("::", 1)[1]: (node["kind"], node["range"]["startLine"], node["range"]["endLine"])
            for node in defs_by_path[file["path"]]
        }
        stats["definitions in ast"] += len(defs)
        stats["definitions in graph"] += len(ours)
        for name in defs.keys() - ours.keys():
            problems["definition missing from the graph"].append(f"{file['path']}::{name}")
        for name in ours.keys() - defs.keys():
            problems["definition only in the graph"].append(f"{file['path']}::{name}")
        for name in defs.keys() & ours.keys():
            (kind, start, end), (our_kind, our_start, our_end) = defs[name], ours[name]
            if (kind, start, end) == (our_kind, our_start, our_end):
                stats["definitions identical (kind, start line, end line)"] += 1
            elif (kind, start) == (our_kind, our_start) and our_end > end and only_comments(lines[end:our_end]):
                stats["definitions that end later only by trailing comments (expected)"] += 1
            else:
                problems["definition kind or range differs"].append(
                    f"{file['path']}::{name} ast={defs[name]} graph={ours[name]}"
                )

        # Byte ranges: the slice must be the text of exactly those lines.
        with open(path, "rb") as handle:
            raw = handle.read()
        for node in defs_by_path[file["path"]]:
            span = node["range"]
            text = raw[span["startByte"] : span["endByte"]].decode("utf-8")
            first = text.lstrip().split("\n", 1)[0]
            starts_right = node["kind"] == "variable" or first.startswith(("def ", "async def ", "class ", "@"))
            stats["byte ranges checked"] += 1
            if not starts_right or text.count("\n") != span["endLine"] - span["startLine"]:
                problems["byte range does not match its lines"].append(f"{node['id']} {first[:40]!r}")

        # Call sites: same count in every scope, and the statistics add up.
        ours_calls = {None: file["callStats"]["total"]}
        for node in defs_by_path[file["path"]]:
            ours_calls[node["id"].split("::", 1)[1]] = node["callStats"]["total"]
        for scope in set(calls) | set(ours_calls):
            in_ast, in_graph = calls.get(scope, 0), ours_calls.get(scope, 0)
            stats["call sites in ast"] += in_ast
            stats["call sites in graph"] += in_graph
            if in_ast != in_graph:
                problems["call site count differs"].append(
                    f"{file['path']}::{scope} ast={in_ast} graph={in_graph}"
                )
        for node in [file] + defs_by_path[file["path"]]:
            counted = node["callStats"]
            if counted["resolved"] + counted["ambiguous"] + counted["unmatched"] != counted["total"]:
                problems["callStats do not add up"].append(node["id"])

        # Imports: every statement is an edge or an external import, and nothing extra.
        accounted = edge_lines[file["id"]] | external_lines[file["id"]]
        stats["import statements in ast"] += len(imports)
        for line in sorted(imports - accounted):
            problems["import statement not accounted for"].append(f"{file['path']}:{line}")
        for line in sorted(accounted - imports):
            problems["import line with no import statement"].append(f"{file['path']}:{line}")

    for name, value in stats.items():
        print(f"{name}: {value}")
    print("--- unexpected differences")
    if not problems:
        print("none")
    for name, items in problems.items():
        print(f"{name}: {len(items)}")
        for item in items[:SHOWN_PER_PROBLEM]:
            print(f"    {item}")
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
