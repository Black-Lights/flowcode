"""Report where the heuristic call edges of a FlowCode code graph go.

Usage:
    python -I heuristic_report.py <graph.json> <project-root> [--sample N] [--seed S]

<graph.json> is the output of `flowcode index <project-root> --out graph.json`.

A heuristic call edge is a name match: a method call on a receiver of unknown type,
linked because one project method has that name. It can be wrong, and nothing here can
prove an edge right. The report shows the shape of the guesses so a person can judge them:

  - the targets that collect the most heuristic call sites. One target called from many
    unrelated files under a generic name is the signature of a false match. This is how
    826 pathlib `.read_text()` calls linked to a single test stub were found.
  - heuristic targets that are methods of a class defined inside a function, which the
    indexer should link only from inside that function.
  - a random sample of heuristic and exact call sites with their source line, to read.

The script only reads the project's files. It imports and runs none of it. It always
exits with 0: it is a report, not a check.
"""

import argparse
import collections
import json
import os
import random
import sys

TOP_TARGETS = 20
DEFAULT_SAMPLE = 12


def is_local(nodes, target_id):
    """True when the target is a method of a class defined inside a function."""
    node = nodes[target_id]
    if node["kind"] != "method":
        return False
    parent = nodes[node["parentId"]]
    while parent["kind"] in ("class", "function", "method"):
        if parent["kind"] != "class":
            return True
        parent = nodes[parent["parentId"]]
    return False


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("graph")
    parser.add_argument("root")
    parser.add_argument("--sample", type=int, default=DEFAULT_SAMPLE)
    parser.add_argument("--seed", type=int, default=7)
    args = parser.parse_args()

    with open(args.graph, encoding="utf-8") as handle:
        graph = json.load(handle)
    nodes = {node["id"]: node for node in graph["nodes"]}
    calls = [edge for edge in graph["edges"] if edge["kind"] == "calls"]
    heuristic = [edge for edge in calls if edge["confidence"] == "heuristic"]
    exact = [edge for edge in calls if edge["confidence"] == "exact"]

    sites = collections.Counter()
    callers = collections.defaultdict(set)
    for edge in heuristic:
        sites[edge["target"]] += len(edge["lines"])
        callers[edge["target"]].add(nodes[edge["source"]]["path"])

    print(f"call edges: {len(calls)} ({len(exact)} exact, {len(heuristic)} heuristic)")
    print(f"heuristic call sites: {sum(sites.values())}, distinct targets: {len(sites)}")
    by_kind = collections.Counter(nodes[edge["target"]]["kind"] for edge in heuristic)
    print(f"heuristic edges by target kind: {dict(by_kind)}")
    print("  (a function or class target is reached through an import that was itself a guess)")

    local = [target for target in sites if is_local(nodes, target)]
    print(
        f"heuristic targets inside a function-local class: {len(local)} "
        f"({sum(sites[target] for target in local)} call sites)"
    )

    print(f"--- top {TOP_TARGETS} heuristic targets: call sites, calling files, target")
    for target, count in sites.most_common(TOP_TARGETS):
        flag = " (function-local class)" if target in local else ""
        print(f"{count:6d} {len(callers[target]):5d}  {target}{flag}")

    lines = {}

    def line_of(path, number):
        if path not in lines:
            with open(os.path.join(args.root, path), encoding="utf-8-sig") as handle:
                lines[path] = handle.read().split("\n")
        return lines[path][number - 1].strip()

    random.seed(args.seed)
    for label, edges in (("heuristic", heuristic), ("exact", exact)):
        print(f"--- {min(args.sample, len(edges))} random {label} call sites")
        for edge in random.sample(edges, min(args.sample, len(edges))):
            source = nodes[edge["source"]]
            number = edge["lines"][0]
            print(f"{source['path']}:{number}  {line_of(source['path'], number)[:90]}")
            print(f"    {edge['source']}")
            print(f"    -> {edge['target']}")
    sys.exit(0)


if __name__ == "__main__":
    main()
