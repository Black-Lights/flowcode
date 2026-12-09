import { resolvePackageDependencies, topologicalSort } from '@flowcode/graph-engine';
import type { FlowEdge, FlowGraph, FlowNode, Parameter } from '@flowcode/types';

import { resolveImports } from './imports';
import { escapeKeyword, extractBaseName, generateVariableName } from './naming';

// ============================================================
//  Public Types
// ============================================================

/**
 * Maps a node ID to the line range it occupies in the generated code.
 * Used for canvas ↔ code bidirectional sync.
 */
export interface BlockMapping {
  readonly nodeId: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly variableName: string;
}

/** Describes a location where AI glue code is needed (type mismatch). */
export interface GlueCodeSlot {
  readonly line: number;
  readonly sourceNodeId: string;
  readonly targetNodeId: string;
  readonly message: string;
}

/**
 * The result of transpiling a FlowGraph into Python.
 */
export interface TranspileResult {
  /** The complete Python source code. */
  readonly code: string;
  /** Maps each node to its line range in the generated code. */
  readonly blockMappings: BlockMapping[];
  /** List of pip packages required to run the code. */
  readonly requirements: string[];
  /** Lines where AI glue code is needed (type mismatch markers). */
  readonly glueCodeSlots: GlueCodeSlot[];
}

// ============================================================
//  Alias Map (duplicated from imports.ts intentionally — internal)
// ============================================================

const ALIASES: Record<string, string> = {
  pandas: 'pd',
  numpy: 'np',
  matplotlib: 'plt',
  'matplotlib.pyplot': 'plt',
  seaborn: 'sns',
  tensorflow: 'tf',
  'plotly.express': 'px',
} as const;

// ============================================================
//  Public API
// ============================================================

/**
 * Transpiles a FlowGraph into executable Python code.
 *
 * Algorithm:
 *   1. Handle empty graph edge case
 *   2. Sort nodes topologically (source → sink) — throws if cycles exist
 *   3. Assign variable names using naming strategy
 *   4. Build edge lookup: targetNodeId+targetHandle → source variable name
 *   5. Generate import block using import resolver
 *   6. For each node in order:
 *      a. Look up incoming edges → determine input variable names
 *      b. Generate the Python statement for this node's operation
 *      c. Track the line range for block mapping
 *   7. Assemble: header + imports + blank line + node code blocks
 *   8. Return code + blockMappings + requirements + glue code slots
 *
 * @param graph The complete FlowGraph to transpile.
 * @returns TranspileResult with code, mappings, and metadata.
 * @throws GraphValidationError if the graph has cycles or is invalid.
 */
export const transpileGraph = (graph: FlowGraph): TranspileResult => {
  if (graph.nodes.length === 0) {
    return {
      code: '# Empty pipeline\n',
      blockMappings: [],
      requirements: [],
      glueCodeSlots: [],
    };
  }

  // 1. Sort topologically — throws GraphValidationError if cycles exist
  const sortedNodes = topologicalSort(graph.nodes, graph.edges);

  // 2. Assign variable names
  const variableNames = assignVariableNames(sortedNodes);

  // 3. Build edge lookup: targetNodeId → (portId → source variable name)
  const edgeLookup = buildEdgeLookup(graph.edges, variableNames);

  // 4. Generate imports
  const importBlock = resolveImports(sortedNodes);

  // 5. Generate header
  const header = generateHeader(graph.name);

  // 6. Generate code per node
  const blockMappings: BlockMapping[] = [];
  const glueCodeSlots: GlueCodeSlot[] = [];
  const codeLines: string[] = [];

  // Calculate initial line offset: header + blank line + imports + blank lines
  const headerLines = header.split('\n');
  const importLines = importBlock ? importBlock.split('\n') : [];
  // header lines + 1 blank + import lines + 2 blank
  let currentLine = headerLines.length + (importLines.length > 0 ? importLines.length + 2 : 1);

  for (const node of sortedNodes) {
    const varName = variableNames.get(node.id);
    if (!varName) continue;

    const nodeCode = generateNodeCode(node, varName, edgeLookup);
    const nodeLines = nodeCode.code.split('\n');

    const startLine = currentLine + 1; // 1-based
    const endLine = startLine + nodeLines.length - 1;

    blockMappings.push({
      nodeId: node.id,
      startLine,
      endLine,
      variableName: varName,
    });

    if (nodeCode.needsGlueCode) {
      glueCodeSlots.push({
        line: startLine,
        sourceNodeId: nodeCode.needsGlueCode.sourceNodeId,
        targetNodeId: node.id,
        message: nodeCode.needsGlueCode.message,
      });
    }

    codeLines.push(nodeCode.code);
    codeLines.push(''); // blank line between blocks
    currentLine = endLine + 1; // +1 for blank line
  }

  // 7. Resolve pip requirements
  const requirements = resolvePackageDependencies(sortedNodes);

  // 8. Assemble final code
  const parts = [header];
  if (importBlock) {
    parts.push('');
    parts.push(importBlock);
  }
  parts.push('');
  parts.push('');
  parts.push(...codeLines);

  const code = parts.join('\n').trimEnd() + '\n';

  return { code, blockMappings, requirements, glueCodeSlots };
};

/**
 * Generates a requirements.txt string from a list of package names.
 *
 * @param packages - Array of pip package names.
 * @returns Sorted newline-separated package list.
 */
export const generateRequirementsTxt = (packages: string[]): string => {
  return [...packages].sort().join('\n') + '\n';
};

// ============================================================
//  Internal Helpers
// ============================================================

/** Assigns variable names to all nodes using the naming strategy. */
const assignVariableNames = (sortedNodes: FlowNode[]): Map<string, string> => {
  const names = new Map<string, string>();
  const baseNameCounts = new Map<string, number>();

  for (const node of sortedNodes) {
    const baseName = extractBaseName(node.data.moduleName);
    const count = (baseNameCounts.get(baseName) ?? 0) + 1;
    baseNameCounts.set(baseName, count);

    const varName = escapeKeyword(generateVariableName(node, count));
    names.set(node.id, varName);
  }

  return names;
};

/**
 * Builds a lookup table: for each target node, maps portId → source variable name.
 * This lets us resolve what to pass as each input parameter.
 */
const buildEdgeLookup = (
  edges: FlowEdge[],
  variableNames: Map<string, string>,
): Map<string, Map<string, string>> => {
  const lookup = new Map<string, Map<string, string>>();

  for (const edge of edges) {
    const sourceVar = variableNames.get(edge.source);
    if (!sourceVar) continue;

    let targetPorts = lookup.get(edge.target);
    if (!targetPorts) {
      targetPorts = new Map();
      lookup.set(edge.target, targetPorts);
    }

    targetPorts.set(edge.targetHandle, sourceVar);
  }

  return lookup;
};

/** Result from generating code for a single node. */
interface NodeCodeResult {
  readonly code: string;
  readonly needsGlueCode?: {
    readonly sourceNodeId: string;
    readonly message: string;
  };
}

/**
 * Generates Python code for a single node.
 *
 * Generic pattern:
 *   `output_var = callable(input_var, param1=value1, ...)`
 *
 * Each block is preceded by a comment with the node label and module name.
 */
const generateNodeCode = (
  node: FlowNode,
  varName: string,
  edgeLookup: Map<string, Map<string, string>>,
): NodeCodeResult => {
  const { moduleName, parameters, ports } = node.data;
  const inputPorts = ports.filter((p) => p.direction === 'input');
  const inputMap = edgeLookup.get(node.id) ?? new Map<string, string>();

  // Detect instance method calls (e.g. pandas.DataFrame.to_csv, pandas.DataFrame.merge)
  const isMethodCall = /\.DataFrame\.|\.Series\./i.test(moduleName);
  const methodName = isMethodCall ? (moduleName.split('.').pop() ?? null) : null;

  // Build parameter string from node parameters
  const inputArgs: string[] = [];

  // First, add connected input ports as positional/keyword args
  for (const port of inputPorts) {
    // A wire names its end by the handle of the canvas, `<node>-input-<port>` (the form
    // the graph engine validates), or, in a graph written by hand, by the bare port id.
    const connectedVar = inputMap.get(`${node.id}-input-${port.id}`) ?? inputMap.get(port.id);
    if (connectedVar) {
      inputArgs.push(connectedVar);
    } else if (port.required && port.defaultValue !== undefined) {
      inputArgs.push(formatPythonValue(port.defaultValue));
    }
  }

  // Then add configured parameters — 'filepath' as positional, rest as keyword
  const positionalParamArgs: string[] = [];
  const paramArgs: string[] = [];
  for (const param of parameters) {
    if (param.value !== undefined && param.value !== null && param.value !== '') {
      if (param.id === 'filepath') {
        // filepath is always the first positional argument (not named)
        positionalParamArgs.push(formatPythonValue(param.value));
      } else {
        // A `code` parameter holds Python, a lambda for one: written as it is, not quoted.
        const value =
          param.type === 'code' && typeof param.value === 'string'
            ? param.value.trim()
            : formatPythonValue(param.value);
        paramArgs.push(`${pythonKeyword(param)}=${value}`);
      }
    }
  }

  // Generate comment with node label
  const comment = `# ${node.data.label} (${moduleName})`;

  let statement: string;
  if (isMethodCall && methodName && inputArgs.length > 0) {
    // Instance method: first input is the object, rest are method args
    const objectVar = inputArgs[0] ?? '';
    const restArgs = [...inputArgs.slice(1), ...positionalParamArgs, ...paramArgs].join(', ');
    statement = `${varName} = ${objectVar}.${methodName}(${restArgs})`;
  } else if (isMethodCall && methodName) {
    // Instance method but no connected self-object — fall back to module-level call
    // e.g. pandas.DataFrame.merge → pd.merge(...)
    const topLevel = moduleName.split('.')[0] ?? moduleName;
    const prefix = ALIASES[topLevel] ?? topLevel;
    const argsStr = [...inputArgs, ...positionalParamArgs, ...paramArgs].join(', ');
    statement = `${varName} = ${prefix}.${methodName}(${argsStr})`;
  } else {
    // Module-level function: all args are passed to the callable
    const callable = resolveCallable(moduleName);
    const argsStr = [...inputArgs, ...positionalParamArgs, ...paramArgs].join(', ');
    statement = `${varName} = ${callable}(${argsStr})`;
  }

  return { code: `${comment}\n${statement}` };
};

const PYTHON_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
/** How a keyword argument is written in Python: lower case with underscores. */
const SNAKE_NAME = /^[a-z_][a-z0-9_]*$/;

/**
 * The Python keyword a parameter is passed as.
 *
 * 1. `pythonName`, when the block gives one.
 * 2. `name`, when it is written like a keyword (`filepath_or_buffer`): blocks made by hand
 *    or by the AI name their parameters that way.
 * 3. Otherwise `name` is a label for people ("Write Index"), and the keyword is the id
 *    with dashes as underscores (`skip-rows` gives `skip_rows`), as the module library
 *    defines its parameters.
 * 4. A label with an id that is no Python name either becomes a name by force, so that
 *    the generated file is at least valid Python.
 */
const pythonKeyword = (param: Parameter): string => {
  if (param.pythonName !== undefined && param.pythonName !== '') return param.pythonName;
  if (SNAKE_NAME.test(param.name)) return param.name;
  const fromId = param.id.replace(/-/g, '_');
  if (PYTHON_NAME.test(fromId)) return fromId;
  const forced = param.name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return /^[a-z_]/.test(forced) ? forced : `p_${forced}`;
};

/**
 * Resolves a module name to a Python callable expression.
 *
 * "pandas.read_csv" → "pd.read_csv" (if pandas is aliased to pd)
 * "sklearn.model_selection.train_test_split" → "train_test_split" (from-import)
 * "numpy" → "np" (if aliased)
 */
const resolveCallable = (moduleName: string): string => {
  const parts = moduleName.split('.');

  if (parts.length === 1) {
    return ALIASES[parts[0] ?? ''] ?? parts[0] ?? moduleName;
  }

  // Multi-part: check if parent has alias
  const functionName = parts[parts.length - 1] ?? '';
  const parentModule = parts.slice(0, -1).join('.');

  if (ALIASES[parentModule]) {
    return `${ALIASES[parentModule]}.${functionName}`;
  }

  // Otherwise it's a from-import, so just use the function name directly
  return functionName;
};

/**
 * Formats a JavaScript value as a Python literal.
 */
const formatPythonValue = (value: unknown): string => {
  if (typeof value === 'string') return `"${value.replace(/"/g, '\\"')}"`;
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value === 'number') return String(value);
  if (value === null || value === undefined) return 'None';
  if (Array.isArray(value)) return `[${value.map(formatPythonValue).join(', ')}]`;
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value as string | number | bigint);
};

/** Generates the file header comment. */
const generateHeader = (pipelineName: string): string => {
  return [
    '# Generated by FlowCode',
    `# Pipeline: ${pipelineName}`,
    `# Generated at: ${new Date().toISOString()}`,
    '# Do not edit manually — changes will be overwritten',
  ].join('\n');
};
