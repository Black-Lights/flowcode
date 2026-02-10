import { describe, expect, it, vi } from 'vitest';

import type { AgentContext, ModuleDefinition } from '@flowcode/types';

import { calculateConfidence, createCreateBlockTool } from './create-block';

// ============================================================
//  Helpers
// ============================================================

const makeContext = (): AgentContext => ({
  graph: {
    id: 'g1',
    version: '1.0',
    name: 'test',
    language: 'python',
    nodes: [],
    edges: [],
    metadata: {
      createdAt: '2024-01-01T00:00:00Z',
      updatedAt: '2024-01-01T00:00:00Z',
      description: '',
      tags: [],
    },
  },
  artifacts: [],
  userId: 'u1',
  sessionId: 's1',
});

const makeStaticDef = (name: string): ModuleDefinition => ({
  id: 'static-id',
  name,
  displayName: name,
  packageName: name.split('.')[0] ?? name,
  category: 'data-io',
  description: 'A static module definition for testing',
  defaultPorts: [
    {
      id: 'p1',
      label: 'input',
      direction: 'input',
      dataType: 'dataframe',
      required: true,
      description: 'Input port',
    },
  ],
  defaultParameters: [],
  tags: ['test'],
  popularity: 90,
});

const makeDeps = (overrides?: {
  staticModules?: Map<string, ModuleDefinition>;
  aiResult?: unknown;
  cacheResult?: unknown;
}) => {
  const staticModules =
    overrides?.staticModules ?? new Map([['pandas.read_csv', makeStaticDef('pandas.read_csv')]]);
  const cacheStore = new Map<string, unknown>();

  if (overrides?.cacheResult) {
    cacheStore.set('test-key', overrides.cacheResult);
  }

  return {
    staticModules,
    aiService: {
      generateBlock: vi.fn().mockResolvedValue(
        overrides?.aiResult ?? {
          name: 'numpy.array',
          displayName: 'Array',
          description: 'Creates a numpy array for numerical computing',
          category: 'data-transform',
          packageName: 'numpy',
          defaultPorts: [
            {
              id: 'p1',
              label: 'data',
              direction: 'input',
              dataType: 'any',
              required: true,
              description: 'Input data',
            },
            {
              id: 'p2',
              label: 'array',
              direction: 'output',
              dataType: 'array',
              required: true,
              description: 'Output array',
            },
          ],
          tags: ['numpy', 'array'],
          popularity: 80,
        },
      ),
    },
    cache: {
      get: vi.fn((key: string) => cacheStore.get(key) ?? null),
      set: vi.fn((key: string, data: unknown) => {
        cacheStore.set(key, data);
      }),
      blockKey: vi.fn((name: string, version?: string) => `block:${name}:${version ?? 'latest'}`),
    },
  };
};

// ============================================================
//  Tests
// ============================================================

describe('createCreateBlockTool', () => {
  it('returns a tool with correct name and description', () => {
    const deps = makeDeps();
    const tool = createCreateBlockTool(deps);

    expect(tool.name).toBe('create_block');
    expect(tool.description).toContain('AI-generated ports');
  });

  it('returns static module with 100% confidence', async () => {
    const deps = makeDeps();
    const tool = createCreateBlockTool(deps);

    const result = await tool.execute({ moduleName: 'pandas.read_csv' }, makeContext());
    const output = result as { confidence: number; source: string };

    expect(output.confidence).toBe(100);
    expect(output.source).toBe('static');
    expect(deps.aiService.generateBlock).not.toHaveBeenCalled();
  });

  it('returns cached result without calling AI', async () => {
    const cachedResult = {
      moduleDefinition: makeStaticDef('cached.module'),
      confidence: 85,
      source: 'cache' as const,
    };
    const deps = makeDeps({ cacheResult: cachedResult });
    deps.cache.get.mockImplementation(() => cachedResult);
    const tool = createCreateBlockTool(deps);

    const result = await tool.execute({ moduleName: 'cached.module' }, makeContext());
    const output = result as { confidence: number; source: string };

    expect(output.confidence).toBe(85);
    expect(output.source).toBe('cache');
    expect(deps.aiService.generateBlock).not.toHaveBeenCalled();
  });

  it('falls through to AI when not in static or cache', async () => {
    const deps = makeDeps();
    const tool = createCreateBlockTool(deps);

    const result = await tool.execute({ moduleName: 'numpy.array' }, makeContext());
    const output = result as {
      confidence: number;
      source: string;
      moduleDefinition: { name: string };
    };

    expect(output.source).toBe('ai-generated');
    expect(output.moduleDefinition.name).toBe('numpy.array');
    expect(deps.aiService.generateBlock).toHaveBeenCalledTimes(1);
  });

  it('caches AI-generated result for future use', async () => {
    const deps = makeDeps();
    const tool = createCreateBlockTool(deps);

    await tool.execute({ moduleName: 'numpy.array' }, makeContext());

    expect(deps.cache.set).toHaveBeenCalledTimes(1);
  });

  it('generates IDs with nanoid (10 chars)', async () => {
    const deps = makeDeps();
    const tool = createCreateBlockTool(deps);

    const result = await tool.execute({ moduleName: 'numpy.array' }, makeContext());
    const output = result as {
      moduleDefinition: { id: string };
    };

    expect(output.moduleDefinition.id).toHaveLength(10);
  });

  it('passes pipeline context to AI service', async () => {
    const deps = makeDeps();
    const tool = createCreateBlockTool(deps);

    await tool.execute(
      {
        moduleName: 'unknown.module',
        pipelineContext: { nodeCount: 3, edgeCount: 2 },
      },
      makeContext(),
    );

    expect(deps.aiService.generateBlock).toHaveBeenCalledWith({
      moduleName: 'unknown.module',
      moduleVersion: undefined,
      context: { nodeCount: 3, edgeCount: 2 },
    });
  });
});

describe('calculateConfidence', () => {
  it('returns 60 for minimal AI definition', () => {
    expect(calculateConfidence({})).toBe(60);
  });

  it('adds 15 for reasonable port count', () => {
    expect(
      calculateConfidence({
        defaultPorts: [
          {
            id: 'p1',
            label: 'in',
            direction: 'input',
            dataType: 'any',
            required: true,
            description: '',
          },
        ],
      }),
    ).toBe(75);
  });

  it('adds 10 for meaningful description', () => {
    expect(
      calculateConfidence({
        description: 'This is a long enough description for a module',
      }),
    ).toBe(70);
  });

  it('adds 5 for tags', () => {
    expect(calculateConfidence({ tags: ['ml', 'data'] })).toBe(65);
  });

  it('caps at 95 when all factors present', () => {
    expect(
      calculateConfidence({
        defaultPorts: [
          {
            id: 'p1',
            label: 'in',
            direction: 'input',
            dataType: 'any',
            required: true,
            description: '',
          },
        ],
        description: 'A sufficiently long description for scoring',
        tags: ['tag1'],
      }),
    ).toBe(90);
  });

  it('does not add port bonus for zero ports', () => {
    expect(calculateConfidence({ defaultPorts: [] })).toBe(60);
  });
});
