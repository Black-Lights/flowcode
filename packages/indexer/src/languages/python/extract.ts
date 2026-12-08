import type { Node } from 'web-tree-sitter';

import type { SourceRange } from '@flowcode/types';

import { createSourceParser } from '../../parse/parser';
import type { SourceParser } from '../../parse/parser';
import { hashText, prepareSource } from '../../parse/text';
import type { PreparedSource } from '../../parse/text';
import { CALL_RECEIVER } from '../language';
import type {
  CallReceiver,
  FileFacts,
  LanguageExtractor,
  RawCall,
  RawDef,
  RawDiagnostic,
  RawImport,
  RawImportedName,
  RawReference,
} from '../language';

const MAX_DIAGNOSTICS_PER_FILE = 20;
const MAX_DECORATOR_LENGTH = 200;

const SCOPE_KIND = {
  MODULE: 'module',
  CLASS: 'class',
  FUNCTION: 'function',
} as const;

type ScopeKind = (typeof SCOPE_KIND)[keyof typeof SCOPE_KIND];

interface Scope {
  /** Null for the module scope. */
  qualifiedName: string | null;
  kind: ScopeKind;
  /** How many definitions of each name this scope has seen so far. */
  counters: Map<string, number>;
  /** Parameters and assigned names. Tracked for function scopes only. */
  locals: Set<string> | null;
}

interface Pending {
  node: Node;
  scope: Scope;
}

/**
 * Creates the Python extractor. Loading the grammar is asynchronous; extraction itself
 * is synchronous.
 * @returns An extractor for `.py` files.
 */
export async function createPythonExtractor(): Promise<LanguageExtractor> {
  const parser = await createSourceParser('python');
  return {
    language: 'python',
    extensions: ['.py'],
    extract: (path, text) => extractPython(parser, path, text),
  };
}

function extractPython(parser: SourceParser, path: string, raw: string): FileFacts {
  const source = prepareSource(raw);
  const tree = parser.parse(source.text);
  try {
    const extraction = new PythonExtraction(source);
    extraction.run(tree.rootNode);
    return {
      path,
      language: 'python',
      range: {
        startLine: 1,
        endLine: source.lineCount,
        startByte: 0,
        endByte: source.byteLength,
      },
      hash: hashText(raw),
      defs: extraction.finishDefs(),
      imports: extraction.imports,
      calls: extraction.calls,
      diagnostics: collectDiagnostics(tree.rootNode),
    };
  } finally {
    tree.delete();
  }
}

class PythonExtraction {
  readonly imports: RawImport[] = [];
  readonly calls: RawCall[] = [];
  private readonly defs: RawDef[] = [];
  private readonly localsOfDef = new Map<RawDef, Set<string>>();

  constructor(private readonly source: PreparedSource) {}

  /**
   * Walks the tree with an explicit stack, in source order. Recursion would overflow on
   * deeply nested expressions such as a very long chain of `+`.
   */
  run(root: Node): void {
    const moduleScope: Scope = {
      qualifiedName: null,
      kind: SCOPE_KIND.MODULE,
      counters: new Map(),
      locals: null,
    };
    const stack: Pending[] = [{ node: root, scope: moduleScope }];
    for (let item = stack.pop(); item !== undefined; item = stack.pop()) {
      const next = this.visit(item.node, item.scope);
      for (let i = next.length - 1; i >= 0; i--) {
        const pending = next[i];
        if (pending) stack.push(pending);
      }
    }
  }

  finishDefs(): RawDef[] {
    for (const def of this.defs) {
      const locals = this.localsOfDef.get(def);
      if (locals) def.locals = [...locals].sort();
    }
    return this.defs;
  }

  /** Handles one node and returns the nodes to visit next, in source order. */
  private visit(node: Node, scope: Scope): Pending[] {
    switch (node.type) {
      case 'decorated_definition':
        return this.visitDecorated(node, scope);
      case 'function_definition':
      case 'class_definition':
        return this.visitDefinition(node, node, [], scope);
      case 'import_statement':
        this.recordImport(node);
        return [];
      case 'import_from_statement':
        this.recordFromImport(node);
        return [];
      case 'future_import_statement':
        return [];
      case 'call': {
        const callee = node.childForFieldName('function');
        if (callee) this.recordCallee(callee, scope);
        break;
      }
      case 'type_alias_statement': {
        // The grammar reads `type(x).attr = value` as a type alias. A real alias names an
        // identifier, with or without type parameters; anything else is a call to `type`.
        const alias = node.namedChildren[0]?.namedChildren[0];
        if (alias && alias.type !== 'identifier' && alias.type !== 'generic_type') {
          this.calls.push({
            parts: ['type'],
            receiver: CALL_RECEIVER.NAME,
            line: node.startPosition.row + 1,
            scope: scope.qualifiedName,
          });
        }
        break;
      }
      case 'assignment':
      case 'for_statement':
      case 'for_in_clause':
        addLocals(scope, node.childForFieldName('left'));
        break;
      case 'named_expression':
        addLocals(scope, node.childForFieldName('name'));
        break;
      case 'as_pattern_target':
        addLocals(scope, node);
        break;
      case 'lambda': {
        const parameters = node.childForFieldName('parameters');
        if (parameters && scope.locals) {
          for (const name of parameterNames(parameters)) scope.locals.add(name);
        }
        break;
      }
      default:
        break;
    }
    return node.namedChildren.map((child) => ({ node: child, scope }));
  }

  private visitDecorated(node: Node, scope: Scope): Pending[] {
    const decorators = node.namedChildren.filter((child) => child.type === 'decorator');
    const pending: Pending[] = [];
    for (const decorator of decorators) {
      // `@decorator` with no parentheses still calls the decorator, in the enclosing scope.
      const expression = decorator.namedChildren[0];
      if (expression && expression.type !== 'call') this.recordCallee(expression, scope);
      pending.push({ node: decorator, scope });
    }
    const definition = node.childForFieldName('definition');
    if (definition) {
      const texts = decorators.map((decorator) =>
        collapse(decorator.text.replace(/^@\s*/, '')).slice(0, MAX_DECORATOR_LENGTH),
      );
      pending.push(...this.visitDefinition(definition, node, texts, scope));
    }
    return pending;
  }

  /**
   * @param definition - The `function_definition` or `class_definition` node.
   * @param rangeNode - The node whose range the definition takes: the decorated
   *   definition when there are decorators, so that they belong to the block.
   */
  private visitDefinition(
    definition: Node,
    rangeNode: Node,
    decorators: string[],
    scope: Scope,
  ): Pending[] {
    const nameNode = definition.childForFieldName('name');
    if (!nameNode) return definition.namedChildren.map((child) => ({ node: child, scope }));

    const name = nameNode.text;
    const isClass = definition.type === 'class_definition';
    const seen = (scope.counters.get(name) ?? 0) + 1;
    scope.counters.set(name, seen);
    const segment = seen === 1 ? name : `${name}~${String(seen)}`;
    const qualifiedName =
      scope.qualifiedName === null ? segment : `${scope.qualifiedName}.${segment}`;

    const inner: Scope = {
      qualifiedName,
      kind: isClass ? SCOPE_KIND.CLASS : SCOPE_KIND.FUNCTION,
      counters: new Map(),
      locals: isClass ? null : new Set(),
    };

    // Base classes, default values and annotations are evaluated in the enclosing scope.
    const pending: Pending[] = [];
    const bases: RawReference[] = [];
    let signature: string | undefined;
    if (isClass) {
      const superclasses = definition.childForFieldName('superclasses');
      if (superclasses) {
        signature = signatureText(superclasses);
        bases.push(...baseReferences(superclasses));
        pending.push({ node: superclasses, scope });
      }
    } else {
      const parameters = definition.childForFieldName('parameters');
      const returnType = definition.childForFieldName('return_type');
      signature = parameters ? signatureText(parameters) : '()';
      if (parameters) {
        for (const parameter of parameterNames(parameters)) inner.locals?.add(parameter);
        pending.push({ node: parameters, scope });
      }
      if (returnType) {
        signature += ` -> ${signatureText(returnType)}`;
        pending.push({ node: returnType, scope });
      }
    }

    const def: RawDef = {
      qualifiedName,
      parent: scope.qualifiedName,
      kind: isClass ? 'class' : scope.kind === SCOPE_KIND.CLASS ? 'method' : 'function',
      name,
      range: this.rangeOf(rangeNode),
      hash: hashText(this.source.text.slice(rangeNode.startIndex, rangeNode.endIndex)),
      bases,
      locals: [],
    };
    if (signature !== undefined) def.signature = signature;
    if (decorators.length > 0) def.decorators = decorators;
    this.defs.push(def);
    if (inner.locals) this.localsOfDef.set(def, inner.locals);

    const body = definition.childForFieldName('body');
    if (body) pending.push({ node: body, scope: inner });
    return pending;
  }

  private recordCallee(callee: Node, scope: Scope): void {
    const parts: string[] = [];
    let current = callee;
    let receiver: CallReceiver = CALL_RECEIVER.DYNAMIC;

    while (current.type === 'attribute') {
      const attribute = current.childForFieldName('attribute');
      const object = current.childForFieldName('object');
      if (!attribute || !object) break;
      parts.unshift(attribute.text);
      current = object;
    }
    if (current.type === 'identifier') {
      parts.unshift(current.text);
      receiver = CALL_RECEIVER.NAME;
    } else if (current.type === 'call') {
      const inner = current.childForFieldName('function');
      if (inner?.type === 'identifier' && inner.text === 'super') receiver = CALL_RECEIVER.SUPER;
    }

    this.calls.push({
      parts,
      receiver,
      // The line the callee's name ends on, which is right for a chained call over lines.
      line: callee.endPosition.row + 1,
      scope: scope.qualifiedName,
    });
  }

  /** `import a`, `import a.b as c`, `import a, b`. */
  private recordImport(node: Node): void {
    const line = node.startPosition.row + 1;
    for (const child of node.namedChildren) {
      if (child.type === 'dotted_name') {
        this.imports.push(plainImport(dottedName(child), null, line));
      } else if (child.type === 'aliased_import') {
        const name = child.childForFieldName('name');
        const alias = child.childForFieldName('alias');
        if (name) this.imports.push(plainImport(dottedName(name), alias?.text ?? null, line));
      }
    }
  }

  /** `from a.b import c, d as e`, `from . import x`, `from ..pkg import *`. */
  private recordFromImport(node: Node): void {
    const moduleNode = node.childForFieldName('module_name');
    if (!moduleNode) return;

    let module = '';
    let level = 0;
    if (moduleNode.type === 'relative_import') {
      for (const child of moduleNode.namedChildren) {
        if (child.type === 'import_prefix') level = child.text.replace(/\s/g, '').length;
        else if (child.type === 'dotted_name') module = dottedName(child);
      }
    } else {
      module = dottedName(moduleNode);
    }

    const names: RawImportedName[] = [];
    for (const nameNode of node.childrenForFieldName('name')) {
      if (nameNode.type === 'aliased_import') {
        const name = nameNode.childForFieldName('name');
        const alias = nameNode.childForFieldName('alias');
        if (name) names.push({ name: dottedName(name), alias: alias?.text ?? null });
      } else {
        names.push({ name: dottedName(nameNode), alias: null });
      }
    }

    this.imports.push({
      module,
      level,
      names,
      wildcard: node.namedChildren.some((child) => child.type === 'wildcard_import'),
      alias: null,
      line: node.startPosition.row + 1,
    });
  }

  private rangeOf(node: Node): SourceRange {
    const startLine = node.startPosition.row + 1;
    const end = node.endPosition;
    // A node that ends just after a newline ends on the previous line.
    const endLine = end.column === 0 && end.row + 1 > startLine ? end.row : end.row + 1;
    return {
      startLine,
      endLine,
      startByte: this.source.byteOffset(node.startIndex),
      endByte: this.source.byteOffset(node.endIndex),
    };
  }
}

function plainImport(module: string, alias: string | null, line: number): RawImport {
  return { module, level: 0, names: null, wildcard: false, alias, line };
}

function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * The text of a parameter list, base list or annotation on one line, as a reader would
 * write it: comments inside it are dropped (a `# noqa` after the opening bracket is not
 * part of the signature), and so are the spaces and the trailing comma that a list
 * spread over several lines leaves just inside its brackets.
 */
function signatureText(node: Node): string {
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

/** Joins the identifiers of a `dotted_name`, ignoring any whitespace around the dots. */
function dottedName(node: Node): string {
  if (node.type === 'identifier') return node.text;
  return node.namedChildren
    .filter((child) => child.type === 'identifier')
    .map((child) => child.text)
    .join('.');
}

/** Splits `a.b.c` into its parts, or returns null when the expression is not a dotted name. */
function dottedParts(node: Node): string[] | null {
  if (node.type === 'identifier') return [node.text];
  if (node.type !== 'attribute') return null;
  const object = node.childForFieldName('object');
  const attribute = node.childForFieldName('attribute');
  if (!object || !attribute) return null;
  const head = dottedParts(object);
  return head ? [...head, attribute.text] : null;
}

function baseReferences(superclasses: Node): RawReference[] {
  const references: RawReference[] = [];
  for (const child of superclasses.namedChildren) {
    if (child.type === 'keyword_argument') continue;
    // `Generic[T]` inherits from `Generic`.
    const expression = child.type === 'subscript' ? child.childForFieldName('value') : child;
    const parts = expression ? dottedParts(expression) : null;
    if (parts) references.push({ parts, line: child.startPosition.row + 1 });
  }
  return references;
}

function parameterNames(parameters: Node): string[] {
  const names: string[] = [];
  for (const parameter of parameters.namedChildren) {
    const identifier = firstIdentifier(parameter);
    if (identifier) names.push(identifier.text);
  }
  return names;
}

/** Finds the name inside a parameter of any form (`x`, `x: int`, `x=1`, `*args`, `**kw`). */
function firstIdentifier(node: Node): Node | null {
  let current: Node | undefined = node;
  while (current && current.type !== 'identifier') {
    current = current.childForFieldName('name') ?? current.namedChildren[0];
  }
  return current ?? null;
}

function addLocals(scope: Scope, target: Node | null): void {
  if (!scope.locals || !target) return;
  const stack: Node[] = [target];
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    switch (node.type) {
      case 'identifier':
        scope.locals.add(node.text);
        break;
      case 'pattern_list':
      case 'tuple_pattern':
      case 'list_pattern':
      case 'list_splat_pattern':
      case 'as_pattern_target':
        stack.push(...node.namedChildren);
        break;
      default:
        // Attribute and subscript targets (`self.x = 1`, `d[k] = 1`) bind no local name.
        break;
    }
  }
}

function collectDiagnostics(root: Node): RawDiagnostic[] {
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
