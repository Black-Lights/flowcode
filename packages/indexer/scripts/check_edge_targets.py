"""Check where the edges of a FlowCode code graph point, against the source text.

Usage:
    python -I check_edge_targets.py <graph.json> <project-root>

<graph.json> is the output of `flowcode index <project-root> --out graph.json`.

compare_with_ast.py checks that nodes and call counts are right. This checks targets:
  - calls:    the target's name is written on the call line. When it is not, the name on
              the line must be an import alias of the target (`import x as y`), in the
              same file or, for a re-export, in another file.
  - imports:  the target file is a module the import statement names.
  - inherits: the base class's name is written on the class line, or is an alias of it.

These are necessary conditions, not proof: a call to `run()` that is linked to the wrong
`run` still passes. They catch an edge that points at something the line never mentions.

The script only parses the project. It imports and runs none of it. Exit code 1 when an
exact edge fails its check.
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

SHOWN_PER_PROBLEM = 8


def has_name(name, text):
    """True when `name` appears in `text` as a whole identifier."""
    return re.search(r"(?<!\w)" + re.escape(name) + r"(?!\w)", text) is not None


class Project:
    def __init__(self, root):
        self.root = root
        self._lines = {}
        self._trees = {}

    def lines(self, path):
        if path not in self._lines:
            with open(os.path.join(self.root, path), encoding="utf-8-sig") as handle:
                self._lines[path] = handle.read().split("\n")
        return self._lines[path]

    def tree(self, path):
        if path not in self._trees:
            source = "\n".join(self.lines(path))
            fixed = BARE_EXCEPT.sub(lambda m: f"{m.group(1)}({m.group(2)}):", source)
            self._trees[path] = ast.parse(fixed)
        return self._trees[path]

    def aliases(self, path):
        """Maps each alias bound by an import in the file to the name it stands for."""
        found = {}
        for node in ast.walk(self.tree(path)):
            if isinstance(node, (ast.Import, ast.ImportFrom)):
                for imported in node.names:
                    if imported.asname:
                        found[imported.asname] = imported.name.split(".")[-1]
        return found


def explain(project, files, label, text, path):
    """Says how a line that does not write `label` can still refer to it."""
    if has_name(label, text):
        return "name on the line"
    if any(real == label and has_name(alias, text) for alias, real in project.aliases(path).items()):
        return "import alias in the same file"
    for other in files:
        if other == path:
            continue
        for alias, real in project.aliases(other).items():
            if real == label and has_name(alias, text):
                return "import alias in another file (re-export)"
    return None


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    graph_path, root = sys.argv[1], sys.argv[2]
    with open(graph_path, encoding="utf-8") as handle:
        graph = json.load(handle)
    sys.setrecursionlimit(20000)
    nodes = {node["id"]: node for node in graph["nodes"]}
    files = sorted(
        node["path"] for node in graph["nodes"] if node["kind"] == "file" and node["language"] == "python"
    )
    project = Project(root)

    stats = collections.Counter()
    problems = collections.defaultdict(list)

    for edge in graph["edges"]:
        source, target = nodes[edge["source"]], nodes[edge["target"]]
        confidence = edge["confidence"]
        # The graph can hold other languages; this script reads Python only.
        if source["language"] != "python":
            continue

        if edge["kind"] == "calls":
            text = project.lines(source["path"])
            for line in edge["lines"]:
                reason = explain(project, files, target["label"], text[line - 1], source["path"])
                stats[f"call sites on {confidence} edges"] += 1
                if reason:
                    stats[f"calls, {confidence}: {reason}"] += 1
                else:
                    problems[f"call site, {confidence}: line does not mention the target"].append(
                        f"{source['path']}:{line} {text[line - 1].strip()[:70]!r} -> {edge['target']}"
                    )

        elif edge["kind"] == "references":
            # A name used as a value: the target's name, or an alias of it, is on the line.
            text = project.lines(source["path"])
            for line in edge["lines"]:
                reason = explain(project, files, target["label"], text[line - 1], source["path"])
                stats[f"uses on {confidence} references edges"] += 1
                if reason:
                    stats[f"references, {confidence}: {reason}"] += 1
                else:
                    problems[f"references edge, {confidence}: line does not mention the target"].append(
                        f"{source['path']}:{line} {text[line - 1].strip()[:70]!r} -> {edge['target']}"
                    )

        elif edge["kind"] == "imports":
            module = re.sub(r"(/__init__)?\.py$", "", target["path"]).replace("/", ".")
            named = set()
            for node in ast.walk(project.tree(source["path"])):
                if not isinstance(node, (ast.Import, ast.ImportFrom)) or node.lineno not in edge["lines"]:
                    continue
                if isinstance(node, ast.Import):
                    named.update(imported.name for imported in node.names)
                    continue
                base = node.module or ""
                if node.level:
                    package = source["path"].split("/")[:-1]
                    package = package[: len(package) - (node.level - 1)]
                    base = ".".join(package + ([node.module] if node.module else []))
                named.add(base)
                named.update(f"{base}.{imported.name}" if base else imported.name for imported in node.names)
            stats["import edges"] += 1
            if any(name and (module == name or module.endswith("." + name)) for name in named):
                stats[f"imports, {confidence}: target is a module the statement names"] += 1
            else:
                problems[f"import edge, {confidence}: target is not a module the statement names"].append(
                    f"{edge['source']} {edge['lines']} names {sorted(named)[:3]} -> {module}"
                )

        elif edge["kind"] == "inherits":
            text = " ".join(project.lines(source["path"])[line - 1] for line in edge["lines"])
            reason = explain(project, files, target["label"], text, source["path"])
            stats["inherits edges"] += 1
            if reason:
                stats[f"inherits, {confidence}: {reason}"] += 1
            else:
                problems[f"inherits edge, {confidence}: class line does not mention the base"].append(
                    f"{edge['id']} {text.strip()[:70]!r}"
                )

    for name in sorted(stats):
        print(f"{name}: {stats[name]}")
    print("--- edges that fail their check")
    if not problems:
        print("none")
    for name, items in problems.items():
        print(f"{name}: {len(items)}")
        for item in items[:SHOWN_PER_PROBLEM]:
            print(f"    {item}")
    sys.exit(1 if any(", exact:" in name for name in problems) else 0)


if __name__ == "__main__":
    main()
