import type { Node } from 'web-tree-sitter';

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
  RawImport,
  RawImportedName,
  RawRef,
  RawReference,
} from '../language';
import {
  RefCollector,
  boundNames,
  collapse,
  collectDiagnostics,
  rangeOf,
  signatureText,
} from '../shared';
import type { LexicalScope } from '../shared';

const MAX_DECORATOR_LENGTH = 200;

const SCOPE_KIND = {
  MODULE: 'module',
  CLASS: 'class',
  FUNCTION: 'function',
} as const;

type ScopeKind = (typeof SCOPE_KIND)[keyof typeof SCOPE_KIND];

interface Scope extends LexicalScope {
  kind: ScopeKind;
  parent: Scope | null;
}

interface Pending {
  node: Node;
  scope: Scope;
  /**
   * True inside an annotation or a pattern: names there are types or bindings, not
   * values. Calls are still recorded.
   */
  noRefs?: boolean;
}

const SELF_NAMES: ReadonlySet<string> = new Set(['self', 'cls']);

/** Names the interpreter gives a meaning to, such as `__all__`: not program data. */
const DUNDER = /^__\w+__$/;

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
    const defs = extraction.finishDefs();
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
      defs,
      imports: extraction.imports,
      calls: extraction.calls,
      refs: extraction.finishRefs(defs),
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
  private readonly refs = new RefCollector(SELF_NAMES);
  /** The scope of each module-level variable's value, by the variable's name. */
  private readonly variableScopes = new Map<string, Scope>();
  /** Calls written in the value of a module-level variable. */
  private readonly variableCalls = new Set<RawCall>();
  /** Variables that share their name with a function or class, and so are not blocks. */
  private droppedVariables: ReadonlySet<string> = new Set();
  private moduleScope: Scope | null = null;

  constructor(private readonly source: PreparedSource) {}

  /**
   * Walks the tree with an explicit stack, in source order. Recursion would overflow on
   * deeply nested expressions such as a very long chain of `+`.
   */
  run(root: Node): void {
    const moduleScope: Scope = {
      qualifiedName: null,
      owner: null,
      variable: false,
      kind: SCOPE_KIND.MODULE,
      counters: new Map(),
      locals: null,
      parent: null,
    };
    this.moduleScope = moduleScope;
    const stack: Pending[] = [{ node: root, scope: moduleScope }];
    for (let item = stack.pop(); item !== undefined; item = stack.pop()) {
      const next = this.visit(item);
      for (let i = next.length - 1; i >= 0; i--) {
        const pending = next[i];
        if (pending) stack.push(pending);
      }
    }
  }

  finishDefs(): RawDef[] {
    // A name that is also a function or a class of the module is that definition: the
    // assignment (`run = traced(run)`) does not make a second block.
    const taken = this.moduleScope?.counters ?? new Map<string, number>();
    const dropped = new Set<string>();
    const kept = this.defs.filter((def) => {
      if (def.kind !== 'variable' || !taken.has(def.name)) return true;
      dropped.add(def.name);
      return false;
    });
    this.droppedVariables = dropped;
    for (const call of this.variableCalls) {
      if (call.scope !== null && dropped.has(call.scope)) call.scope = null;
    }
    for (const def of kept) {
      const locals = this.localsOfDef.get(def);
      if (locals) def.locals = [...locals].sort();
    }
    return kept;
  }

  /** The uses worth keeping. Call it after `finishDefs()`. */
  finishRefs(defs: readonly RawDef[]): RawRef[] {
    const moduleNames = new Set<string>();
    for (const def of defs) {
      if (def.parent === null) moduleNames.add(def.name);
    }
    for (const statement of this.imports) {
      for (const name of boundNames(statement, true)) moduleNames.add(name);
    }
    const wildcard = this.imports.some((statement) => statement.wildcard);
    return this.refs.finish(moduleNames, wildcard, this.droppedVariables);
  }

  /** Handles one node and returns the nodes to visit next, in source order. */
  private visit({ node, scope, noRefs = false }: Pending): Pending[] {
    const inherit = (children: readonly Node[]): Pending[] =>
      children.map((child) => (noRefs ? { node: child, scope, noRefs } : { node: child, scope }));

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
      case 'global_statement':
      case 'nonlocal_statement':
        return [];
      case 'identifier':
        if (!noRefs) this.refs.add([node.text], node.startPosition.row + 1, scope);
        return [];
      case 'attribute': {
        const parts = dottedParts(node);
        if (parts) {
          if (!noRefs) this.refs.add(parts, node.endPosition.row + 1, scope);
          return [];
        }
        // `make().value`: only what the attribute is read from can hold a name.
        const object = node.childForFieldName('object');
        return object ? inherit([object]) : [];
      }
      case 'call': {
        const callee = node.childForFieldName('function');
        if (callee) this.recordCallee(callee, scope);
        // The callee's own name is a call, not a use. What it is called on, when that is
        // an expression (`make().run()`), and the arguments are visited.
        return inherit(node.namedChildren.flatMap((child) => exceptCalleeName(child, callee)));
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
            scope: scope.owner,
          });
          break;
        }
        return node.namedChildren.map((child) => ({ node: child, scope, noRefs: true }));
      }
      case 'type':
      case 'type_parameter':
      case 'case_pattern':
        // An annotation names types and a pattern binds names: neither uses a value.
        return node.namedChildren.map((child) => ({ node: child, scope, noRefs: true }));
      case 'parameters':
      case 'lambda_parameters':
        return inherit(parameterValues(node));
      case 'keyword_argument': {
        const value = node.childForFieldName('value');
        return value ? inherit([value]) : [];
      }
      case 'assignment':
        return this.visitAssignment(node, scope, noRefs);
      case 'for_statement':
      case 'for_in_clause': {
        const left = node.childForFieldName('left');
        addLocals(scope, left);
        return inherit(node.namedChildren.filter((child) => !left || child.id !== left.id));
      }
      case 'named_expression': {
        const name = node.childForFieldName('name');
        addLocals(scope, name);
        return inherit(node.namedChildren.filter((child) => !name || child.id !== name.id));
      }
      case 'as_pattern_target':
        addLocals(scope, node);
        return [];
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
    return inherit(node.namedChildren);
  }

  /**
   * `name = value`, `name: Type = value` and `a, b = value`. At module level the names
   * become variables, and the calls and uses in the value belong to the first of them.
   */
  private visitAssignment(node: Node, scope: Scope, noRefs: boolean): Pending[] {
    const left = node.childForFieldName('left');
    const annotation = node.childForFieldName('type');
    const right = node.childForFieldName('right');
    addLocals(scope, left);

    const names = scope.kind === SCOPE_KIND.MODULE && !scope.variable ? targetNames(left) : [];
    const variables = names.filter((name) => name !== '_' && !DUNDER.test(name));
    let valueScope = scope;
    for (const name of variables) {
      if (this.variableScopes.has(name)) continue;
      const inner: Scope = {
        // A definition cannot be written inside an expression, so nothing is named here.
        qualifiedName: null,
        owner: name,
        variable: true,
        kind: SCOPE_KIND.MODULE,
        counters: scope.counters,
        locals: new Set(),
        parent: scope,
      };
      this.variableScopes.set(name, inner);
      const def: RawDef = {
        qualifiedName: name,
        parent: null,
        kind: 'variable',
        name,
        range: rangeOf(this.source, node),
        hash: hashText(this.source.text.slice(node.startIndex, node.endIndex)),
        bases: [],
        locals: [],
      };
      if (annotation) def.signature = signatureText(annotation);
      this.defs.push(def);
      if (inner.locals) this.localsOfDef.set(def, inner.locals);
    }
    const [first] = variables;
    if (first !== undefined) valueScope = this.variableScopes.get(first) ?? scope;

    const pending: Pending[] = [];
    // A target such as `table[key]` or `config.value` reads the name it starts with.
    if (left && targetNames(left).length === 0) pending.push({ node: left, scope, noRefs });
    if (annotation) pending.push({ node: annotation, scope, noRefs: true });
    if (right) pending.push({ node: right, scope: valueScope, noRefs });
    return pending;
  }

  private visitDecorated(node: Node, scope: Scope): Pending[] {
    const decorators = node.namedChildren.filter((child) => child.type === 'decorator');
    const pending: Pending[] = [];
    for (const decorator of decorators) {
      // `@decorator` with no parentheses still calls the decorator, in the enclosing scope.
      const expression = decorator.namedChildren[0];
      if (expression && expression.type !== 'call') {
        this.recordCallee(expression, scope);
        // Its name is that call. Anything else it is written with is visited.
        if (!dottedParts(expression)) pending.push({ node: expression, scope });
      } else {
        pending.push({ node: decorator, scope });
      }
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
      owner: qualifiedName,
      variable: false,
      kind: isClass ? SCOPE_KIND.CLASS : SCOPE_KIND.FUNCTION,
      counters: new Map(),
      locals: isClass ? null : new Set(),
      parent: scope,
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
        // A base is an `inherits` edge already; only the calls in the list are read.
        pending.push({ node: superclasses, scope, noRefs: true });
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
        pending.push({ node: returnType, scope, noRefs: true });
      }
    }
    const typeParameters = definition.childForFieldName('type_parameters');
    if (typeParameters) pending.push({ node: typeParameters, scope, noRefs: true });

    const def: RawDef = {
      qualifiedName,
      parent: scope.qualifiedName,
      kind: isClass ? 'class' : scope.kind === SCOPE_KIND.CLASS ? 'method' : 'function',
      name,
      range: rangeOf(this.source, rangeNode),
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

    const call: RawCall = {
      parts,
      receiver,
      // The line the callee's name ends on, which is right for a chained call over lines.
      line: callee.endPosition.row + 1,
      scope: scope.owner,
    };
    this.calls.push(call);
    if (scope.variable) this.variableCalls.add(call);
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
}

function plainImport(module: string, alias: string | null, line: number): RawImport {
  return { module, level: 0, names: null, wildcard: false, alias, line };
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

/**
 * What to visit of one child of a call. The callee's dotted name is the call itself and
 * is left out; under it, only the expression the chain starts from is visited
 * (`make()` in `make().run()`).
 */
function exceptCalleeName(child: Node, callee: Node | null): Node[] {
  if (!callee || child.id !== callee.id) return [child];
  let current = callee;
  while (current.type === 'attribute') {
    const object = current.childForFieldName('object');
    if (!object) return [];
    current = object;
  }
  return current.type === 'identifier' ? [] : [current];
}

/** The names a plain assignment target binds; empty for `obj.x = 1` and `d[k] = 1`. */
function targetNames(target: Node | null): string[] {
  if (!target) return [];
  if (target.type === 'identifier') return [target.text];
  if (target.type !== 'pattern_list' && target.type !== 'tuple_pattern') return [];
  const names: string[] = [];
  for (const child of target.namedChildren) {
    if (child.type !== 'identifier') return [];
    names.push(child.text);
  }
  return names;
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

/**
 * The parts of a parameter list that are evaluated: default values and annotations. The
 * parameter names themselves bind and are not visited.
 */
function parameterValues(parameters: Node): Node[] {
  const values: Node[] = [];
  for (const parameter of parameters.namedChildren) {
    switch (parameter.type) {
      case 'default_parameter':
      case 'typed_default_parameter':
      case 'typed_parameter': {
        const annotation = parameter.childForFieldName('type');
        const value = parameter.childForFieldName('value');
        if (annotation) values.push(annotation);
        if (value) values.push(value);
        break;
      }
      default:
        break;
    }
  }
  return values;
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
