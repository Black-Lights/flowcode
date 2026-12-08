#!/usr/bin/env node
/**
 * Checks the heuristic `calls` edges of a Python graph against Pyright.
 *
 * A heuristic edge is a name match: `receiver.method()` where the indexer does not know
 * the type of the receiver and exactly one method in the project has that name. This
 * script asks Pyright's language server, at every such call site, where the called name
 * is defined (`textDocument/definition`), and sorts the edges into three piles:
 *
 *   right            Pyright's definition is the edge's target.
 *   wrong            Pyright's definition is somewhere else: another definition in the
 *                    project, or code outside it.
 *   could not judge  Pyright has no definition (it does not know the receiver's type
 *                    either), or the call site could not be found on its line.
 *
 * Precision is right / (right + wrong). With --sample N it also writes N randomly chosen
 * could-not-judge edges with their source lines, to be read by a person.
 *
 * Usage:
 *   node check_heuristic_with_pyright.mjs <graph.json> <project> --pyright <langserver.index.js>
 *        [--extra-path libs/code ...] [--sample 100] [--seed 1] [--out report.json] [--limit N]
 *
 * Pyright is not a dependency of this repository. Install it anywhere
 * (`npm install pyright`) and pass the path of its `langserver.index.js`.
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

// ── Arguments ──

const args = process.argv.slice(2);
const positional = [];
const flags = { extraPath: [] };
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--pyright') flags.pyright = args[++i];
  else if (arg === '--extra-path') flags.extraPath.push(args[++i]);
  else if (arg === '--sample') flags.sample = Number(args[++i]);
  else if (arg === '--seed') flags.seed = Number(args[++i]);
  else if (arg === '--out') flags.out = args[++i];
  else if (arg === '--limit') flags.limit = Number(args[++i]);
  else positional.push(arg);
}
const [graphFile, projectArg] = positional;
if (!graphFile || !projectArg || !flags.pyright) {
  console.error(
    'Usage: node check_heuristic_with_pyright.mjs <graph.json> <project> --pyright <langserver.index.js>\n' +
      '       [--extra-path <folder>]... [--sample N] [--seed N] [--out report.json] [--limit N]',
  );
  process.exit(2);
}
const project = resolve(projectArg);
const graph = JSON.parse(readFileSync(graphFile, 'utf8'));

// ── The edges to check ──

const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
const edges = graph.edges.filter(
  (edge) =>
    edge.kind === 'calls' && edge.confidence === 'heuristic' && edge.source.startsWith('py:'),
);
const checked = flags.limit ? edges.slice(0, flags.limit) : edges;

/**
 * Folders that are import roots: a project with several packages keeps each in its own
 * folder (`libs/<name>`), and Pyright has to be told, as an editor would be.
 */
function importRoots() {
  const roots = new Set(flags.extraPath.map((path) => resolve(project, path)));
  const libs = join(project, 'libs');
  if (existsSync(libs)) {
    for (const name of readdirSync(libs)) {
      const folder = join(libs, name);
      if (!statSync(folder).isDirectory()) continue;
      roots.add(folder);
      if (existsSync(join(folder, 'src'))) roots.add(join(folder, 'src'));
    }
  }
  if (existsSync(join(project, 'src'))) roots.add(join(project, 'src'));
  return [...roots];
}

// ── A minimal language-server client ──

const server = spawn(process.execPath, [resolve(flags.pyright), '--stdio'], {
  stdio: ['pipe', 'pipe', 'inherit'],
});
let buffer = Buffer.alloc(0);
let nextId = 1;
const waiting = new Map();

function send(message) {
  const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...message }), 'utf8');
  server.stdin.write(`Content-Length: ${body.length}\r\n\r\n`);
  server.stdin.write(body);
}
function request(method, params) {
  const id = nextId++;
  send({ id, method, params });
  return new Promise((resolvePromise, reject) => waiting.set(id, { resolvePromise, reject }));
}
function notify(method, params) {
  send({ method, params });
}

const settings = {
  python: { analysis: { extraPaths: importRoots(), diagnosticMode: 'openFilesOnly' } },
};

server.stdout.on('data', (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  for (;;) {
    const headerEnd = buffer.indexOf('\r\n\r\n');
    if (headerEnd < 0) return;
    const length = Number(
      /Content-Length: (\d+)/i.exec(buffer.subarray(0, headerEnd).toString())?.[1],
    );
    if (buffer.length < headerEnd + 4 + length) return;
    const message = JSON.parse(buffer.subarray(headerEnd + 4, headerEnd + 4 + length).toString());
    buffer = buffer.subarray(headerEnd + 4 + length);

    if (message.id !== undefined && message.method === undefined) {
      const entry = waiting.get(message.id);
      waiting.delete(message.id);
      if (message.error) entry?.reject(new Error(message.error.message));
      else entry?.resolvePromise(message.result);
    } else if (message.id !== undefined) {
      // The server asks the client something: answer its configuration requests.
      if (message.method === 'workspace/configuration') {
        send({
          id: message.id,
          result: message.params.items.map((item) =>
            item.section === 'python'
              ? settings.python
              : item.section === 'python.analysis'
                ? settings.python.analysis
                : null,
          ),
        });
      } else {
        send({ id: message.id, result: null });
      }
    }
  }
});

// ── Asking Pyright ──

const opened = new Map();
function open(path) {
  let text = opened.get(path);
  if (text === undefined) {
    text = readFileSync(join(project, path), 'utf8');
    opened.set(path, text);
    notify('textDocument/didOpen', {
      textDocument: {
        uri: pathToFileURL(join(project, path)).href,
        languageId: 'python',
        version: 1,
        text,
      },
    });
  }
  return text;
}

/**
 * The column of `name` where it is called on a line: as an attribute (`x.name(`) when
 * the line has one, else as a bare name (`name(`).
 */
function callColumn(lineText, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const pattern of [`\\.\\s*(${escaped})\\s*\\(`, `(?<![\\w.])(${escaped})\\s*\\(`]) {
    const match = new RegExp(pattern).exec(lineText);
    if (match) return match.index + match[0].indexOf(name);
  }
  return -1;
}

function relativePath(uri) {
  const file = fileURLToPath(uri).replaceAll('\\', '/');
  const root = project.replaceAll('\\', '/');
  return file.toLowerCase().startsWith(`${root.toLowerCase()}/`)
    ? file.slice(root.length + 1)
    : null;
}

const VERDICT = { RIGHT: 'right', WRONG: 'wrong', UNKNOWN: 'could-not-judge' };

async function judge(edge) {
  const source = nodes.get(edge.source);
  const target = nodes.get(edge.target);
  if (!source || !target?.range) return { verdict: VERDICT.UNKNOWN, reason: 'node missing' };
  const text = open(source.path);
  const lines = text.split('\n');

  const seen = [];
  for (const line of edge.lines) {
    const column = callColumn(lines[line - 1] ?? '', target.label);
    if (column < 0) continue;
    const result = await request('textDocument/definition', {
      textDocument: { uri: pathToFileURL(join(project, source.path)).href },
      position: { line: line - 1, character: column },
    });
    const locations = (Array.isArray(result) ? result : result ? [result] : []).map((entry) => ({
      path: relativePath(entry.uri ?? entry.targetUri),
      line: (entry.range ?? entry.targetSelectionRange).start.line + 1,
    }));
    seen.push({ line, locations });
  }
  if (seen.length === 0)
    return { verdict: VERDICT.UNKNOWN, reason: 'call site not found on its line' };
  const answered = seen.filter((site) => site.locations.length > 0);
  if (answered.length === 0)
    return { verdict: VERDICT.UNKNOWN, reason: 'Pyright has no definition' };

  const inTarget = (location) =>
    location.path === target.path &&
    location.line >= target.range.startLine &&
    location.line <= target.range.endLine;
  // The edge stands for all its call sites. It is right when Pyright agrees at every site
  // it can answer, and wrong when it disagrees at any.
  const disagree = answered.find((site) => !site.locations.some(inTarget));
  if (!disagree) return { verdict: VERDICT.RIGHT };
  const [first] = disagree.locations;
  return {
    verdict: VERDICT.WRONG,
    reason:
      first.path === null ? 'defined outside the project' : 'another definition in the project',
    pyright: `${first.path ?? '(outside)'}:${first.line}`,
    atLine: disagree.line,
  };
}

// ── Run ──

/** A small seeded generator, so a sample can be drawn again. */
function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const started = Date.now();
await request('initialize', {
  processId: process.pid,
  rootUri: pathToFileURL(project).href,
  workspaceFolders: [{ uri: pathToFileURL(project).href, name: 'project' }],
  capabilities: { workspace: { configuration: true, workspaceFolders: true }, textDocument: {} },
});
notify('initialized', {});
notify('workspace/didChangeConfiguration', { settings });

const counts = { [VERDICT.RIGHT]: 0, [VERDICT.WRONG]: 0, [VERDICT.UNKNOWN]: 0 };
const reasons = {};
const results = [];
for (const [index, edge] of checked.entries()) {
  const outcome = await judge(edge);
  counts[outcome.verdict] += 1;
  if (outcome.reason) reasons[outcome.reason] = (reasons[outcome.reason] ?? 0) + 1;
  results.push({ source: edge.source, target: edge.target, lines: edge.lines, ...outcome });
  if ((index + 1) % 500 === 0) {
    console.error(
      `${index + 1} of ${checked.length} edges, ${Math.round((Date.now() - started) / 1000)} s`,
    );
  }
}

const judged = counts[VERDICT.RIGHT] + counts[VERDICT.WRONG];
const report = {
  project: projectArg,
  heuristicCallEdges: edges.length,
  checked: checked.length,
  right: counts[VERDICT.RIGHT],
  wrong: counts[VERDICT.WRONG],
  couldNotJudge: counts[VERDICT.UNKNOWN],
  precisionOfJudged: judged === 0 ? null : Number((counts[VERDICT.RIGHT] / judged).toFixed(4)),
  reasons,
  seconds: Math.round((Date.now() - started) / 1000),
};
console.log(JSON.stringify(report, null, 2));

if (flags.sample) {
  const next = random(flags.seed ?? 1);
  const pool = results.filter((result) => result.verdict === VERDICT.UNKNOWN);
  const sample = [];
  while (sample.length < flags.sample && pool.length > 0) {
    sample.push(pool.splice(Math.floor(next() * pool.length), 1)[0]);
  }
  report.sample = sample.map((entry) => {
    const source = nodes.get(entry.source);
    const lines = (opened.get(source.path) ?? '').split('\n');
    const [line] = entry.lines;
    return {
      source: entry.source,
      target: entry.target,
      line,
      code: lines.slice(Math.max(0, line - 3), line).map((text) => text.trimEnd()),
    };
  });
}
if (flags.out) {
  writeFileSync(flags.out, `${JSON.stringify({ ...report, results }, null, 2)}\n`, 'utf8');
  console.error(`Wrote ${flags.out}`);
}

await request('shutdown', null).catch(() => undefined);
notify('exit', null);
server.kill();
process.exit(0);
