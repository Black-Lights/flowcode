import type { Node } from 'web-tree-sitter';

import type { SourceRange } from '@flowcode/types';

import type { PreparedSource } from '../parse/text';

import type { RawDiagnostic } from './language';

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
