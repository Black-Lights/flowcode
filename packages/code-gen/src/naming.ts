import type { FlowNode } from '@flowcode/types';

// ============================================================
//  Python Reserved Keywords
// ============================================================

/**
 * Python reserved keywords — variable names cannot clash with these.
 * Source: https://docs.python.org/3/reference/lexical_analysis.html#keywords
 */
const PYTHON_KEYWORDS = new Set([
  'False',
  'None',
  'True',
  'and',
  'as',
  'assert',
  'async',
  'await',
  'break',
  'class',
  'continue',
  'def',
  'del',
  'elif',
  'else',
  'except',
  'finally',
  'for',
  'from',
  'global',
  'if',
  'import',
  'in',
  'is',
  'lambda',
  'nonlocal',
  'not',
  'or',
  'pass',
  'raise',
  'return',
  'try',
  'while',
  'with',
  'yield',
]);

// ============================================================
//  Prefix Map (output data type → variable prefix)
// ============================================================

/**
 * Maps a port data type to a short variable prefix.
 * Matches the PortDataType values from @flowcode/types.
 */
const PREFIX_MAP: Record<string, string> = {
  dataframe: 'df_',
  series: 'sr_',
  array: 'arr_',
  number: 'val_',
  string: 'str_',
  boolean: 'flag_',
  model: 'model_',
  image: 'img_',
  dict: 'dict_',
  file: 'file_',
  any: '',
} as const;

// ============================================================
//  Public API
// ============================================================

/**
 * Generates a readable Python variable name from a node's module name and a
 * numeric index for disambiguation.
 *
 * Strategy:
 *   1. Take the last segment of the dotted module name
 *      "sklearn.model_selection.train_test_split" → "train_test_split"
 *   2. Prefix with an abbreviation of the data type it returns
 *      data-frame → "df_", model → "model_", array → "arr_", etc.
 *   3. Append the index: "df_read_csv_1"
 *   4. Sanitize: replace non-alphanumeric with "_", collapse multiple "_"
 *
 * @param node  The FlowNode whose output variable is being named.
 * @param index A 1-based disambiguation index (e.g., 2nd read_csv node → 2).
 * @returns A valid Python identifier like "df_read_csv_1".
 */
export const generateVariableName = (node: FlowNode, index: number): string => {
  const baseName = extractBaseName(node.data.moduleName);
  const prefix = inferPrefix(node);
  const sanitized = sanitizeName(`${prefix}${baseName}`);
  return `${sanitized}_${String(index)}`;
};

/**
 * Extracts the last dotted segment of a module name.
 *
 * "pandas.read_csv" → "read_csv"
 * "sklearn.ensemble.RandomForestClassifier" → "RandomForestClassifier"
 * "numpy" → "numpy"
 */
export const extractBaseName = (moduleName: string): string => {
  const parts = moduleName.split('.');
  const last = parts[parts.length - 1] ?? moduleName;
  return last;
};

/**
 * Infers a short prefix from the primary output port's data type.
 * If no output port exists, returns an empty string.
 */
export const inferPrefix = (node: FlowNode): string => {
  const outputPort = node.data.ports.find((p) => p.direction === 'output');
  if (!outputPort) return '';
  return PREFIX_MAP[outputPort.dataType] ?? '';
};

/**
 * Sanitizes a string into a valid Python identifier.
 * - Lowercases everything
 * - Replaces non-alphanumeric characters with underscores
 * - Collapses consecutive underscores
 * - Strips leading/trailing underscores
 * - Prefixes with underscore if starts with a digit
 */
export const sanitizeName = (name: string): string => {
  let result = name
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^_+/, '')
    .replace(/_+$/, '');

  if (/^\d/.test(result)) {
    result = `_${result}`;
  }

  return result || 'var';
};

/**
 * Ensures a variable name does not clash with Python reserved keywords.
 * If it does, appends an underscore (PEP 8 convention).
 *
 * @param name The candidate variable name.
 * @returns The safe variable name.
 */
export const escapeKeyword = (name: string): string => {
  return PYTHON_KEYWORDS.has(name) ? `${name}_` : name;
};
