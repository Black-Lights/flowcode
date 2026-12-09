#!/usr/bin/env node
/**
 * Compare the HTML edges of a FlowCode code graph with parse5, a parser that follows the
 * HTML standard's own parsing algorithm.
 *
 * Usage:
 *   node compare_html_with_parse5.mjs <graph.json> <project-root> [--list]
 *
 * <graph.json> is the output of `flowcode index <project-root> --out graph.json`.
 *
 * For every HTML file in the graph this reads the file with parse5 and lists what the
 * page loads and links to: `<script src>`, `<link rel="stylesheet" href>`, `<a href>`,
 * `<area href>`, `<iframe src>` and `<frame src>`. Each address is then followed on disk,
 * by rules written here a second time, and sorted into:
 *
 *   - inside the page (`#part`) or empty: nothing is expected in the graph;
 *   - another site (`https:`, `//host`, `mailto:`): for a script or a stylesheet, an
 *     entry in the graph's `externalImports` on that line;
 *   - a file of the project of the kind the tag asks for: an edge of the right kind to
 *     that file, with that line;
 *   - anything else (a file that does not exist, a PDF, an image): no edge.
 *
 * It reports what agrees and every difference, in both directions: an address the graph
 * has no edge for, and an edge or a line of an edge that no element accounts for.
 *
 * The script only reads files. Exit code 1 when anything differs.
 */

import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, posix } from 'node:path';

const require = createRequire(import.meta.url);
/** @type {import('parse5')} */
const parse5 = require('parse5');

const args = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const list = process.argv.includes('--list');
if (args.length !== 2) {
  console.error('Usage: node compare_html_with_parse5.mjs <graph.json> <project-root> [--list]');
  process.exit(2);
}
const [graphPath, root] = args;
const graph = JSON.parse(readFileSync(graphPath, 'utf8'));

const KIND = { script: 'loads-script', style: 'loads-style', page: 'links-to' };
const WANTED = {
  'loads-script': ['javascript', 'typescript'],
  'loads-style': ['css'],
  'links-to': ['html'],
};
const SOURCE_OF_OUTPUT = { '.js': ['.ts', '.tsx', '.jsx'], '.mjs': ['.mts'], '.cjs': ['.cts'] };

const fileByPath = new Map(
  graph.nodes.filter((node) => node.kind === 'file').map((node) => [node.path, node]),
);
const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));

/** What parse5 finds in one page: `{ kind, target, line }` for every element that links. */
function elementsOf(text) {
  const document = parse5.parse(text, { sourceCodeLocationInfo: true });
  const found = [];
  const visit = (node) => {
    if (node.tagName) {
      const attrs = new Map();
      // The first of a repeated attribute wins; parse5 already drops the others.
      for (const attr of node.attrs ?? [])
        if (!attrs.has(attr.name)) attrs.set(attr.name, attr.value);
      const line = node.sourceCodeLocation?.startLine;
      let kind = null;
      let target;
      if (node.tagName === 'script') [kind, target] = [KIND.script, attrs.get('src')];
      else if (node.tagName === 'link') {
        const rel = (attrs.get('rel') ?? '').toLowerCase().split(/\s+/);
        if (rel.includes('stylesheet')) [kind, target] = [KIND.style, attrs.get('href')];
      } else if (node.tagName === 'a' || node.tagName === 'area') {
        [kind, target] = [KIND.page, attrs.get('href')];
      } else if (node.tagName === 'iframe' || node.tagName === 'frame') {
        [kind, target] = [KIND.page, attrs.get('src')];
      }
      if (kind && target !== undefined && target.trim() !== '' && line !== undefined) {
        found.push({ kind, target: target.trim(), line });
      }
    }
    for (const child of node.childNodes ?? []) visit(child);
    // The content of a <template> is a separate fragment.
    if (node.content) visit(node.content);
  };
  visit(document);
  return found;
}

/** Follows an address from a page to a file on disk, or says why there is none. */
function follow(fromPath, kind, written) {
  if (written.startsWith('#') || written.startsWith('?')) return { type: 'inside' };
  if (/^[a-z][a-z0-9+.-]*:/i.test(written) || written.startsWith('//')) return { type: 'outside' };
  let path = written.replace(/[?#].*$/s, '');
  try {
    path = decodeURI(path);
  } catch {
    // Taken as written.
  }
  path = path.replace(/\\/g, '/');
  const fromRoot = path.startsWith('/');
  if (fromRoot) path = path.replace(/^\/+/, '');
  const isFolder = path.endsWith('/');

  const tryBase = (base) => {
    const joined = posix.normalize(posix.join(base, path)).replace(/\/$/, '');
    if (joined === '..' || joined.startsWith('../')) return null;
    const clean = joined === '.' ? '' : joined;
    const candidates = [];
    if (!isFolder && clean !== '') candidates.push(clean);
    if (kind === KIND.page) {
      candidates.push(posix.join(clean, 'index.html'), posix.join(clean, 'index.htm'));
      if (!isFolder && clean !== '') candidates.push(`${clean}.html`, `${clean}.htm`);
    }
    if (kind === KIND.script) {
      const ext = posix.extname(clean);
      for (const source of SOURCE_OF_OUTPUT[ext] ?? []) {
        candidates.push(clean.slice(0, -ext.length) + source);
      }
    }
    for (const candidate of candidates) {
      // The file must be on disk, be a file, and be one the graph holds as that kind.
      const onDisk = join(root, candidate);
      if (!existsSync(onDisk) || !statSync(onDisk).isFile()) continue;
      const node = fileByPath.get(candidate);
      if (node && WANTED[kind].includes(node.language)) return candidate;
    }
    return null;
  };

  const own = posix.dirname(fromPath) === '.' ? '' : posix.dirname(fromPath);
  if (!fromRoot) {
    const found = tryBase(own);
    return found === null ? { type: 'none' } : { type: 'file', path: found };
  }
  for (let base = own; ; base = posix.dirname(base) === '.' ? '' : posix.dirname(base)) {
    const found = tryBase(base);
    if (found !== null) return { type: 'file', path: found };
    if (base === '') return { type: 'none' };
  }
}

const totals = {
  pages: 0,
  elements: 0,
  inside: 0,
  outsidePages: 0,
  outsideLoads: 0,
  toProject: 0,
  toNothing: 0,
  toItself: 0,
};
const byKind = { 'loads-script': 0, 'loads-style': 0, 'links-to': 0 };
const problems = [];

// What the graph says, by page: `kind target line` for edges, `module line` for imports.
const edgeLines = new Map();
for (const edge of graph.edges) {
  if (!(edge.kind in WANTED)) continue;
  const source = nodeById.get(edge.source);
  const target = nodeById.get(edge.target);
  if (!source || !target) continue;
  let set = edgeLines.get(source.path);
  if (!set) edgeLines.set(source.path, (set = new Set()));
  for (const line of edge.lines) set.add(`${edge.kind} ${target.path} ${line}`);
}
const externalLines = new Map();
for (const entry of graph.externalImports) {
  const source = nodeById.get(entry.source);
  if (source?.language !== 'html') continue;
  let set = externalLines.get(source.path);
  if (!set) externalLines.set(source.path, (set = new Set()));
  set.add(`${entry.module} ${entry.line}`);
}

for (const file of [...fileByPath.values()].filter((node) => node.language === 'html')) {
  totals.pages += 1;
  const text = readFileSync(join(root, file.path), 'utf8').replace(/^﻿/, '');
  const expectedEdges = new Set();
  const expectedExternal = new Set();
  for (const element of elementsOf(text)) {
    totals.elements += 1;
    const where = follow(file.path, element.kind, element.target);
    if (where.type === 'inside') totals.inside += 1;
    else if (where.type === 'outside') {
      if (element.kind === KIND.page) totals.outsidePages += 1;
      else {
        totals.outsideLoads += 1;
        expectedExternal.add(`${element.target} ${element.line}`);
      }
    } else if (where.type === 'none') totals.toNothing += 1;
    else if (where.path === file.path) totals.toItself += 1;
    else {
      totals.toProject += 1;
      byKind[element.kind] += 1;
      expectedEdges.add(`${element.kind} ${where.path} ${element.line}`);
    }
  }
  const actualEdges = edgeLines.get(file.path) ?? new Set();
  const actualExternal = externalLines.get(file.path) ?? new Set();
  for (const edge of expectedEdges) {
    if (!actualEdges.has(edge))
      problems.push(`${file.path}: parse5 finds "${edge}", the graph has no such edge`);
  }
  for (const edge of actualEdges) {
    if (!expectedEdges.has(edge))
      problems.push(`${file.path}: the graph has "${edge}", parse5 finds no such element`);
  }
  for (const entry of expectedExternal) {
    if (!actualExternal.has(entry))
      problems.push(`${file.path}: "${entry}" leaves the project and is not in externalImports`);
  }
  for (const entry of actualExternal) {
    if (!expectedExternal.has(entry))
      problems.push(`${file.path}: externalImports has "${entry}", parse5 finds no such element`);
  }
  if (list) {
    for (const edge of [...expectedEdges].sort()) console.log(`  ${file.path}: ${edge}`);
  }
}

console.log(`Pages compared:                 ${totals.pages}`);
console.log(`Elements that load or link:     ${totals.elements}`);
console.log(
  `  to a file of the project:     ${totals.toProject} (${byKind['loads-script']} loads-script, ${byKind['loads-style']} loads-style, ${byKind['links-to']} links-to), each an edge on that line`,
);
console.log(
  `  script or stylesheet from another host: ${totals.outsideLoads}, each in externalImports`,
);
console.log(`  link to another site:         ${totals.outsidePages}`);
console.log(`  inside the page (#part):      ${totals.inside}`);
console.log(`  to the page itself:           ${totals.toItself}`);
console.log(`  to no indexed file:           ${totals.toNothing}`);
console.log(`Differences:                    ${problems.length}`);
for (const problem of problems.slice(0, 40)) console.log(`  ${problem}`);
if (problems.length > 40) console.log(`  ... ${problems.length - 40} more`);
process.exit(problems.length === 0 ? 0 : 1);
