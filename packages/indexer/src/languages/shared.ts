import type { Node } from 'web-tree-sitter';

import type { SourceRange } from '@flowcode/types';

import type { PreparedSource } from '../parse/text';

import type { RawDiagnostic, RawImport, RawRef } from './language';

/** Helpers every tree-sitter extractor needs, whatever the language. */

const MAX_DIAGNOSTICS_PER_FILE = 20;

/** Puts text on one line with single spaces. */
export function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * The text of a parameter list, base list or annotation on one line, as a reader would
 * write it: comments inside it are dropped (a `# noqa` after the opening bracket is not
 * part of the signature), and so are the spaces and the trailing comma that a list
 * spread over several lines leaves just inside its brackets.
 */
export function signatureText(node: Node): string {
  let text = '';
  let from = node.startIndex;
  for (const comment of node.descendantsOfType('comment')) {
    text += node.text.slice(from - node.startIndex, comment.startIndex - node.startIndex);
    from = comment.endIndex;
  }
  text += node.text.slice(from - node.startIndex);
  return collapse(text)
    .replace(/^\(\s+/, '(')
    .replace(/,?\s*\)$/, ')');
}

/**
 * The lines and bytes a node covers in the file on disk.
 * @param source - The prepared source the tree was parsed from.
 * @param node - The node.
 * @param startNode - A node that starts earlier and belongs to it, such as a decorator.
 */
export function rangeOf(source: PreparedSource, node: Node, startNode: Node = node): SourceRange {
  const startLine = startNode.startPosition.row + 1;
  const end = node.endPosition;
  // A node that ends just after a newline ends on the previous line.
  const endLine = end.column === 0 && end.row + 1 > startLine ? end.row : end.row + 1;
  return {
    startLine,
    endLine,
    startByte: source.byteOffset(startNode.startIndex),
    endByte: source.byteOffset(node.endIndex),
  };
}

/**
 * A place in a file where names are looked up: the module, a class, a function, or the
 * value of a module-level variable. Every extractor walks its tree with one.
 */
export interface LexicalScope {
  /** The name definitions written here are qualified with. Null for the module. */
  qualifiedName: string | null;
  /**
   * The definition that owns the calls and uses written here. It differs from
   * `qualifiedName` in the value of a module-level variable, where the owner is the
   * variable and a definition written there is still named from the module.
   */
  owner: string | null;
  /** True in the value of a module-level variable. */
  variable: boolean;
  /** How many definitions of each name this scope has seen so far. */
  counters: Map<string, number>;
  /** Parameters and assigned names. Null where they are not tracked (module, class). */
  locals: Set<string> | null;
  parent: LexicalScope | null;
}

interface PendingRef {
  parts: string[];
  line: number;
  scope: LexicalScope;
}

/**
 * Collects the names a file uses as values and keeps the ones that can lead to an edge.
 *
 * A file reads thousands of names and almost all of them are local variables. A use is
 * kept only when its first part is a name of the module (a definition, a module-level
 * variable, an imported name), a definition written in an enclosing function, or the
 * instance (`self.run`), and no enclosing function has a parameter or local of that name.
 */
export class RefCollector {
  private readonly pending: PendingRef[] = [];

  /** @param selfNames - Names of the instance inside a method: `self`, `cls`, `this`. */
  constructor(private readonly selfNames: ReadonlySet<string>) {}

  add(parts: string[], line: number, scope: LexicalScope): void {
    if (parts.length > 0) this.pending.push({ parts, line, scope });
  }

  /**
   * @param moduleNames - Names bound at module level: definitions, variables, imports.
   * @param keepUnknown - Keep names bound nowhere in the file. True when the file has a
   *   wildcard import, which binds names that cannot be listed.
   * @param droppedOwners - Variables that turned out not to be blocks: their uses belong
   *   to the module.
   */
  finish(
    moduleNames: ReadonlySet<string>,
    keepUnknown: boolean,
    droppedOwners: ReadonlySet<string>,
  ): RawRef[] {
    const merged = new Map<string, RawRef & { seen: Set<number> }>();
    for (const { parts, line, scope } of this.pending) {
      const kept = this.keep(parts, scope, moduleNames, keepUnknown);
      if (!kept) continue;
      const owner =
        scope.variable && scope.owner !== null && droppedOwners.has(scope.owner)
          ? null
          : scope.owner;
      const key = `${owner ?? ''}\u0000${kept.join('.')}`;
      const existing = merged.get(key);
      if (existing) existing.seen.add(line);
      else merged.set(key, { parts: kept, lines: [], scope: owner, seen: new Set([line]) });
    }
    return [...merged.values()].map(({ parts, scope, seen }) => ({
      parts,
      lines: [...seen].sort((a, b) => a - b),
      scope,
    }));
  }

  /** The parts to keep for a use, or null when it cannot lead to an edge. */
  private keep(
    parts: string[],
    scope: LexicalScope,
    moduleNames: ReadonlySet<string>,
    keepUnknown: boolean,
  ): string[] | null {
    const [root, member] = parts;
    if (root === undefined) return null;
    // `self.run` passed as a callback: only the member matters, whatever follows it.
    if (this.selfNames.has(root)) return member === undefined ? null : [root, member];

    for (let current: LexicalScope | null = scope; current !== null; current = current.parent) {
      if (current.locals?.has(root) === true) return null;
      // A function written inside an enclosing function, used by name.
      if (current.qualifiedName !== null && current.counters.has(root)) return parts;
    }
    return moduleNames.has(root) || keepUnknown ? parts : null;
  }
}

/** The names an import statement binds in its file, for languages that share the shape. */
export function boundNames(statement: RawImport, topLevelOnly: boolean): string[] {
  if (statement.reexport === true) return [];
  if (statement.names === null) {
    if (statement.alias !== null) return [statement.alias];
    // `import a.b.c` binds `a`; a script-style `import 'm'` binds nothing.
    const [top] = statement.module.split('.');
    return topLevelOnly && top !== undefined && top !== '' ? [top] : [];
  }
  const names = statement.names.map(({ name, alias }) => alias ?? name);
  if (statement.alias !== null) names.push(statement.alias);
  return names;
}

/** Lists the syntax errors of a tree, at most a handful per file. */
export function collectDiagnostics(root: Node): RawDiagnostic[] {
  if (!root.hasError) return [];

  const found = new Map<string, RawDiagnostic>();
  const stack: Node[] = [root];
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    if (found.size >= MAX_DIAGNOSTICS_PER_FILE) break;
    if (node.isMissing) {
      add(found, node.startPosition.row + 1, `Syntax error: missing ${node.type}`);
    } else if (node.isError) {
      // Do not descend: everything inside an error node is part of the same error.
      add(found, node.startPosition.row + 1, 'Syntax error');
    } else {
      for (const child of node.children) {
        if (child.hasError || child.isError || child.isMissing) stack.push(child);
      }
    }
  }
  return [...found.values()].sort((a, b) => a.line - b.line || compare(a.message, b.message));
}

function add(found: Map<string, RawDiagnostic>, line: number, message: string): void {
  found.set(`${String(line)}:${message}`, { line, message });
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
