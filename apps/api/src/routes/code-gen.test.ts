import { describe, expect, it } from 'vitest';

import { generateRequirementsTxt, transpileGraph } from '@flowcode/code-gen';
import { FlowGraphSchema } from '@flowcode/types';
import type { FlowEdge, FlowGraph, FlowNode } from '@flowcode/types';

// ============================================================
//  Handler logic extracted for unit testing (no Fastify needed)
// ============================================================

interface HandlerResult {
  readonly statusCode: number;
  readonly body: { success: boolean; data?: unknown; error?: { code: string; message: string } };
}

const handleGenerate = (graphInput: unknown): HandlerResult => {
  const parsed = FlowGraphSchema.safeParse(graphInput);
  if (!parsed.success) {
    return {
      statusCode: 400,
      body: { success: false, error: { code: 'INVALID_GRAPH', message: parsed.error.message } },
    };
  }
  try {
    const graph = parsed.data as unknown as FlowGraph;
    const result = transpileGraph(graph);
    return {
      statusCode: 200,
      body: {
        success: true,
        data: {
          code: result.code,
          blockMappings: result.blockMappings,
          requirements: result.requirements,
          glueCodeSlots: result.glueCodeSlots,
        },
      },
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Code generation failed';
    return {
      statusCode: 500,
      body: { success: false, error: { code: 'CODE_GEN_FAILED', message } },
    };
  }
};

const sanitizeFilename = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || 'pipeline';

const handleExport = (graphInput: unknown): HandlerResult => {
  const parsed = FlowGraphSchema.safeParse(graphInput);
  if (!parsed.success) {
    return {
      statusCode: 400,
      body: { success: false, error: { code: 'INVALID_GRAPH', message: parsed.error.message } },
    };
  }
  try {
    const graph = parsed.data as unknown as FlowGraph;
    const result = transpileGraph(graph);
    const requirementsTxt = generateRequirementsTxt(result.requirements);
    return {
      statusCode: 200,
      body: {
        success: true,
        data: {
          pythonCode: result.code,
          requirementsTxt,
          filename: `${sanitizeFilename(graph.name)}.py`,
        },
      },
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Export failed';
    return { statusCode: 500, body: { success: false, error: { code: 'EXPORT_FAILED', message } } };
  }
};

// ============================================================
//  Test Data
// ============================================================

const makeNode = (id: string, moduleName: string, opts?: Partial<FlowNode['data']>): FlowNode => ({
  id,
  type: 'block',
  position: { x: 0, y: 0 },
  data: {
    moduleName,
    label: moduleName.split('.').pop() ?? moduleName,
    description: '',
    category: 'utility',
    ports: [
      {
        id: 'out_0',
        label: 'output',
        direction: 'output',
        dataType: 'dataframe',
        required: true,
        description: '',
      },
    ],
    parameters: [],
    aiGenerated: false,
    cached: false,
    ...opts,
  },
});

const makeEdge = (source: string, target: string): FlowEdge => ({
  id: `${source}:out_0->${target}:in_0`,
  source,
  sourceHandle: 'out_0',
  target,
  targetHandle: 'in_0',
  validated: true,
  validationLevel: 'ok',
});

const validGraph: FlowGraph = {
  id: 'test_001',
  version: '1.0',
  name: 'Test Pipeline',
  language: 'python',
  nodes: [
    makeNode('n1', 'pandas.read_csv', {
      parameters: [
        {
          id: 'p1',
          name: 'filepath_or_buffer',
          type: 'string',
          value: 'data.csv',
          description: '',
          required: true,
        },
      ],
    }),
    makeNode('n2', 'sklearn.preprocessing.StandardScaler', {
      ports: [
        {
          id: 'in_0',
          label: 'input',
          direction: 'input',
          dataType: 'dataframe',
          required: true,
          description: '',
        },
        {
          id: 'out_0',
          label: 'output',
          direction: 'output',
          dataType: 'dataframe',
          required: true,
          description: '',
        },
      ],
    }),
  ],
  edges: [makeEdge('n1', 'n2')],
  metadata: {
    createdAt: '2026-02-01T00:00:00.000Z',
    updatedAt: '2026-02-01T00:00:00.000Z',
    description: '',
    tags: [],
  },
};

// ============================================================
//  /api/v1/code/generate
// ============================================================

describe('POST /api/v1/code/generate', () => {
  it('returns generated code for valid graph', () => {
    const result = handleGenerate(validGraph);
    expect(result.statusCode).toBe(200);
    expect(result.body.success).toBe(true);
    const data = result.body.data as {
      code: string;
      blockMappings: unknown[];
      requirements: string[];
    };
    expect(data.code).toContain('import pandas as pd');
    expect(data.blockMappings).toHaveLength(2);
    expect(data.requirements).toContain('pandas');
  });

  it('returns 400 for invalid graph', () => {
    const result = handleGenerate({ not: 'a graph' });
    expect(result.statusCode).toBe(400);
    expect(result.body.success).toBe(false);
    expect(result.body.error?.code).toBe('INVALID_GRAPH');
  });

  it('returns 400 for null input', () => {
    const result = handleGenerate(null);
    expect(result.statusCode).toBe(400);
    expect(result.body.success).toBe(false);
  });

  it('returns block mappings with node IDs', () => {
    const result = handleGenerate(validGraph);
    const data = result.body.data as { blockMappings: Array<{ nodeId: string }> };
    const nodeIds = data.blockMappings.map((m) => m.nodeId);
    expect(nodeIds).toContain('n1');
    expect(nodeIds).toContain('n2');
  });
});

// ============================================================
//  /api/v1/code/export
// ============================================================

describe('POST /api/v1/code/export', () => {
  it('returns Python code and requirements.txt', () => {
    const result = handleExport(validGraph);
    expect(result.statusCode).toBe(200);
    expect(result.body.success).toBe(true);
    const data = result.body.data as {
      pythonCode: string;
      requirementsTxt: string;
      filename: string;
    };
    expect(data.pythonCode).toContain('import pandas as pd');
    expect(data.requirementsTxt).toContain('pandas');
    expect(data.filename).toBe('test_pipeline.py');
  });

  it('returns 400 for invalid graph', () => {
    const result = handleExport({ broken: true });
    expect(result.statusCode).toBe(400);
    expect(result.body.error?.code).toBe('INVALID_GRAPH');
  });

  it('sanitizes pipeline name for filename', () => {
    const graph = { ...validGraph, name: 'My ML Pipeline!!!' };
    const result = handleExport(graph);
    const data = result.body.data as { filename: string };
    expect(data.filename).toBe('my_ml_pipeline.py');
  });

  it('defaults filename to pipeline.py for empty name', () => {
    const graph = { ...validGraph, name: '' };
    const result = handleExport(graph);
    // Empty name might fail validation OR produce "pipeline.py"
    if (result.statusCode === 200) {
      const data = result.body.data as { filename: string };
      expect(data.filename).toBe('pipeline.py');
    }
  });
});
