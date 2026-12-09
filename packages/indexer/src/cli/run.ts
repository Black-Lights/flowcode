import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import {
  CodeGraphSchema,
  CodeNodeKindSchema,
  FlowCodeError,
  createGroupId,
  parseGroupId,
} from '@flowcode/types';
import type { CodeGraph, CodeNode, LevelNode } from '@flowcode/types';

import { IndexerError } from '../errors';
import { getLevelView } from '../graph/level';
import {
  createGraphIndex,
  findNodes,
  findPath,
  getCallees,
  getCallers,
  getChildren,
  getImporters,
  getImports,
  getOutline,
  getUsers,
  getUses,
  resolveNodeRef,
  summarizeGraph,
} from '../graph/query';
import type { EdgeHit, GraphIndex, OutlineEntry } from '../graph/query';
import { indexProject } from '../index-project';

import {
  formatHits,
  formatImports,
  formatLevel,
  formatNode,
  formatNodes,
  formatOutline,
  formatPath,
  formatSummary,
  innerEnd,
} from './format';

const EXIT = { OK: 0, FAILED: 1, USAGE: 2 } as const;

const USAGE = `flowcode - index a code project and query its graph

Usage:
  flowcode index [folder] [--json] [--pretty] [--out <file>]
  flowcode query <what> <node...> [--root <folder>] [--graph <file>] [--json]

Index:
  Prints a summary. --json prints the whole graph as JSON instead; --out also saves it.

Query (what):
  callers <node>       who calls it
  callees <node>       what it calls
  users <node>         who uses it as a value without calling it (stores it in a
                       table, passes it as an argument, assigns it)
  uses <node>          what it uses as values without calling them
  imports <node>       what its file imports
  importers <node>     which files import its file
  outline <node>       the tree below it        [--depth <n>]
  children <node>      one level below it
  level <node>         one level as the canvas draws it: blocks and lifted edges
                       [--groups] a large level as its virtual groups; a group ID
                       (<node>#prefix:<words>) gives the level of that group
  node <node>          details of one node
  path <from> <to>     shortest path along calls, imports and inheritance
  find <text>          search nodes by name      [--kind <kind>] [--limit <n>]
  stats                counts for the whole graph

  <node> is a node ID (py:src/app.py::Parser.parse), the end of one (Parser.parse),
  or a name (parse). An ambiguous name lists the candidates.

Options:
  --root <folder>   project to index for a query (default: current folder)
  --graph <file>    query a graph saved with "index --out" instead of indexing again
  --deep            callers/callees/users/uses: include everything inside the node
                    (the default for a file or folder)
  --json            machine-readable output
  -h, --help        show this help
`;

/** Where the CLI reads its working directory from and writes its output to. */
export interface CliIo {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  cwd: string;
}

/** Thrown for a wrong command line; the CLI prints the message and exits with 2. */
class UsageError extends Error {}

interface Flags {
  json: boolean;
  pretty: boolean;
  deep: boolean;
  groups: boolean;
  out?: string;
  root?: string;
  graph?: string;
  kind?: string;
  limit?: string;
  depth?: string;
}

/** A query result in both forms: text for people, data for `--json`. */
interface Output {
  text: string;
  data: unknown;
}

/**
 * Runs the CLI.
 * @param argv - Arguments after the program name.
 * @param io - Output streams and working directory.
 * @returns The process exit code: 0 on success, 1 on failure, 2 on a usage error.
 */
export async function runCli(argv: readonly string[], io: CliIo): Promise<number> {
  let json = argv.includes('--json');
  try {
    const { values, positionals } = parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        json: { type: 'boolean', default: false },
        pretty: { type: 'boolean', default: false },
        deep: { type: 'boolean', default: false },
        groups: { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
        out: { type: 'string' },
        root: { type: 'string' },
        graph: { type: 'string' },
        kind: { type: 'string' },
        limit: { type: 'string' },
        depth: { type: 'string' },
      },
    });
    json = values.json;

    const [command, ...rest] = positionals;
    if (values.help || command === 'help') {
      io.stdout(USAGE);
      return EXIT.OK;
    }
    if (command === 'index') return await runIndex(rest, values, io);
    if (command === 'query') return await runQuery(rest, values, io);
    throw new UsageError(
      command === undefined ? 'No command given' : `Unknown command: ${command}`,
    );
  } catch (error) {
    return reportError(error, json, io);
  }
}

async function runIndex(args: readonly string[], flags: Flags, io: CliIo): Promise<number> {
  if (args.length > 1) throw new UsageError('index takes one folder');
  const started = performance.now();
  const graph = await indexProject(resolve(io.cwd, args[0] ?? '.'));
  const elapsed = Math.round(performance.now() - started);

  const serialized = JSON.stringify(graph, null, flags.pretty ? 2 : undefined);
  let saved: string | null = null;
  if (flags.out !== undefined) {
    saved = resolve(io.cwd, flags.out);
    mkdirSync(dirname(saved), { recursive: true });
    writeFileSync(saved, `${serialized}\n`, 'utf8');
  }

  if (flags.json) {
    io.stdout(`${serialized}\n`);
  } else {
    io.stdout(`${formatSummary(graph.rootName, summarizeGraph(graph), graph.diagnostics)}\n`);
    io.stdout(`Time: ${String(elapsed)} ms\n`);
    if (saved !== null) io.stdout(`Saved: ${saved}\n`);
  }
  return EXIT.OK;
}

async function runQuery(args: readonly string[], flags: Flags, io: CliIo): Promise<number> {
  const [what, ...refs] = args;
  if (what === undefined)
    throw new UsageError('query needs a kind, for example: query callers <node>');

  const index = createGraphIndex(await loadGraph(flags, io));
  const output = answer(index, what, refs, flags);
  io.stdout(flags.json ? `${JSON.stringify(output.data)}\n` : `${output.text}\n`);
  return EXIT.OK;
}

async function loadGraph(flags: Flags, io: CliIo): Promise<CodeGraph> {
  if (flags.graph === undefined) return indexProject(resolve(io.cwd, flags.root ?? '.'));

  const file = resolve(io.cwd, flags.graph);
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new IndexerError(`Cannot read graph file ${file}: ${messageOf(error)}`, { file });
  }
  const parsed = CodeGraphSchema.safeParse(raw);
  if (!parsed.success) {
    throw new IndexerError(
      `${file} is not a code graph: ${parsed.error.issues[0]?.message ?? ''}`,
      {
        file,
      },
    );
  }
  return parsed.data;
}

function answer(index: GraphIndex, what: string, refs: readonly string[], flags: Flags): Output {
  const one = (): CodeNode => {
    const [ref] = refs;
    if (ref === undefined || refs.length !== 1)
      throw new UsageError(`query ${what} takes one node`);
    return resolveNodeRef(index, ref);
  };
  // Without --deep the query function picks its own default for the node's kind.
  const deep = flags.deep ? { deep: true } : {};

  switch (what) {
    case 'callers': {
      const node = one();
      const hits = getCallers(index, node.id, deep);
      return {
        text: formatHits(`Callers of ${node.id}`, hits, node.id),
        data: { node: node.id, callers: hits.map((hit) => hitData(hit, node.id)) },
      };
    }
    case 'callees': {
      const node = one();
      const hits = getCallees(index, node.id, deep);
      return {
        text: formatHits(`${node.id} calls`, hits, node.id),
        data: {
          node: node.id,
          callees: hits.map((hit) => hitData(hit, node.id)),
          callStats: node.callStats,
        },
      };
    }
    case 'users': {
      const node = one();
      const hits = getUsers(index, node.id, deep);
      return {
        text: formatHits(`Users of ${node.id} as a value`, hits, node.id),
        data: { node: node.id, users: hits.map((hit) => hitData(hit, node.id)) },
      };
    }
    case 'uses': {
      const node = one();
      const hits = getUses(index, node.id, deep);
      return {
        text: formatHits(`${node.id} uses as values`, hits, node.id),
        data: { node: node.id, uses: hits.map((hit) => hitData(hit, node.id)) },
      };
    }
    case 'imports': {
      const node = one();
      const imports = getImports(index, node.id);
      return {
        text: formatImports(node.id, imports),
        data: {
          node: node.id,
          internal: imports.internal.map((hit) => hitData(hit, node.id)),
          external: imports.external.map(({ module, line }) => ({ module, line })),
        },
      };
    }
    case 'importers': {
      const node = one();
      const hits = getImporters(index, node.id);
      return {
        text: formatHits(`Importers of ${node.id}`, hits, node.id),
        data: { node: node.id, importers: hits.map((hit) => hitData(hit, node.id)) },
      };
    }
    case 'outline': {
      const outline = getOutline(index, one().id, positiveInt(flags.depth, '--depth'));
      return { text: formatOutline(outline), data: outlineData(outline) };
    }
    case 'children': {
      const node = one();
      const children = getChildren(index, node.id);
      return {
        text: formatNodes(`Children of ${node.id}`, children),
        data: { node: node.id, children: children.map(nodeData) },
      };
    }
    case 'level': {
      const view = getLevelView(index, levelRef(index, refs), { groups: flags.groups });
      return {
        text: formatLevel(view),
        data: {
          container: view.container.id,
          breadcrumbs: view.breadcrumbs.map((crumb) => crumb.id),
          blocks: view.blocks.map((block) => ({
            ...nodeData(block.node),
            calls: block.calls,
            external: block.external,
            ...(block.group === undefined ? {} : { group: block.group }),
          })),
          edges: view.edges,
          grouping: view.grouping,
        },
      };
    }
    case 'node': {
      const node = one();
      return { text: formatNode(node), data: node };
    }
    case 'path': {
      const [fromRef, toRef] = refs;
      if (fromRef === undefined || toRef === undefined || refs.length !== 2) {
        throw new UsageError('query path takes two nodes: <from> <to>');
      }
      const from = resolveNodeRef(index, fromRef);
      const to = resolveNodeRef(index, toRef);
      const steps = findPath(index, from.id, to.id);
      return {
        text: formatPath(from.id, to.id, steps),
        data: {
          from: from.id,
          to: to.id,
          found: steps !== null,
          steps: (steps ?? []).map((step) => ({ id: step.node.id, via: step.via })),
        },
      };
    }
    case 'find': {
      const [text] = refs;
      if (text === undefined || refs.length !== 1)
        throw new UsageError('query find takes one text');
      const kind = flags.kind === undefined ? undefined : CodeNodeKindSchema.safeParse(flags.kind);
      if (kind && !kind.success) {
        throw new UsageError(`--kind must be one of: ${CodeNodeKindSchema.options.join(', ')}`);
      }
      const limit = positiveInt(flags.limit, '--limit');
      const nodes = findNodes(index, text, {
        ...(kind ? { kind: kind.data } : {}),
        ...(limit === undefined ? {} : { limit }),
      });
      return { text: formatNodes(`Nodes matching "${text}"`, nodes), data: nodes.map(nodeData) };
    }
    case 'stats': {
      const summary = summarizeGraph(index.graph);
      return {
        text: formatSummary(index.graph.rootName, summary, index.graph.diagnostics),
        data: summary,
      };
    }
    default:
      throw new UsageError(`Unknown query: ${what}`);
  }
}

/** `member` names the node inside the anchor that the edge touches, when it is not the anchor. */
function hitData(hit: EdgeHit, anchor: string): Record<string, unknown> {
  const inner = innerEnd(hit);
  return {
    id: hit.node.id,
    kind: hit.node.kind,
    confidence: hit.edge.confidence,
    lines: hit.edge.lines,
    ...(inner === anchor ? {} : { member: inner }),
  };
}

/**
 * The ID a level query opens: a node reference, or a group ID whose container part is a
 * node reference.
 */
function levelRef(index: GraphIndex, refs: readonly string[]): string {
  const [ref] = refs;
  if (ref === undefined || refs.length !== 1) throw new UsageError('query level takes one node');
  const group = index.nodes.has(ref) ? null : parseGroupId(ref);
  if (!group) return resolveNodeRef(index, ref).id;
  return createGroupId(resolveNodeRef(index, group.containerId).id, group.key);
}

function nodeData(node: LevelNode): Record<string, unknown> {
  return {
    id: node.id,
    kind: node.kind,
    label: node.label,
    path: node.path,
    lines: node.range ? [node.range.startLine, node.range.endLine] : null,
    childCount: node.childCount,
  };
}

function outlineData(entry: OutlineEntry): Record<string, unknown> {
  return {
    ...nodeData(entry.node),
    ...(entry.node.signature === undefined ? {} : { signature: entry.node.signature }),
    children: entry.children.map(outlineData),
  };
}

function positiveInt(value: string | undefined, flag: string): number | undefined {
  if (value === undefined) return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1)
    throw new UsageError(`${flag} must be a positive integer`);
  return parsed;
}

function reportError(error: unknown, json: boolean, io: CliIo): number {
  // parseArgs reports a bad option as a TypeError with a code.
  const usage =
    error instanceof UsageError ||
    (error instanceof TypeError &&
      'code' in error &&
      String(error.code).startsWith('ERR_PARSE_ARGS'));
  const code = error instanceof FlowCodeError ? error.code : usage ? 'USAGE' : 'UNEXPECTED';
  const context = error instanceof FlowCodeError ? error.context : undefined;

  if (json) {
    io.stdout(`${JSON.stringify({ error: { code, message: messageOf(error), context } })}\n`);
  } else {
    io.stderr(`Error: ${messageOf(error)}\n`);
    const candidates = context?.['candidates'];
    if (Array.isArray(candidates)) {
      for (const candidate of candidates) io.stderr(`  ${String(candidate)}\n`);
    }
    if (usage) io.stderr('Run "flowcode --help" for usage.\n');
  }
  return usage ? EXIT.USAGE : EXIT.FAILED;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
