// Checks where the edges of a FlowCode graph point, using the TypeScript type checker as
// the reference.
//
//   node check_edges_with_tsc.mjs <graph.json> <project folder> [--list]
//
// compare_with_tsc.mjs checks what one file says on its own. This script checks the
// cross-file pass. It builds a TypeScript program for every tsconfig.json in the project
// and asks the checker three questions:
//
//   imports   which file does this import statement resolve to?
//   calls     which declaration does this call, `new` or JSX element resolve to?
//   inherits  which class does this `extends` resolve to?
//
// and compares the answers with the graph's edges.
//
// Reading the result:
//   - "agree"        the checker's target is the edge's target.
//   - "contradicted" the checker resolved the call sites on the edge's lines, and none of
//                    them goes to the edge's target. This is a wrong edge.
//   - "consistent"   the call goes through an interface or a type, so the checker names a
//                    member of that type and no implementation. The edge's target is a
//                    method of a class or object literal whose type is assignable to
//                    the receiver's type: it is an implementation the call can reach.
//   - "inconsistent" the same situation, and the target's owner is not assignable.
//   - "unverifiable" the checker has no declaration at all (the callee is typed `any`).
//   - "missed"       the checker found a project target and the graph has no such edge.
//
// A build output folder maps back to source: packages/x/dist/a.d.ts is packages/x/src/a.ts.
// Exit code 1 when an exact edge is contradicted or an import disagrees. `--list` prints
// every contradicted and missed case instead of a sample.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

import { ts, unwrap, walk } from './lib/ts-walk.mjs';

const args = process.argv.slice(2);
const listAll = args.includes('--list');
const [graphPath, projectArg] = args.filter((arg) => !arg.startsWith('--'));
if (!graphPath || !projectArg) {
  console.error('usage: node check_edges_with_tsc.mjs <graph.json> <project folder> [--list]');
  process.exit(2);
}
const projectRoot = resolve(projectArg);
const graph = JSON.parse(readFileSync(graphPath, 'utf8'));

// ── The graph ───────────────────────────────────────────────────────────────────────
const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
const fileIdByPath = new Map();
for (const node of graph.nodes) {
  if (node.kind === 'file' && (node.language === 'typescript' || node.language === 'javascript')) {
    fileIdByPath.set(node.path, node.id);
  }
}
/** `${source}\u0000${line}` to the edges of one kind that have that line. */
const edgesAt = { calls: new Map(), imports: new Map(), inherits: new Map() };
for (const edge of graph.edges) {
  const index = edgesAt[edge.kind];
  if (!index) continue;
  for (const line of edge.lines) {
    const key = `${edge.source}\u0000${line}`;
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(edge);
  }
}
const externalAt = new Set(
  graph.externalImports.map((item) => `${item.source}\u0000${item.line}\u0000${item.module}`),
);

// ── Paths ───────────────────────────────────────────────────────────────────────────
const toPosix = (path) => path.replace(/\\/g, '/');
const BUILD_FOLDER = /\/(dist|lib|build|out)\//;

/** Maps a file the compiler names to an indexed project file, or null. */
function projectPath(fileName) {
  let path = toPosix(relative(projectRoot, ts.sys.realpath?.(fileName) ?? fileName));
  if (path.startsWith('..') || path.includes('node_modules/')) return null;
  if (fileIdByPath.has(path)) return path;
  // Build output: the declaration file of a source file one folder over.
  const stem = path
    .replace(BUILD_FOLDER, '/src/')
    .replace(/\.d\.([cm]?ts)$/, '.$1')
    .replace(/\.[cm]?[jt]sx?$/, '');
  for (const extension of ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs']) {
    if (fileIdByPath.has(stem + extension)) return stem + extension;
  }
  return null;
}

// ── Programs: one per tsconfig.json that has files of its own ────────────────────────
function findConfigs() {
  const dirs = new Set(['']);
  for (const path of fileIdByPath.keys()) {
    for (let dir = dirname(path); dir !== '.' && !dirs.has(dir); dir = dirname(dir))
      dirs.add(toPosix(dir));
  }
  return [...dirs]
    .sort()
    .map((dir) => join(projectRoot, dir, 'tsconfig.json'))
    .filter(existsSync);
}

const programs = [];
const covered = new Set();
for (const configPath of findConfigs()) {
  const parsed = ts.getParsedCommandLineOfConfigFile(
    configPath,
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: () => undefined,
    },
  );
  if (!parsed || parsed.fileNames.length === 0) continue;
  const program = ts.createProgram({
    rootNames: parsed.fileNames,
    options: { ...parsed.options, noEmit: true },
  });
  // Creating the checker binds every file, which is what gives the nodes their parents.
  program.getTypeChecker();
  const own = [];
  for (const source of program.getSourceFiles()) {
    const path = projectPath(source.fileName);
    // A file belongs to the first program that lists it as a root.
    if (path === null || covered.has(path) || source.isDeclarationFile) continue;
    if (!parsed.fileNames.some((name) => resolve(name) === resolve(source.fileName))) continue;
    covered.add(path);
    own.push({ source, path });
  }
  programs.push({
    program,
    options: parsed.options,
    own,
    config: toPosix(relative(projectRoot, configPath)),
  });
}

// ── From a declaration the checker gives to a node of the graph ──────────────────────
/** Function and class nodes of project source files, to the ID of their definition. */
const defOfNode = new Map();
/** The other way round, with the program the node belongs to. */
const nodeOfDef = new Map();
for (const entry of programs) {
  for (const { source, path } of entry.own) {
    walk(source, {
      onDef: (node, qualifiedName) => {
        const id = `${fileIdByPath.get(path)}::${qualifiedName}`;
        defOfNode.set(node, id);
        nodeOfDef.set(id, { node, program: entry.program });
      },
    });
  }
}

/**
 * For a method call through a type (`service.run()` where `service` is an interface):
 * whether the class or object literal that holds the edge's target could be the receiver.
 * @returns true, false, or null when the two are in different programs or have no owner.
 */
function ownerFitsReceiver(program, checker, node, edge) {
  const callee = unwrap(node.expression ?? node.tagName);
  const target = nodeOfDef.get(edge.target);
  if (!callee || !ts.isPropertyAccessExpression(callee) || !target || target.program !== program)
    return null;
  let owner = target.node.parent;
  // A function value sits in a property or a class field; its owner is one level up.
  if (owner && (ts.isPropertyAssignment(owner) || ts.isPropertyDeclaration(owner)))
    owner = owner.parent;
  if (!owner) return null;
  let ownerType;
  if (ts.isObjectLiteralExpression(owner)) ownerType = checker.getTypeAtLocation(owner);
  else if (ts.isClassLike(owner)) {
    const symbol = owner.name ? checker.getSymbolAtLocation(owner.name) : undefined;
    ownerType = symbol ? checker.getDeclaredTypeOfSymbol(symbol) : undefined;
  }
  const receiverType = checker.getTypeAtLocation(callee.expression);
  if (!ownerType || receiverType.flags & ts.TypeFlags.Any) return null;
  return checker.isTypeAssignableTo(ownerType, checker.getNonNullableType(receiverType));
}

/** A constructor and its class are one target: `new C()` and `super()` mean the class. */
function classOf(id) {
  return id.endsWith('.constructor') && nodeById.get(id)?.kind === 'method'
    ? id.slice(0, -'.constructor'.length)
    : id;
}

/** The qualified name a declaration has in a declaration file: `Class.method`, `name`. */
function declaredName(declaration) {
  const parts = [];
  for (let node = declaration; node && !ts.isSourceFile(node); node = node.parent) {
    if (ts.isConstructorDeclaration(node)) parts.unshift('constructor');
    else if (
      (ts.isFunctionDeclaration(node) ||
        ts.isClassDeclaration(node) ||
        ts.isMethodDeclaration(node) ||
        ts.isMethodSignature(node) ||
        ts.isVariableDeclaration(node) ||
        ts.isPropertyDeclaration(node) ||
        ts.isGetAccessorDeclaration(node) ||
        ts.isSetAccessorDeclaration(node)) &&
      node.name &&
      (ts.isIdentifier(node.name) || ts.isPrivateIdentifier(node.name))
    ) {
      parts.unshift(node.name.text);
    } else if (ts.isInterfaceDeclaration(node) || ts.isTypeLiteralNode(node)) {
      return null; // a member of a type, not a definition
    }
  }
  return parts.length > 0 ? parts.join('.') : null;
}

/** The graph node a declaration stands for, or null when it is not a project definition. */
function targetOf(declaration) {
  if (!declaration) return null;
  const direct = defOfNode.get(declaration);
  if (direct) return classOf(direct);
  // `const f = () => {}`, `class C { f = () => {} }`, `{ f: () => {} }`.
  if (
    (ts.isVariableDeclaration(declaration) ||
      ts.isPropertyDeclaration(declaration) ||
      ts.isPropertyAssignment(declaration)) &&
    declaration.initializer
  ) {
    const viaValue = defOfNode.get(unwrap(declaration.initializer));
    if (viaValue) return classOf(viaValue);
  }
  const source = declaration.getSourceFile();
  if (!source.isDeclarationFile) return null;
  const path = projectPath(source.fileName);
  const name = declaredName(declaration);
  if (path === null || name === null) return null;
  const id = `${fileIdByPath.get(path)}::${name}`;
  return nodeById.has(id) ? classOf(id) : null;
}

function resolveSymbol(checker, node) {
  let symbol = checker.getSymbolAtLocation(node);
  if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
  return symbol;
}

/** The project definition a call site resolves to, according to the checker. */
function callTarget(checker, node) {
  let callee;
  if (ts.isCallExpression(node) || ts.isNewExpression(node) || ts.isDecorator(node))
    callee = node.expression;
  else callee = node.tagName;

  if (!ts.isDecorator(node)) {
    const declaration = checker.getResolvedSignature(node)?.declaration;
    const target = targetOf(declaration);
    if (target) return target;
  }
  // No signature (the value is `any`, or it is a class with no constructor written).
  let name = unwrap(callee);
  if (name && ts.isPropertyAccessExpression(name)) name = name.name;
  if (!name) return null;
  const symbol = resolveSymbol(checker, name);
  for (const declaration of symbol?.declarations ?? []) {
    const target = targetOf(declaration);
    if (target) return target;
  }
  return null;
}

/** The name a call site uses for what it calls, or null when it has none (`super()`, `f()()`). */
function calleeName(node) {
  const callee = unwrap(
    ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)
      ? node.tagName
      : node.expression,
  );
  if (!callee) return null;
  if (ts.isIdentifier(callee)) return callee.text;
  if (ts.isPropertyAccessExpression(callee)) return callee.name.text;
  return null;
}

/**
 * Whether an edge could be the edge of this call site. Several calls can share a line, so
 * an edge is only judged by a call that names its target (or, for `new`, its class).
 */
function couldBe(edge, node, name) {
  if (name === null) return true;
  const label = nodeById.get(edge.target)?.label;
  if (label === name) return true;
  // `new C()` and `<C />` reach the class through its constructor.
  return label === 'constructor' && nodeById.get(classOf(edge.target))?.label === name;
}

/** The line the graph files a call site under: where the callee's name ends. */
function callLine(source, node) {
  const callee =
    ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)
      ? node.tagName
      : node.expression;
  return source.getLineAndCharacterOfPosition(callee.getEnd()).line + 1;
}

// ── Compare ─────────────────────────────────────────────────────────────────────────
const stats = {
  imports: { agree: 0, disagree: 0, outsideBoth: 0 },
  callSites: { resolvedByChecker: 0, agreeExact: 0, agreeHeuristic: 0, missed: 0 },
  inherits: { agree: 0, disagree: 0, missed: 0 },
};
const cases = { imports: [], missed: [], inherits: [] };
/** Edge ID to what the checker said about the call sites on its lines. */
const verdicts = new Map();
const RANK = { unverifiable: 0, inconsistent: 1, contradicted: 2, consistent: 3, agree: 4 };
const note = (edge, verdict) => {
  const current = verdicts.get(edge.id);
  if (current === undefined || RANK[verdict] > RANK[current]) verdicts.set(edge.id, verdict);
};

for (const { program, options, own } of programs) {
  const checker = program.getTypeChecker();
  const host = ts.createCompilerHost(options);

  for (const { source, path } of own) {
    const fileId = fileIdByPath.get(path);
    const lineOf = (pos) => source.getLineAndCharacterOfPosition(pos).line + 1;

    const seen = walk(source, {
      onCall(node, scope) {
        const sourceId = scope === null ? fileId : `${fileId}::${scope}`;
        const name = calleeName(node);
        const ours = (edgesAt.calls.get(`${sourceId}\u0000${callLine(source, node)}`) ?? []).filter(
          (edge) => couldBe(edge, node, name),
        );
        const target = callTarget(checker, node);
        if (target === null) {
          for (const edge of ours) {
            const fits = ownerFitsReceiver(program, checker, node, edge);
            note(edge, fits === null ? 'unverifiable' : fits ? 'consistent' : 'inconsistent');
          }
          return;
        }
        stats.callSites.resolvedByChecker += 1;
        const match = ours.find((edge) => classOf(edge.target) === target);
        if (match) {
          note(match, 'agree');
          if (match.confidence === 'exact') stats.callSites.agreeExact += 1;
          else stats.callSites.agreeHeuristic += 1;
        } else {
          stats.callSites.missed += 1;
          cases.missed.push(`${path}:${callLine(source, node)}  ${sourceId}  ->  ${target}`);
        }
        for (const edge of ours) if (edge !== match) note(edge, 'contradicted');
      },
      onDef(node, qualifiedName, kind) {
        if (kind !== 'class') return;
        const classId = `${fileId}::${qualifiedName}`;
        for (const clause of node.heritageClauses ?? []) {
          if (clause.token !== ts.SyntaxKind.ExtendsKeyword) continue;
          const [base] = clause.types;
          if (!base) continue;
          const symbol = resolveSymbol(
            checker,
            ts.isPropertyAccessExpression(base.expression) ? base.expression.name : base.expression,
          );
          const target = (symbol?.declarations ?? []).map(targetOf).find(Boolean) ?? null;
          const ours =
            edgesAt.inherits.get(`${classId}\u0000${lineOf(base.getStart(source))}`) ?? [];
          if (target === null) continue;
          if (ours.some((edge) => edge.target === target)) stats.inherits.agree += 1;
          else if (ours.length > 0) {
            stats.inherits.disagree += 1;
            cases.inherits.push(
              `${path}  ${classId} extends ${target}, graph has ${ours.map((edge) => edge.target).join(', ')}`,
            );
          } else {
            stats.inherits.missed += 1;
            cases.inherits.push(`${path}  ${classId} extends ${target}, graph has no edge`);
          }
        }
      },
    });

    for (const statement of seen.imports) {
      const resolved = ts.resolveModuleName(
        statement.module,
        source.fileName,
        options,
        host,
      ).resolvedModule;
      const expected = resolved ? projectPath(resolved.resolvedFileName) : null;
      const ours = (edgesAt.imports.get(`${fileId}\u0000${statement.line}`) ?? []).map(
        (edge) => nodeById.get(edge.target)?.path,
      );
      const external = externalAt.has(`${fileId}\u0000${statement.line}\u0000${statement.module}`);
      if (expected === null) {
        if (external) stats.imports.outsideBoth += 1;
        else if (resolved) {
          // The compiler found a file that is not indexed (a type declaration, an asset).
          stats.imports.outsideBoth += 1;
        } else if (ours.length > 0) {
          stats.imports.disagree += 1;
          cases.imports.push(
            `${path}:${statement.line}  "${statement.module}": TypeScript cannot resolve it, graph has ${ours.join(', ')}`,
          );
        } else stats.imports.outsideBoth += 1;
      } else if (expected === path || ours.includes(expected)) stats.imports.agree += 1;
      else {
        stats.imports.disagree += 1;
        cases.imports.push(
          `${path}:${statement.line}  "${statement.module}": TypeScript says ${expected}, graph has ${external ? 'external' : ours.join(', ') || 'nothing'}`,
        );
      }
    }
  }
}

// ── Report ──────────────────────────────────────────────────────────────────────────
const blank = () => ({
  agree: 0,
  consistent: 0,
  inconsistent: 0,
  contradicted: 0,
  unverifiable: 0,
  unseen: 0,
});
const tally = { exact: blank(), heuristic: blank() };
const contradicted = { exact: [], heuristic: [] };
for (const edge of graph.edges) {
  if (edge.kind !== 'calls') continue;
  const sourcePath = nodeById.get(edge.source)?.path;
  if (!sourcePath || !fileIdByPath.has(sourcePath)) continue;
  // An edge from a file no tsconfig covers was never looked at.
  const verdict = covered.has(sourcePath) ? (verdicts.get(edge.id) ?? 'unverifiable') : 'unseen';
  tally[edge.confidence][verdict] += 1;
  if (verdict === 'contradicted' || verdict === 'inconsistent')
    contradicted[edge.confidence].push(
      `${edge.source}  ->  ${edge.target}  (L${edge.lines.join(',')})`,
    );
}

const sample = (list) => (listAll ? list : list.slice(0, 15));
const print = (title, list) => {
  if (list.length === 0) return;
  console.log(`\n${title} (${list.length}${listAll || list.length <= 15 ? '' : ', first 15'}):`);
  for (const line of sample(list)) console.log(`  ${line}`);
};
const share = (part, whole) => (whole === 0 ? 'n/a' : `${((100 * part) / whole).toFixed(1)}%`);

console.log(`Programs: ${programs.length} (${programs.map((p) => p.config).join(', ')})`);
console.log(
  `Files checked: ${covered.size} of ${fileIdByPath.size} indexed JS/TS files (the rest are in no tsconfig)`,
);
console.log('');
console.log(
  `Imports:   ${stats.imports.agree} resolve to the same project file, ${stats.imports.disagree} differ, ${stats.imports.outsideBoth} leave the project in both`,
);
console.log(
  `Inherits:  ${stats.inherits.agree} agree, ${stats.inherits.disagree} differ, ${stats.inherits.missed} missed`,
);
console.log('');
for (const confidence of ['exact', 'heuristic']) {
  const t = tally[confidence];
  const right = t.agree + t.consistent;
  const wrong = t.contradicted + t.inconsistent;
  console.log(`Call edges, ${confidence}: ${right + wrong + t.unverifiable + t.unseen}`);
  console.log(
    `  same declaration ${t.agree}, consistent with the types ${t.consistent}, ` +
      `contradicted ${t.contradicted}, inconsistent with the types ${t.inconsistent}`,
  );
  console.log(`  unverifiable ${t.unverifiable}, in files of no tsconfig ${t.unseen}`);
  console.log(
    `  precision among the judged: ${share(right, right + wrong)} (${right} of ${right + wrong})`,
  );
}
const s = stats.callSites;
console.log('');
console.log(`Call sites the checker resolves to a project definition: ${s.resolvedByChecker}`);
console.log(
  `  with the same edge in the graph: ${s.agreeExact + s.agreeHeuristic} (${s.agreeExact} exact, ${s.agreeHeuristic} heuristic)`,
);
console.log(`  with no such edge (missed):      ${s.missed}`);
console.log(`  recall: ${share(s.agreeExact + s.agreeHeuristic, s.resolvedByChecker)}`);

print('Imports that differ', cases.imports);
print('Inherits that differ', cases.inherits);
print('Exact call edges the checker contradicts', contradicted.exact);
print('Heuristic call edges the checker contradicts', contradicted.heuristic);
print('Call sites the graph has no edge for', cases.missed);

process.exit(
  contradicted.exact.length > 0 || stats.imports.disagree > 0 || stats.inherits.disagree > 0
    ? 1
    : 0,
);
