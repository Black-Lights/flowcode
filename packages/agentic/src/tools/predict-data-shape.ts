import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';

const inputSchema = z.object({
  edgeId: z.string(),
});

const outputSchema = z.object({
  columns: z.array(z.object({ name: z.string(), dtype: z.string() })),
  rowCountEstimate: z.number().optional(),
  shapeDescription: z.string(),
});

/**
 * Known output shapes for common modules (rules-engine tier).
 *
 * When the source module is known, predict shape without AI.
 */
const KNOWN_SHAPES: Readonly<Record<string, { description: string; defaultDtype: string }>> = {
  'pandas.read_csv': {
    description: 'DataFrame with columns from CSV file',
    defaultDtype: 'object',
  },
  'pandas.read_json': {
    description: 'DataFrame with columns from JSON',
    defaultDtype: 'object',
  },
  'pandas.read_excel': {
    description: 'DataFrame with columns from Excel file',
    defaultDtype: 'object',
  },
  'sklearn.model_selection.train_test_split': {
    description: 'Train/test split arrays',
    defaultDtype: 'float64',
  },
  'sklearn.preprocessing.StandardScaler': {
    description: 'Scaled numpy array',
    defaultDtype: 'float64',
  },
  'sklearn.preprocessing.LabelEncoder': {
    description: 'Integer-encoded array',
    defaultDtype: 'int64',
  },
  'sklearn.preprocessing.MinMaxScaler': {
    description: 'Min-max normalised array',
    defaultDtype: 'float64',
  },
  'sklearn.decomposition.PCA': {
    description: 'Principal components array',
    defaultDtype: 'float64',
  },
} as const;

/**
 * Predicts the data shape flowing through an edge.
 *
 * Uses a rules-engine lookup for common modules and falls back
 * to inferring from the source port's declared data type.
 */
export const predictDataShapeTool: Tool = {
  name: 'predict_data_shape',
  description: 'Predicts the data shape (columns, types, row count) flowing through an edge.',
  inputSchema,
  outputSchema,
  // eslint-disable-next-line @typescript-eslint/require-await
  async execute(input: unknown, context: AgentContext): Promise<unknown> {
    const parsed = inputSchema.parse(input);
    const edge = context.graph.edges.find((e) => e.id === parsed.edgeId);

    if (!edge) {
      return { columns: [], shapeDescription: 'Edge not found' };
    }

    const sourceNode = context.graph.nodes.find((n) => n.id === edge.source);
    if (!sourceNode) {
      return { columns: [], shapeDescription: 'Source node not found' };
    }

    // Try rules-engine prediction first
    const known = KNOWN_SHAPES[sourceNode.data.moduleName];
    if (known) {
      return {
        columns: [{ name: 'output', dtype: known.defaultDtype }],
        shapeDescription: known.description,
      };
    }

    // Fallback: infer from output port type
    const outputPort = sourceNode.data.ports.find((p) => p.direction === 'output');
    const dtype = outputPort?.dataType ?? 'unknown';

    return {
      columns: [{ name: 'output', dtype }],
      shapeDescription: `${sourceNode.data.label} output (${dtype})`,
    };
  },
};
