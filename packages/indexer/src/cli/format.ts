import type { CodeDiagnostic, CodeNode, LevelNode, LevelView } from '@flowcode/types';

import type { EdgeHit, GraphSummary, ImportsResult, OutlineEntry, PathStep } from '../graph/query';

const MAX_DIAGNOSTICS_SHOWN = 10;
const INDENT = '  ';

/** Text output is written for a terminal and for an agent's context: short and aligned. */

export function formatSummary(
  rootName: string,
  summary: GraphSummary,
  diagnostics: readonly CodeDiagnostic[],
): string {
  const kinds = Object.entries(summary.edgesByKind)
    .map(([kind, count]) => `${String(count)} ${kind}`)
    .join(', ');
  const lines = [
    `Indexed ${rootName}: ${count(summary.files, 'file')}, ${count(summary.nodes, 'node')}, ` +
      `${count(summary.edges, 'edge')}${kinds === '' ? '' : ` (${kinds})`}`,
    `Call sites: ${String(summary.callSites)} total, ${String(summary.resolvedCalls)} resolved, ` +
      `${String(summary.ambiguousCalls)} ambiguous (dropped), ` +
      `${String(summary.unmatchedCalls)} unmatched (builtins, third-party, dynamic)`,
    `Heuristic edges: ${String(summary.heuristicEdges)}`,
    `External imports: ${String(summary.externalImports)}`,
    `Diagnostics: ${String(summary.diagnostics)}`,
  ];
  for (const diagnostic of diagnostics.slice(0, MAX_DIAGNOSTICS_SHOWN)) {
    lines.push(`${INDENT}${diagnostic.path}:${String(diagnostic.line)} ${diagnostic.message}`);
  }
  if (diagnostics.length > MAX_DIAGNOSTICS_SHOWN) {
    lines.push(`${INDENT}... ${String(diagnostics.length - MAX_DIAGNOSTICS_SHOWN)} more`);
  }
  return lines.join('\n');
}

/**
 * @param anchor - ID of the node that was asked about. A deep query also returns edges
 *   that touch something inside it; those lines name the inner node.
 */
export function formatHits(title: string, hits: readonly EdgeHit[], anchor: string): string {
  if (hits.length === 0) return `${title}: none`;
  const width = Math.max(...hits.map((hit) => hit.node.id.length));
  const lines = hits.map((hit) => {
    const inner = innerEnd(hit);
    return (
      `${INDENT}${hit.node.id.padEnd(width)}  ${hit.edge.confidence.padEnd(9)}  ` +
      hit.edge.lines.map((line) => `L${String(line)}`).join(',') +
      (inner === anchor ? '' : `  (${inner})`)
    );
  });
  return [`${title} (${String(hits.length)})`, ...lines].join('\n');
}

/** The end of a hit's edge that lies on the side of the node that was asked about. */
export function innerEnd(hit: EdgeHit): string {
  return hit.edge.source === hit.node.id ? hit.edge.target : hit.edge.source;
}

export function formatImports(id: string, imports: ImportsResult): string {
  const internal = formatHits(`${id} imports`, imports.internal, id);
  if (imports.external.length === 0) return internal;
  const modules = imports.external
    .map((external) => `${external.module} (L${String(external.line)})`)
    .join(', ');
  return `${internal}\n${INDENT}outside the project: ${modules}`;
}

export function formatNodeLine(node: LevelNode): string {
  const range = node.range
    ? `  L${String(node.range.startLine)}-${String(node.range.endLine)}`
    : '';
  return `${node.id}  [${node.kind}]${range}`;
}

export function formatNodes(title: string, nodes: readonly CodeNode[]): string {
  if (nodes.length === 0) return `${title}: none`;
  return [
    `${title} (${String(nodes.length)})`,
    ...nodes.map((n) => INDENT + formatNodeLine(n)),
  ].join('\n');
}

export function formatOutline(outline: OutlineEntry): string {
  const lines: string[] = [];
  const walk = (entry: OutlineEntry, depth: number): void => {
    const { node } = entry;
    const range = node.range
      ? `  L${String(node.range.startLine)}-${String(node.range.endLine)}`
      : '';
    // The root is shown by ID so the reader can address it; the rest by name.
    const name = depth === 0 ? node.id : `${node.kind} ${node.label}${node.signature ?? ''}`;
    lines.push(`${INDENT.repeat(depth)}${name}${range}`);
    for (const child of entry.children) walk(child, depth + 1);
  };
  walk(outline, 0);
  return lines.join('\n');
}

export function formatPath(from: string, to: string, steps: readonly PathStep[] | null): string {
  if (!steps) return `No path from ${from} to ${to}`;
  return steps
    .map((step) => (step.via === null ? step.node.id : `${INDENT}${step.via} -> ${step.node.id}`))
    .join('\n');
}

export function formatNode(node: CodeNode): string {
  const lines = [formatNodeLine(node), `${INDENT}path: ${node.path === '' ? '.' : node.path}`];
  if (node.range) {
    lines.push(`${INDENT}bytes: ${String(node.range.startByte)}-${String(node.range.endByte)}`);
  }
  if (node.signature !== undefined) lines.push(`${INDENT}signature: ${node.signature}`);
  if (node.decorators) lines.push(`${INDENT}decorators: ${node.decorators.join(', ')}`);
  lines.push(`${INDENT}parent: ${node.parentId ?? 'none'}`);
  lines.push(`${INDENT}children: ${String(node.childCount)}`);
  if (node.callStats) {
    const stats = node.callStats;
    lines.push(
      `${INDENT}call sites: ${String(stats.total)} total, ${String(stats.resolved)} resolved, ` +
        `${String(stats.ambiguous)} ambiguous (dropped), ${String(stats.unmatched)} unmatched`,
    );
  }
  return lines.join('\n');
}

/** One level: a line per block, then a line per lifted edge. */
export function formatLevel(view: LevelView): string {
  const lines = [
    `Level ${view.container.id}: ${count(view.blocks.length, 'block')}, ` +
      count(view.edges.length, 'edge'),
  ];
  if (view.grouping) {
    lines.push(
      `Divided into ${count(view.grouping.groups.length, 'group')} by ` +
        `${view.grouping.method === 'prefix' ? 'the first words of the names' : 'calls'}. ` +
        'Use --groups to list them, or ask for the level of a group ID.',
    );
  }
  for (const block of view.blocks) {
    const parts = [formatNodeLine(block.node)];
    if (block.node.childCount > 0) parts.push(`${String(block.node.childCount)} inside`);
    if (block.calls && block.calls.ambiguous > 0) {
      parts.push(`${String(block.calls.ambiguous)} ambiguous calls`);
    }
    if (block.external.in > 0 || block.external.out > 0) {
      parts.push(`outside: ${String(block.external.in)} in, ${String(block.external.out)} out`);
    }
    lines.push(INDENT + parts.join('  '));
  }
  if (view.edges.length > 0) lines.push('Edges:');
  for (const edge of view.edges) {
    const kinds = Object.entries(edge.kinds)
      .map(([kind, value]) => `${String(value)} ${kind}`)
      .join(', ');
    const confidence =
      edge.exact === 0
        ? 'heuristic'
        : edge.heuristic === 0
          ? 'exact'
          : `${String(edge.heuristic)} heuristic`;
    lines.push(`${INDENT}${edge.source} -> ${edge.target}  ${kinds}  ${confidence}`);
  }
  const pinLine = (side: 'in' | 'out', title: string): void => {
    const pins = view.boundary.pins.filter((pin) => pin.side === side);
    const hidden = view.boundary.hidden[side];
    if (pins.length === 0 && hidden.pins === 0) return;
    lines.push(title);
    for (const pin of pins) {
      lines.push(`${INDENT}${formatNodeLine(pin.node)}  ${count(pin.count, 'edge')}`);
    }
    if (hidden.pins > 0) {
      lines.push(`${INDENT}and ${count(hidden.pins, 'other')} with ${count(hidden.edges, 'edge')}`);
    }
  };
  pinLine('in', 'Used from outside the level by:');
  pinLine('out', 'Uses outside the level:');
  return lines.join('\n');
}

function count(value: number, noun: string): string {
  return `${String(value)} ${noun}${value === 1 ? '' : 's'}`;
}
