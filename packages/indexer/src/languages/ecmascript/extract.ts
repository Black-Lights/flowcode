import type { Node } from 'web-tree-sitter';

import type { CodeLanguage } from '@flowcode/types';

import { GRAMMAR, createSourceParser } from '../../parse/parser';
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
  RawExport,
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
const DEFAULT_EXPORT = 'default';

/** A name that can be part of a node ID as it is. */
const PLAIN_NAME = /^[#A-Za-z_$][\w$]*$/;

const SCOPE_KIND = { MODULE: 'module', CLASS: 'class', FUNCTION: 'function' } as const;
type ScopeKind = (typeof SCOPE_KIND)[keyof typeof SCOPE_KIND];

interface Scope extends LexicalScope {
  kind: ScopeKind;
  parent: Scope | null;
}

interface Pending {
  node: Node;
  scope: Scope;
  /**
   * True in a parameter list or a declaration target: an identifier there is a name being
   * bound, not a value being used. Default values inside it are values again.
   */
  binding?: boolean;
}

const SELF_NAMES: ReadonlySet<string> = new Set(['this']);

/** Function-like nodes whose value can be given a name. */
const FUNCTION_VALUES: ReadonlySet<string> = new Set([
  'arrow_function',
  'function_expression',
  'generator_function',
]);
const CLASS_DECLARATIONS: ReadonlySet<string> = new Set([
  'class_declaration',
  'abstract_class_declaration',
]);
const FUNCTION_DECLARATIONS: ReadonlySet<string> = new Set([
  'function_declaration',
  'generator_function_declaration',
]);
const VARIABLE_DECLARATIONS: ReadonlySet<string> = new Set([
  'lexical_declaration',
  'variable_declaration',
]);
/** Type-level syntax: it holds no call and no definition, so it is not walked. */
const TYPE_ONLY: ReadonlySet<string> = new Set([
  'type_annotation',
  'type_arguments',
  'type_parameters',
  'interface_declaration',
  'type_alias_declaration',
  'function_signature',
  'method_signature',
  'abstract_method_signature',
  'ambient_declaration',
  'comment',
]);
/** Wrappers around an expression that do not change what it refers to. */
const TRANSPARENT: ReadonlySet<string> = new Set([
  'parenthesized_expression',
  'non_null_expression',
  'as_expression',
  'satisfies_expression',
  'type_assertion',
]);

/**
 * Creates the JavaScript extractor, for `.js`, `.jsx`, `.mjs` and `.cjs`.
 * Loading the grammar is asynchronous; extraction itself is synchronous.
 */
export async function createJavaScriptExtractor(): Promise<LanguageExtractor> {
  const parser = await createSourceParser(GRAMMAR.JAVASCRIPT);
  return {
    language: 'javascript',
    extensions: ['.js', '.jsx', '.mjs', '.cjs'],
    extract: (path, text) => extractEcma(parser, 'javascript', path, text),
  };
}

/**
 * Creates the TypeScript extractor, for `.ts`, `.tsx`, `.mts` and `.cts`. Declaration
 * files (`.d.ts`) describe code that lives elsewhere and yield nothing.
 */
export async function createTypeScriptExtractor(): Promise<LanguageExtractor> {
  const [plain, tsx] = await Promise.all([
    createSourceParser(GRAMMAR.TYPESCRIPT),
    createSourceParser(GRAMMAR.TSX),
  ]);
  return {
    language: 'typescript',
    extensions: ['.ts', '.tsx', '.mts', '.cts'],
    // JSX changes how `<` is read, so `.tsx` has its own grammar.
    extract: (path, text) =>
      extractEcma(path.toLowerCase().endsWith('.tsx') ? tsx : plain, 'typescript', path, text),
  };
}

function extractEcma(
  parser: SourceParser,
  language: CodeLanguage,
  path: string,
  raw: string,
): FileFacts {
  const source = prepareSource(raw);
  const tree = parser.parse(source.text);
  try {
    const extraction = new EcmaExtraction(source);
    extraction.run(tree.rootNode);
    const defs = extraction.finishDefs();
    const facts: FileFacts = {
      path,
      language,
      range: { startLine: 1, endLine: source.lineCount, startByte: 0, endByte: source.byteLength },
      hash: hashText(raw),
      defs,
      imports: extraction.imports,
      calls: extraction.calls,
      refs: extraction.finishRefs(defs),
      diagnostics: collectDiagnostics(tree.rootNode),
    };
    if (extraction.exports.length > 0) facts.exports = extraction.exports;
    return facts;
  } finally {
    tree.delete();
  }
}

/** How a definition is introduced, which decides its kind and what it is a child of. */
interface DefinitionSite {
  name: string;
  kind: 'class' | 'function' | 'method';
  /** The function or class node. */
  node: Node;
  /** The node whose text and range the definition takes. */
  rangeNode: Node;
  /** An earlier node that belongs to the definition: its first decorator. */
  startNode?: Node;
  decorators?: string[];
  property?: boolean;
}

class EcmaExtraction {
  readonly imports: RawImport[] = [];
  readonly calls: RawCall[] = [];
  readonly exports: RawExport[] = [];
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

  /** Walks the tree with an explicit stack, in source order, so deep nesting cannot overflow. */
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
    // A name that is also a function or a class of the module is that definition.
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
      if (def.parent === null && def.property !== true) moduleNames.add(def.name);
    }
    for (const statement of this.imports) {
      for (const name of boundNames(statement, false)) moduleNames.add(name);
    }
    return this.refs.finish(moduleNames, false, this.droppedVariables);
  }

  /** Handles one node and returns the nodes to visit next, in source order. */
  private visit({ node, scope, binding = false }: Pending): Pending[] {
    const { type } = node;
    if (TYPE_ONLY.has(type)) return [];
    if (binding) return visitBinding(node, scope);

    if (type === 'import_statement') {
      this.recordImport(node);
      return [];
    }
    if (type === 'export_statement') return this.visitExport(node, scope);
    if (FUNCTION_DECLARATIONS.has(type)) {
      const name = node.childForFieldName('name')?.text;
      if (name !== undefined) {
        return this.define({ name, kind: 'function', node, rangeNode: node }, scope);
      }
    }
    if (CLASS_DECLARATIONS.has(type) || type === 'class') {
      const name = node.childForFieldName('name')?.text;
      if (name !== undefined) return this.define(classSite(name, node, node), scope);
    }
    if (VARIABLE_DECLARATIONS.has(type)) return this.visitVariables(node, node, scope);

    switch (type) {
      case 'method_definition':
        return this.visitMember(node, node.childForFieldName('name'), node, scope);
      // A class field (TypeScript and JavaScript name the node differently).
      case 'public_field_definition':
      case 'field_definition': {
        const value = node.childForFieldName('value');
        if (value && FUNCTION_VALUES.has(value.type)) {
          const key = node.childForFieldName('name') ?? node.childForFieldName('property');
          return this.visitMember(value, key, node, scope);
        }
        break;
      }
      case 'pair': {
        const value = node.childForFieldName('value');
        if (value && FUNCTION_VALUES.has(value.type) && node.parent?.type === 'object') {
          return this.visitMember(value, node.childForFieldName('key'), node, scope);
        }
        break;
      }
      case 'arrow_function':
      case 'function_expression':
      case 'generator_function': {
        // A function with no name of its own: its parameters and calls belong to the
        // definition it is written in.
        const parameters = parametersOf(node);
        addLocals(scope, parameters);
        return childrenOf(node, scope, parameters);
      }
      case 'identifier':
      case 'shorthand_property_identifier':
        this.refs.add([node.text], node.startPosition.row + 1, scope);
        return [];
      case 'member_expression': {
        const parts = refParts(node);
        if (parts) {
          this.refs.add(parts, node.endPosition.row + 1, scope);
          return [];
        }
        // `make().value`: only what the member is read from can hold a name.
        const object = node.childForFieldName('object');
        return object ? [{ node: object, scope }] : [];
      }
      case 'call_expression': {
        const callee = node.childForFieldName('function');
        if (callee) {
          this.recordModuleCall(node, callee);
          this.recordCallee(callee, scope);
        }
        return exceptCalleeName(node, callee, scope);
      }
      case 'new_expression': {
        const constructor = node.childForFieldName('constructor');
        if (constructor) this.recordCallee(constructor, scope);
        return exceptCalleeName(node, constructor, scope);
      }
      case 'jsx_opening_element':
      case 'jsx_self_closing_element': {
        // `<Panel />` calls the component `Panel`. A lower-case tag is an HTML element.
        const name = node.childForFieldName('name');
        if (name && isComponentName(name)) this.recordCallee(name, scope);
        return node.namedChildren
          .filter((child) => !name || child.id !== name.id)
          .map((child) => ({ node: child, scope }));
      }
      case 'jsx_closing_element':
        return [];
      case 'decorator': {
        // `@decorator` with no parentheses still calls the decorator.
        const expression = node.namedChildren[0];
        if (expression && expression.type !== 'call_expression') {
          this.recordCallee(expression, scope);
          // Its name is that call, not a use.
          if (refParts(expression)) return [];
        }
        break;
      }
      case 'catch_clause': {
        const parameter = node.childForFieldName('parameter');
        addLocals(scope, parameter);
        return childrenOf(node, scope, parameter);
      }
      case 'for_in_statement': {
        const left = node.childForFieldName('left');
        addLocals(scope, left);
        // `for (const x of xs)` binds `x`; `for (x.y of xs)` uses `x`.
        const binds = left !== null && left.type !== 'member_expression';
        return childrenOf(node, scope, binds ? left : null);
      }
      default:
        break;
    }
    return childrenOf(node, scope);
  }

  /** `export ...` in all its forms. */
  private visitExport(node: Node, scope: Scope): Pending[] {
    const source = node.childForFieldName('source');
    if (source) {
      this.recordReexport(node, source);
      return [];
    }

    const isDefault = node.children.some((child) => child.type === 'default');
    const decorators = node.namedChildren.filter((child) => child.type === 'decorator');
    const pending: Pending[] = decorators.map((decorator) => ({ node: decorator, scope }));

    const declaration = node.childForFieldName('declaration');
    if (declaration) {
      const name = declaration.childForFieldName('name')?.text;
      if (FUNCTION_DECLARATIONS.has(declaration.type) && name !== undefined) {
        if (isDefault) this.exports.push({ exported: DEFAULT_EXPORT, local: name });
        pending.push(
          ...this.define({ name, kind: 'function', node: declaration, rangeNode: node }, scope),
        );
      } else if (CLASS_DECLARATIONS.has(declaration.type) && name !== undefined) {
        if (isDefault) this.exports.push({ exported: DEFAULT_EXPORT, local: name });
        pending.push(...this.define(classSite(name, declaration, node, decorators), scope));
      } else if (VARIABLE_DECLARATIONS.has(declaration.type)) {
        pending.push(...this.visitVariables(declaration, node, scope));
      } else {
        pending.push({ node: declaration, scope });
      }
      return pending;
    }

    // `export default <expression>`.
    const value = node.childForFieldName('value');
    if (value) {
      if (value.type === 'identifier') {
        this.exports.push({ exported: DEFAULT_EXPORT, local: value.text });
      } else if (FUNCTION_VALUES.has(value.type) || value.type === 'class') {
        // `export default function () {}`: the definition is named after its export.
        const name = value.childForFieldName('name')?.text ?? DEFAULT_EXPORT;
        if (name !== DEFAULT_EXPORT) this.exports.push({ exported: DEFAULT_EXPORT, local: name });
        const site: DefinitionSite =
          value.type === 'class'
            ? classSite(name, value, node, decorators)
            : { name, kind: 'function', node: value, rangeNode: node };
        pending.push(...this.define(site, scope));
        return pending;
      }
      pending.push({ node: value, scope });
      return pending;
    }

    // `export { a, b as c }`.
    for (const clause of node.namedChildren) {
      if (clause.type !== 'export_clause') continue;
      for (const specifier of clause.namedChildren) {
        const local = specifier.childForFieldName('name')?.text;
        const exported = specifier.childForFieldName('alias')?.text ?? local;
        if (local !== undefined && exported !== undefined && exported !== local) {
          this.exports.push({ exported, local });
        }
      }
    }
    return pending;
  }

  /**
   * `const f = () => {}`, `let C = class {}`, and plain variables.
   * @param rangeNode - The whole statement, including `export`.
   */
  private visitVariables(declaration: Node, rangeNode: Node, scope: Scope): Pending[] {
    const declarators = declaration.namedChildren.filter(
      (child) => child.type === 'variable_declarator',
    );
    const pending: Pending[] = [];
    for (const declarator of declarators) {
      const nameNode = declarator.childForFieldName('name');
      const value = declarator.childForFieldName('value');
      const unwrapped = value ? unwrap(value) : null;
      // A definition takes the whole statement when it is the only thing declared.
      const range = declarators.length === 1 ? rangeNode : declarator;

      if (nameNode?.type === 'identifier' && unwrapped && FUNCTION_VALUES.has(unwrapped.type)) {
        pending.push(
          ...this.define(
            { name: nameNode.text, kind: 'function', node: unwrapped, rangeNode: range },
            scope,
          ),
        );
        continue;
      }
      if (nameNode?.type === 'identifier' && unwrapped?.type === 'class') {
        pending.push(...this.define(classSite(nameNode.text, unwrapped, range), scope));
        continue;
      }
      // Names taken from `require('m')` or `await import('m')` are imports, not variables.
      const loadsModule = unwrapped !== null && isModuleLoad(unwrapped);
      if (!loadsModule) addLocals(scope, nameNode);
      // Only a statement of the module itself declares a module-level variable: a name
      // declared in a block or in the head of a loop is local to it.
      const valueScope =
        !loadsModule && nameNode?.type === 'identifier' && rangeNode.parent?.type === 'program'
          ? this.defineVariable(nameNode.text, declarator, range, scope)
          : scope;
      if (value) pending.push({ node: value, scope: valueScope });
    }
    return pending;
  }

  /**
   * A name declared at module level that holds neither a function nor a class becomes a
   * variable block. The calls and uses in its value belong to it.
   * @returns The scope to read the value in.
   */
  private defineVariable(name: string, declarator: Node, rangeNode: Node, scope: Scope): Scope {
    if (scope.kind !== SCOPE_KIND.MODULE || scope.variable) return scope;
    const known = this.variableScopes.get(name);
    if (known) return known;

    const inner: Scope = {
      // A function written in the value (a property of an object literal) is still named
      // from the module, as it was before variables were blocks.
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
      range: rangeOf(this.source, rangeNode),
      hash: hashText(this.source.text.slice(rangeNode.startIndex, rangeNode.endIndex)),
      bases: [],
      locals: [],
    };
    const annotation = declarator.childForFieldName('type');
    if (annotation) def.signature = signatureText(annotation).replace(/^:\s*/, '');
    this.defs.push(def);
    if (inner.locals) this.localsOfDef.set(def, inner.locals);
    return inner;
  }

  /** A method, a class field holding a function, or a function on an object literal. */
  private visitMember(fn: Node, key: Node | null, rangeNode: Node, scope: Scope): Pending[] {
    const name = key ? memberName(key) : null;
    if (name === null) {
      // A computed key (`[Symbol.iterator]() {}`) gives no name: treat it as anonymous.
      const parameters = parametersOf(fn);
      addLocals(scope, parameters);
      return [...(key ? [{ node: key, scope }] : []), ...childrenOf(fn, scope, parameters)];
    }

    const inClass = scope.kind === SCOPE_KIND.CLASS && rangeNode.parent?.type === 'class_body';
    const decorators = inClass ? decoratorsBefore(rangeNode) : [];
    const site: DefinitionSite = {
      name,
      kind: inClass ? 'method' : 'function',
      node: fn,
      rangeNode,
    };
    if (!inClass) site.property = true;
    const [first] = decorators;
    if (first) {
      site.startNode = first;
      site.decorators = decorators.map(decoratorText);
    }
    return this.define(site, scope);
  }

  /** Records a definition and returns what to visit inside it. */
  private define(site: DefinitionSite, scope: Scope): Pending[] {
    const { name, node } = site;
    const isClass = site.kind === 'class';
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

    const pending: Pending[] = [];
    const bases: RawReference[] = [];
    let signature: string | undefined;
    if (isClass) {
      const heritage = node.namedChildren.find((child) => child.type === 'class_heritage');
      if (heritage) {
        signature = collapse(heritage.text);
        const base = baseOf(heritage);
        const parts = base ? dottedParts(base) : null;
        if (base && parts) bases.push({ parts, line: base.startPosition.row + 1 });
        // The base expression is evaluated where the class is declared.
        pending.push({ node: heritage, scope });
      }
      for (const child of node.namedChildren) {
        if (child.type === 'decorator') pending.push({ node: child, scope });
      }
    } else {
      const parameters = parametersOf(node);
      const returnType = node.childForFieldName('return_type');
      signature = parameters ? signatureText(parameters) : '()';
      if (parameters?.type === 'identifier') signature = `(${signature})`;
      if (returnType) signature += signatureText(returnType);
      addLocals(inner, parameters);
      // Default values run when the function is called, so their calls are its own.
      if (parameters) pending.push({ node: parameters, scope: inner, binding: true });
    }

    const { rangeNode } = site;
    const startNode = site.startNode ?? rangeNode;
    const def: RawDef = {
      qualifiedName,
      parent: scope.qualifiedName,
      kind: site.kind,
      name,
      range: rangeOf(this.source, rangeNode, startNode),
      hash: hashText(this.source.text.slice(startNode.startIndex, rangeNode.endIndex)),
      bases,
      locals: [],
    };
    if (signature !== undefined) def.signature = signature;
    if (site.decorators && site.decorators.length > 0) def.decorators = site.decorators;
    if (site.property === true) def.property = true;
    this.defs.push(def);
    if (inner.locals) this.localsOfDef.set(def, inner.locals);

    const body = node.childForFieldName('body');
    if (body) pending.push({ node: body, scope: inner });
    return pending;
  }

  private recordCallee(callee: Node, scope: Scope): void {
    const parts: string[] = [];
    // The grammar reads `await f<T>()` as `(await f)<T>()`. An `await` written directly
    // as the callee can only be that, so the call is to what follows it.
    const written =
      callee.type === 'await_expression' ? (callee.namedChildren[0] ?? callee) : callee;
    let current = unwrap(written);
    let receiver: CallReceiver = CALL_RECEIVER.DYNAMIC;

    while (current.type === 'member_expression') {
      const property = current.childForFieldName('property');
      const object = current.childForFieldName('object');
      if (!property || !object) break;
      parts.unshift(property.text);
      current = unwrap(object);
    }
    if (current.type === 'identifier' || current.type === 'this') {
      parts.unshift(current.text);
      receiver = CALL_RECEIVER.NAME;
    } else if (current.type === 'super') {
      receiver = CALL_RECEIVER.SUPER;
      // `super(...)` calls the constructor of the base class.
      if (parts.length === 0) parts.push('constructor');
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

  /** `import d, { a as b } from 'm'`, `import * as ns from 'm'`, `import 'm'`. */
  private recordImport(node: Node): void {
    const module = stringValue(node.childForFieldName('source'));
    if (module === null) return;

    const names: RawImportedName[] = [];
    let alias: string | null = null;
    const clause = node.namedChildren.find((child) => child.type === 'import_clause');
    for (const part of clause?.namedChildren ?? []) {
      if (part.type === 'identifier') {
        names.push({ name: DEFAULT_EXPORT, alias: part.text });
      } else if (part.type === 'namespace_import') {
        alias = part.namedChildren[0]?.text ?? null;
      } else if (part.type === 'named_imports') {
        names.push(...specifierNames(part));
      }
    }
    this.imports.push({
      module,
      level: 0,
      names: names.length > 0 ? names : null,
      wildcard: false,
      alias,
      line: node.startPosition.row + 1,
    });
  }

  /** `export { a as b } from 'm'`, `export * from 'm'`, `export * as ns from 'm'`. */
  private recordReexport(node: Node, source: Node): void {
    const module = stringValue(source);
    if (module === null) return;

    const clause = node.namedChildren.find((child) => child.type === 'export_clause');
    const namespace = node.namedChildren.find((child) => child.type === 'namespace_export');
    const names = clause ? specifierNames(clause) : [];
    this.imports.push({
      module,
      level: 0,
      names: names.length > 0 ? names : null,
      wildcard: !clause && !namespace,
      alias: namespace?.namedChildren[0]?.text ?? null,
      line: node.startPosition.row + 1,
      reexport: true,
    });
  }

  /** `require('m')` and `import('m')` with a literal name also depend on the module. */
  private recordModuleCall(call: Node, callee: Node): void {
    const isRequire = callee.type === 'identifier' && callee.text === 'require';
    if (!isRequire && callee.type !== 'import') return;
    const module = stringValue(call.childForFieldName('arguments')?.namedChildren[0] ?? null);
    if (module === null) return;

    let alias: string | null = null;
    let names: RawImportedName[] | null = null;
    // `const ns = require('m')`, `const { a, b: c } = require('m')` and the same with
    // `await import('m')` bind names.
    const holder = call.parent?.type === 'await_expression' ? call.parent : call;
    const declarator = holder.parent;
    if ((isRequire || holder !== call) && declarator?.type === 'variable_declarator') {
      const target = declarator.childForFieldName('name');
      if (target?.type === 'identifier') alias = target.text;
      else if (target?.type === 'object_pattern') names = patternNames(target);
    }
    this.imports.push({
      module,
      level: 0,
      names,
      wildcard: false,
      alias,
      line: call.startPosition.row + 1,
    });
  }
}

/**
 * `require('m')` or `await import('m')` with a literal module name: the forms whose result
 * is the module itself, so that names taken from it are imports. `import('m')` with no
 * `await` gives a promise, which is an ordinary variable.
 */
function isModuleLoad(value: Node): boolean {
  const awaited = value.type === 'await_expression';
  const call = awaited ? value.namedChildren[0] : value;
  if (call?.type !== 'call_expression') return false;
  const callee = call.childForFieldName('function');
  const loads = awaited
    ? callee?.type === 'import'
    : callee?.type === 'identifier' && callee.text === 'require';
  return (
    loads && stringValue(call.childForFieldName('arguments')?.namedChildren[0] ?? null) !== null
  );
}

function classSite(
  name: string,
  node: Node,
  rangeNode: Node,
  outerDecorators: readonly Node[] = [],
): DefinitionSite {
  const decorators = [
    ...outerDecorators,
    ...node.namedChildren.filter((child) => child.type === 'decorator'),
  ];
  const site: DefinitionSite = { name, kind: 'class', node, rangeNode };
  if (decorators.length > 0) site.decorators = decorators.map(decoratorText);
  return site;
}

/**
 * The children of a node to visit next.
 * @param bound - A child that binds names (a parameter list, a loop variable): it is
 *   visited for its default values and calls only.
 */
function childrenOf(node: Node, scope: Scope, bound: Node | null = null): Pending[] {
  return node.namedChildren.map((child) =>
    bound !== null && child.id === bound.id
      ? { node: child, scope, binding: true }
      : { node: child, scope },
  );
}

/**
 * Visits a node that binds names. An identifier is a new name, not a use; a default value
 * and a decorator are ordinary expressions again.
 */
function visitBinding(node: Node, scope: Scope): Pending[] {
  switch (node.type) {
    case 'identifier':
    case 'shorthand_property_identifier_pattern':
    case 'this':
      return [];
    case 'required_parameter':
    case 'optional_parameter':
    case 'assignment_pattern':
    case 'object_assignment_pattern':
    case 'variable_declarator': {
      const value = node.childForFieldName('value') ?? node.childForFieldName('right');
      return node.namedChildren.map((child) =>
        (value && child.id === value.id) || child.type === 'decorator'
          ? { node: child, scope }
          : { node: child, scope, binding: true },
      );
    }
    case 'pair_pattern': {
      // `{ [key()]: name }`: the key is computed, the value is bound.
      const key = node.childForFieldName('key');
      return node.namedChildren.map((child) =>
        key && child.id === key.id ? { node: child, scope } : { node: child, scope, binding: true },
      );
    }
    default:
      return node.namedChildren.map((child) => ({ node: child, scope, binding: true }));
  }
}

/**
 * What to visit of a call besides its callee's name. The dotted name being called is the
 * call itself; under it, only the expression the chain starts from is visited (`make()`
 * in `make().run()`).
 */
function exceptCalleeName(call: Node, callee: Node | null, scope: Scope): Pending[] {
  const pending: Pending[] = [];
  for (const child of call.namedChildren) {
    if (!callee || child.id !== callee.id) {
      pending.push({ node: child, scope });
      continue;
    }
    const written =
      callee.type === 'await_expression' ? (callee.namedChildren[0] ?? callee) : callee;
    let current = unwrap(written);
    while (current.type === 'member_expression') {
      const object = current.childForFieldName('object');
      if (!object) break;
      current = unwrap(object);
    }
    const named =
      current.type === 'identifier' || current.type === 'this' || current.type === 'super';
    if (!named && current.type !== 'member_expression') pending.push({ node: current, scope });
  }
  return pending;
}

/**
 * Splits `a.b.c` or `this.a` into its parts, or returns null when the expression is not a
 * dotted name.
 */
function refParts(node: Node): string[] | null {
  const current = unwrap(node);
  if (current.type === 'identifier' || current.type === 'this') return [current.text];
  if (current.type !== 'member_expression') return null;
  const object = current.childForFieldName('object');
  const property = current.childForFieldName('property');
  if (!object || !property) return null;
  const head = refParts(object);
  return head ? [...head, property.text] : null;
}

/** Strips parentheses, `!`, `as` and `satisfies` from around an expression. */
function unwrap(node: Node): Node {
  let current = node;
  while (TRANSPARENT.has(current.type)) {
    const inner: Node | undefined =
      current.childForFieldName('expression') ?? current.namedChildren[0];
    if (!inner) break;
    current = inner;
  }
  return current;
}

/** The parameter list of a function, or the single bare parameter of `x => x`. */
function parametersOf(fn: Node): Node | null {
  return fn.childForFieldName('parameters') ?? fn.childForFieldName('parameter');
}

/** The name a class member or object key gives, or null when it is computed. */
function memberName(key: Node): string | null {
  let name: string | null = null;
  if (key.type === 'property_identifier' || key.type === 'private_property_identifier') {
    name = key.text;
  } else if (key.type === 'string') {
    name = stringValue(key);
  }
  return name !== null && PLAIN_NAME.test(name) ? name : null;
}

/** The decorators written just before a class member, in source order. */
function decoratorsBefore(member: Node): Node[] {
  const decorators: Node[] = [];
  for (
    let sibling = member.previousNamedSibling;
    sibling?.type === 'decorator';
    sibling = sibling.previousNamedSibling
  ) {
    decorators.unshift(sibling);
  }
  return decorators;
}

function decoratorText(decorator: Node): string {
  return collapse(decorator.text.replace(/^@\s*/, '')).slice(0, MAX_DECORATOR_LENGTH);
}

/** The expression after `extends`. TypeScript wraps it in a clause; JavaScript does not. */
function baseOf(heritage: Node): Node | null {
  const clause = heritage.namedChildren.find((child) => child.type === 'extends_clause');
  if (clause) return clause.childForFieldName('value') ?? clause.namedChildren[0] ?? null;
  const [first] = heritage.namedChildren;
  return first && first.type !== 'implements_clause' ? first : null;
}

/** Splits `a.b.c` into its parts, or returns null when the expression is not a dotted name. */
function dottedParts(node: Node): string[] | null {
  const current = unwrap(node);
  if (current.type === 'identifier') return [current.text];
  if (current.type !== 'member_expression') return null;
  const object = current.childForFieldName('object');
  const property = current.childForFieldName('property');
  if (!object || !property) return null;
  const head = dottedParts(object);
  return head ? [...head, property.text] : null;
}

/** `<Panel>` and `<Tabs.Item>` are components; `<div>` is an element. */
function isComponentName(name: Node): boolean {
  if (name.type === 'member_expression') return true;
  return name.type === 'identifier' && /^[A-Z_$]/.test(name.text);
}

/** The content of a string literal with no interpolation, or null. */
function stringValue(node: Node | null): string | null {
  if (!node || (node.type !== 'string' && node.type !== 'template_string')) return null;
  if (node.namedChildren.some((child) => child.type === 'template_substitution')) return null;
  return node.text.slice(1, -1);
}

/** `{ a, b as c }` in an import or export clause. */
function specifierNames(clause: Node): RawImportedName[] {
  const names: RawImportedName[] = [];
  for (const specifier of clause.namedChildren) {
    const name = specifier.childForFieldName('name')?.text;
    if (name !== undefined) {
      names.push({ name, alias: specifier.childForFieldName('alias')?.text ?? null });
    }
  }
  return names;
}

/** `{ a, b: c }` on the left of `= require('m')`. */
function patternNames(pattern: Node): RawImportedName[] {
  const names: RawImportedName[] = [];
  for (const child of pattern.namedChildren) {
    if (child.type === 'shorthand_property_identifier_pattern') {
      names.push({ name: child.text, alias: null });
    } else if (child.type === 'pair_pattern') {
      const key = child.childForFieldName('key');
      const value = child.childForFieldName('value');
      if (key && value?.type === 'identifier') names.push({ name: key.text, alias: value.text });
    }
  }
  return names;
}

/** Adds every name a parameter list, a declaration target or a pattern binds. */
function addLocals(scope: Scope, target: Node | null): void {
  if (!scope.locals || !target) return;
  const stack: Node[] = [target];
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    switch (node.type) {
      case 'identifier':
      case 'shorthand_property_identifier_pattern':
        scope.locals.add(node.text);
        break;
      case 'required_parameter':
      case 'optional_parameter': {
        const pattern = node.childForFieldName('pattern');
        if (pattern) stack.push(pattern);
        break;
      }
      case 'assignment_pattern':
      case 'object_assignment_pattern': {
        const left = node.childForFieldName('left');
        if (left) stack.push(left);
        break;
      }
      case 'pair_pattern': {
        const value = node.childForFieldName('value');
        if (value) stack.push(value);
        break;
      }
      case 'variable_declarator': {
        const name = node.childForFieldName('name');
        if (name) stack.push(name);
        break;
      }
      case 'formal_parameters':
      case 'object_pattern':
      case 'array_pattern':
      case 'rest_pattern':
      case 'lexical_declaration':
      case 'variable_declaration':
        stack.push(...node.namedChildren);
        break;
      default:
        // Member targets, type annotations and default values bind no local name.
        break;
    }
  }
}
