// The definition and call-site rules of the JavaScript/TypeScript indexer, written a second
// time against the TypeScript compiler's syntax tree. Both checker scripts walk files with
// this, so that "the same definition" and "the same call site" mean one thing.
//
// A definition is: a function or class declaration; a variable whose value is a function
// or a class; a method, accessor or constructor with a body; a class field or an object
// literal property whose value is a function; and, of kind `variable`, a name declared by
// a statement of the module itself whose value is none of those and is not a loaded
// module. A call site is: a call, a `new`, a JSX element whose tag is a component, and a
// decorator written without parentheses. A call belongs to the innermost enclosing
// definition, to the module-level variable whose value it is written in, or to the file.

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
/** @type {import('typescript')} */
export const ts = require('typescript');

const PLAIN_NAME = /^[#A-Za-z_$][\w$]*$/;

export const SCRIPT_KIND = {
  js: ts.ScriptKind.JS,
  jsx: ts.ScriptKind.JSX,
  mjs: ts.ScriptKind.JS,
  cjs: ts.ScriptKind.JS,
  ts: ts.ScriptKind.TS,
  tsx: ts.ScriptKind.TSX,
  mts: ts.ScriptKind.TS,
  cts: ts.ScriptKind.TS,
};

/** Parses a file with the TypeScript parser alone: no program, no type checking. */
export function parse(path, text) {
  const extension = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  return ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, SCRIPT_KIND[extension]);
}

export function unwrap(node) {
  let current = node;
  while (
    current &&
    (ts.isParenthesizedExpression(current) ||
      ts.isNonNullExpression(current) ||
      ts.isAsExpression(current) ||
      ts.isSatisfiesExpression(current) ||
      ts.isTypeAssertionExpression(current))
  ) {
    current = current.expression;
  }
  return current;
}

/** `require('m')` or `await import('m')` with a literal name: the name it gives is an import. */
function isModuleLoad(value) {
  if (!value) return false;
  const awaited = ts.isAwaitExpression(value);
  const call = awaited ? value.expression : value;
  if (!call || !ts.isCallExpression(call)) return false;
  const [argument] = call.arguments;
  if (!argument || !ts.isStringLiteralLike(argument)) return false;
  return awaited
    ? call.expression.kind === ts.SyntaxKind.ImportKeyword
    : ts.isIdentifier(call.expression) && call.expression.text === 'require';
}

const isFunctionValue = (node) =>
  !!node && (ts.isArrowFunction(node) || ts.isFunctionExpression(node));

function memberName(name) {
  if (!name) return null;
  let text = null;
  if (ts.isIdentifier(name) || ts.isPrivateIdentifier(name)) text = name.text;
  else if (ts.isStringLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name)) text = name.text;
  return text !== null && PLAIN_NAME.test(text) ? text : null;
}

function isComponentTag(tag) {
  if (ts.isPropertyAccessExpression(tag)) return true;
  return ts.isIdentifier(tag) && /^[A-Z_$]/.test(tag.text);
}

function hasModifier(node, kind) {
  return (ts.getModifiers(node) ?? []).some((modifier) => modifier.kind === kind);
}

/**
 * Walks one parsed file.
 * @param source - The `ts.SourceFile`, parsed with parent pointers.
 * @param hooks - Optional callbacks: `onCall(node, scopeName)` for every call site and
 *   `onDef(node, qualifiedName, kind)` for every definition, with the function or class node.
 * @returns The definitions, the number of call sites per scope, and the import statements.
 */
export function walk(source, hooks = {}) {
  const lineOf = (pos) => source.getLineAndCharacterOfPosition(pos).line + 1;
  const defs = [];
  const callsByScope = new Map();
  const imports = [];

  const addCall = (scope, node) => {
    callsByScope.set(scope, (callsByScope.get(scope) ?? 0) + 1);
    hooks.onCall?.(node, scope);
  };
  // `name` qualifies the definitions written in a scope; `owner` is what its calls belong
  // to. They differ only in the value of a module-level variable.
  const moduleScope = { name: null, owner: null, isClass: false, counters: new Map() };
  const variableScopes = new Map();

  function define(name, kind, rangeNode, scope, node) {
    const seen = (scope.counters.get(name) ?? 0) + 1;
    scope.counters.set(name, seen);
    const segment = seen === 1 ? name : `${name}~${seen}`;
    const qualifiedName = scope.name === null ? segment : `${scope.name}.${segment}`;
    defs.push({
      kind,
      qualifiedName,
      startLine: lineOf(rangeNode.getStart(source)),
      endLine: lineOf(rangeNode.getEnd()),
    });
    hooks.onDef?.(node, qualifiedName, kind);
    return {
      name: qualifiedName,
      owner: qualifiedName,
      isClass: kind === 'class',
      counters: new Map(),
    };
  }

  /** Walks a class: heritage and class decorators belong outside, members inside. */
  function visitClass(node, name, rangeNode, scope) {
    for (const decorator of ts.getDecorators(node) ?? []) visit(decorator, scope);
    for (const clause of node.heritageClauses ?? []) {
      if (clause.token === ts.SyntaxKind.ExtendsKeyword) {
        for (const type of clause.types) visit(type.expression, scope);
      }
    }
    const inner = define(name, 'class', rangeNode, scope, node);
    for (const member of node.members) visit(member, inner);
  }

  function visitFunction(node, name, kind, rangeNode, scope) {
    const inner = define(name, kind, rangeNode, scope, node);
    for (const parameter of node.parameters ?? []) visit(parameter, inner);
    if (node.body) visit(node.body, inner);
  }

  function visit(node, scope) {
    if (!node) return;
    // Type-level syntax holds no call and no definition.
    if (ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
      return;
    }
    if (hasModifier(node, ts.SyntaxKind.DeclareKeyword)) return;

    if (ts.isImportDeclaration(node)) {
      if (ts.isStringLiteralLike(node.moduleSpecifier)) {
        imports.push({
          line: lineOf(node.getStart(source)),
          module: node.moduleSpecifier.text,
          node,
        });
      }
      return;
    }
    if (ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
        imports.push({
          line: lineOf(node.getStart(source)),
          module: node.moduleSpecifier.text,
          node,
        });
      }
      return;
    }

    if (ts.isFunctionDeclaration(node)) {
      if (!node.body) return; // an overload signature
      const name =
        node.name?.text ?? (hasModifier(node, ts.SyntaxKind.DefaultKeyword) ? 'default' : null);
      if (name !== null) return visitFunction(node, name, 'function', node, scope);
    }
    if (ts.isClassDeclaration(node)) {
      const name =
        node.name?.text ?? (hasModifier(node, ts.SyntaxKind.DefaultKeyword) ? 'default' : null);
      if (name !== null) return visitClass(node, name, node, scope);
    }
    if (ts.isVariableStatement(node)) {
      const declarations = node.declarationList.declarations;
      for (const declaration of declarations) {
        visitDeclarator(declaration, declarations.length === 1 ? node : declaration, scope);
      }
      return;
    }
    if (ts.isVariableDeclarationList(node)) {
      // In a `for` head: there is no statement around the list.
      for (const declaration of node.declarations) {
        visitDeclarator(declaration, node.declarations.length === 1 ? node : declaration, scope);
      }
      return;
    }
    if (ts.isExportAssignment(node) && !node.isExportEquals) {
      const value = node.expression;
      if (isFunctionValue(value)) {
        return visitFunction(value, value.name?.text ?? 'default', 'function', node, scope);
      }
      if (ts.isClassExpression(value)) {
        return visitClass(value, value.name?.text ?? 'default', node, scope);
      }
    }

    // Members of a class, and functions on an object literal.
    const inClassBody = scope.isClass && node.parent && ts.isClassLike(node.parent);
    if (
      ts.isMethodDeclaration(node) ||
      ts.isGetAccessorDeclaration(node) ||
      ts.isSetAccessorDeclaration(node) ||
      ts.isConstructorDeclaration(node)
    ) {
      if (!node.body) return; // an overload or an abstract method
      const name = ts.isConstructorDeclaration(node) ? 'constructor' : memberName(node.name);
      for (const decorator of ts.getDecorators(node) ?? []) visit(decorator, scope);
      if (name !== null) {
        return visitFunction(node, name, inClassBody ? 'method' : 'function', node, scope);
      }
      if (node.name) visit(node.name, scope);
      for (const parameter of node.parameters) visit(parameter, scope);
      return visit(node.body, scope);
    }
    if (ts.isPropertyDeclaration(node) && isFunctionValue(node.initializer)) {
      const name = memberName(node.name);
      for (const decorator of ts.getDecorators(node) ?? []) visit(decorator, scope);
      if (name !== null) return visitFunction(node.initializer, name, 'method', node, scope);
    }
    if (
      ts.isPropertyAssignment(node) &&
      isFunctionValue(node.initializer) &&
      ts.isObjectLiteralExpression(node.parent)
    ) {
      const name = memberName(node.name);
      if (name !== null) return visitFunction(node.initializer, name, 'function', node, scope);
    }

    // Call sites.
    if (ts.isCallExpression(node)) {
      addCall(scope.owner, node);
      const callee = node.expression;
      const [argument] = node.arguments;
      const literal = argument && ts.isStringLiteralLike(argument) ? argument.text : null;
      const isRequire = ts.isIdentifier(callee) && callee.text === 'require';
      if (literal !== null && (isRequire || callee.kind === ts.SyntaxKind.ImportKeyword)) {
        imports.push({ line: lineOf(node.getStart(source)), module: literal, node });
      }
    } else if (ts.isNewExpression(node)) {
      addCall(scope.owner, node);
    } else if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      if (isComponentTag(node.tagName)) addCall(scope.owner, node);
    } else if (ts.isDecorator(node)) {
      if (!ts.isCallExpression(node.expression)) addCall(scope.owner, node);
    }

    ts.forEachChild(node, (child) => visit(child, scope));
  }

  function visitDeclarator(declaration, rangeNode, scope) {
    const value = unwrap(declaration.initializer);
    if (ts.isIdentifier(declaration.name) && isFunctionValue(value)) {
      return visitFunction(value, declaration.name.text, 'function', rangeNode, scope);
    }
    if (ts.isIdentifier(declaration.name) && value && ts.isClassExpression(value)) {
      return visitClass(value, declaration.name.text, rangeNode, scope);
    }
    visit(declaration.name, scope);
    let valueScope = scope;
    const statement = ts.isVariableStatement(rangeNode) ? rangeNode : declaration.parent?.parent;
    const ofModule =
      scope === moduleScope && statement && ts.isVariableStatement(statement) &&
      ts.isSourceFile(statement.parent);
    if (ofModule && ts.isIdentifier(declaration.name) && !isModuleLoad(value)) {
      const name = declaration.name.text;
      if (!variableScopes.has(name)) {
        variableScopes.set(name, {
          name: null,
          owner: name,
          isClass: false,
          counters: moduleScope.counters,
        });
        defs.push({
          kind: 'variable',
          qualifiedName: name,
          startLine: lineOf(rangeNode.getStart(source)),
          endLine: lineOf(rangeNode.getEnd()),
        });
      }
      valueScope = variableScopes.get(name);
    }
    if (declaration.initializer) visit(declaration.initializer, valueScope);
  }

  ts.forEachChild(source, (child) => visit(child, moduleScope));
  // A name that is also a function or a class of the module is that definition: the
  // variable makes no second block and the calls in its value stay with the file.
  for (const name of variableScopes.keys()) {
    if (!moduleScope.counters.has(name)) continue;
    const index = defs.findIndex((def) => def.kind === 'variable' && def.qualifiedName === name);
    if (index !== -1) defs.splice(index, 1);
    const moved = callsByScope.get(name) ?? 0;
    if (moved > 0) {
      callsByScope.set(null, (callsByScope.get(null) ?? 0) + moved);
      callsByScope.delete(name);
    }
  }
  return { defs, callsByScope, imports };
}
