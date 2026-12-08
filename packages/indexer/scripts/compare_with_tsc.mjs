// Compares a FlowCode graph of a JavaScript/TypeScript project with what the TypeScript
// compiler's own parser sees in the same files.
//
//   node compare_with_tsc.mjs <graph.json> <project folder>
//
// It parses every indexed .js/.jsx/.ts/.tsx file with `ts.createSourceFile` (syntax only,
// no type checking) and checks, file by file:
//
//   1. definitions: the same set of (kind, qualified name, first line, last line)
//   2. byte ranges: every node's byte range starts and ends on the lines it claims
//   3. call sites: the same number per enclosing definition, and callStats that add up
//   4. imports: every import, re-export, require() and import() is either an edge from
//      the file or listed in externalImports
//
// The rules for what counts as a definition and where a call belongs are written out a
// second time, against a different parser, in lib/ts-walk.mjs: this is the independent check.
// Exit code 1 when anything differs.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { parse, walk } from './lib/ts-walk.mjs';

const [graphPath, projectRoot] = process.argv.slice(2);
if (!graphPath || !projectRoot) {
  console.error('usage: node compare_with_tsc.mjs <graph.json> <project folder>');
  process.exit(2);
}

const graph = JSON.parse(readFileSync(graphPath, 'utf8'));

// ── The graph, by file ──────────────────────────────────────────────────────────────
const nodesByFile = new Map();
const fileNodes = [];
for (const node of graph.nodes) {
  if (node.language !== 'javascript' && node.language !== 'typescript') continue;
  if (node.kind === 'file') fileNodes.push(node);
  else {
    if (!nodesByFile.has(node.path)) nodesByFile.set(node.path, []);
    nodesByFile.get(node.path).push(node);
  }
}
const importEdgesByFile = new Map();
for (const edge of graph.edges) {
  if (edge.kind !== 'imports') continue;
  if (!importEdgesByFile.has(edge.source)) importEdgesByFile.set(edge.source, new Set());
  for (const line of edge.lines) importEdgesByFile.get(edge.source).add(line);
}
const externalByFile = new Map();
for (const external of graph.externalImports) {
  if (!externalByFile.has(external.source)) externalByFile.set(external.source, new Set());
  externalByFile.get(external.source).add(`${external.line}\u0000${external.module}`);
}

// ── Compare ─────────────────────────────────────────────────────────────────────────
const problems = [];
const totals = {
  files: 0,
  defs: 0,
  defsSame: 0,
  calls: 0,
  callScopes: 0,
  imports: 0,
  importsToProject: 0,
  importsOutside: 0,
  ranges: 0,
};
const report = (path, message) => problems.push(`${path}: ${message}`);

for (const file of fileNodes.sort((a, b) => (a.path < b.path ? -1 : 1))) {
  totals.files += 1;
  const raw = readFileSync(join(projectRoot, file.path));
  const text = raw.toString('utf8').replace(/^﻿/, '');
  const seen = walk(parse(file.path, text));
  const ours = nodesByFile.get(file.path) ?? [];
  const prefix = `${file.id}::`;

  // 1. Definitions.
  const expected = new Map(seen.defs.map((def) => [def.qualifiedName, def]));
  const actual = new Map(ours.map((node) => [node.id.slice(prefix.length), node]));
  totals.defs += expected.size;
  for (const [name, def] of expected) {
    const node = actual.get(name);
    if (!node) {
      report(file.path, `missing ${def.kind} ${name} (L${def.startLine})`);
    } else if (
      node.kind !== def.kind ||
      node.range.startLine !== def.startLine ||
      node.range.endLine !== def.endLine
    ) {
      report(
        file.path,
        `${name}: graph has ${node.kind} L${node.range.startLine}-${node.range.endLine}, ` +
          `TypeScript has ${def.kind} L${def.startLine}-${def.endLine}`,
      );
    } else totals.defsSame += 1;
  }
  for (const name of actual.keys()) {
    if (!expected.has(name)) report(file.path, `extra ${actual.get(name).kind} ${name}`);
  }

  // 2. Byte ranges land on the lines they claim.
  const starts = [0];
  for (let i = 0; i < raw.length; i++) if (raw[i] === 10) starts.push(i + 1);
  const lineAt = (byte) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (starts[mid] <= byte) low = mid;
      else high = mid - 1;
    }
    return low + 1;
  };
  for (const node of ours) {
    totals.ranges += 1;
    const { startByte, endByte, startLine, endLine } = node.range;
    if (lineAt(startByte) !== startLine || lineAt(Math.max(startByte, endByte - 1)) !== endLine) {
      report(
        file.path,
        `${node.id}: bytes ${startByte}-${endByte} are not lines ${startLine}-${endLine}`,
      );
    }
  }

  // 3. Call sites per enclosing definition.
  const scopes = new Set([null, ...seen.callsByScope.keys(), ...actual.keys()]);
  for (const scope of scopes) {
    const want = seen.callsByScope.get(scope) ?? 0;
    const node = scope === null ? file : actual.get(scope);
    const stats = node?.callStats;
    totals.calls += want;
    totals.callScopes += 1;
    if (!stats) {
      if (want > 0) report(file.path, `${scope ?? '<module>'}: ${want} calls but no node`);
      continue;
    }
    if (stats.total !== want) {
      report(
        file.path,
        `${scope ?? '<module>'}: graph counts ${stats.total} calls, TypeScript ${want}`,
      );
    }
    if (stats.total !== stats.resolved + stats.ambiguous + stats.unmatched) {
      report(file.path, `${scope ?? '<module>'}: callStats do not add up`);
    }
  }

  // 4. Imports.
  const edgeLines = importEdgesByFile.get(file.id) ?? new Set();
  const external = externalByFile.get(file.id) ?? new Set();
  for (const statement of seen.imports) {
    totals.imports += 1;
    if (external.has(`${statement.line}\u0000${statement.module}`)) totals.importsOutside += 1;
    else if (edgeLines.has(statement.line)) totals.importsToProject += 1;
    else
      report(
        file.path,
        `import of "${statement.module}" on L${statement.line} is neither an edge nor external`,
      );
  }
}

console.log(`Files compared:       ${totals.files}`);
console.log(
  `Definitions:          ${totals.defs} in TypeScript, ${totals.defsSame} identical in kind, name and lines`,
);
console.log(`Byte ranges checked:  ${totals.ranges}`);
console.log(`Call sites:           ${totals.calls} in ${totals.callScopes} scopes`);
console.log(
  `Import statements:    ${totals.imports} (${totals.importsToProject} to project files, ${totals.importsOutside} outside)`,
);
console.log(`Differences:          ${problems.length}`);
for (const problem of problems.slice(0, 60)) console.log(`  ${problem}`);
if (problems.length > 60) console.log(`  ... ${problems.length - 60} more`);
process.exit(problems.length === 0 ? 0 : 1);
