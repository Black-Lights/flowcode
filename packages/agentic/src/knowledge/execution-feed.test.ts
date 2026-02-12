import { describe, expect, it } from 'vitest';

import { createInMemoryKnowledgeStore, feedExecutionResults } from './execution-feed';

describe('createInMemoryKnowledgeStore', () => {
  it('upsert stores an entry and get retrieves it', async () => {
    const store = createInMemoryKnowledgeStore();
    await store.upsert({
      id: 'kb_test1',
      patternType: 'module-output',
      data: { moduleName: 'pandas.read_csv', outputType: 'DataFrame' },
      createdAt: new Date().toISOString(),
    });

    const entry = await store.get('kb_test1');
    expect(entry).toBeDefined();
    expect(entry?.patternType).toBe('module-output');
  });

  it('list filters by patternType', async () => {
    const store = createInMemoryKnowledgeStore();
    await store.upsert({
      id: 'kb_a',
      patternType: 'module-output',
      data: { moduleName: 'read_csv' },
      createdAt: new Date().toISOString(),
    });
    await store.upsert({
      id: 'kb_b',
      patternType: 'pipeline-timing',
      data: { modules: ['read_csv'], durationMs: 100 },
      createdAt: new Date().toISOString(),
    });

    const outputs = await store.list('module-output');
    expect(outputs).toHaveLength(1);
    expect(outputs[0]?.id).toBe('kb_a');

    const all = await store.list();
    expect(all).toHaveLength(2);
  });

  it('remove deletes an entry', async () => {
    const store = createInMemoryKnowledgeStore();
    await store.upsert({
      id: 'kb_rm',
      patternType: 'param-combo',
      data: {},
      createdAt: new Date().toISOString(),
    });

    await store.remove('kb_rm');
    const entry = await store.get('kb_rm');
    expect(entry).toBeUndefined();
  });
});

describe('feedExecutionResults', () => {
  it('stores module outputs, pipeline timing, and param combos', async () => {
    const store = createInMemoryKnowledgeStore();

    await feedExecutionResults(store, {
      moduleOutputs: [
        { moduleName: 'pandas.read_csv', outputType: 'DataFrame' },
        { moduleName: 'sklearn.model_selection.train_test_split', outputType: 'tuple' },
      ],
      pipelinePattern: {
        moduleNames: ['read_csv', 'train_test_split', 'RandomForestClassifier'],
        durationMs: 3500,
      },
      paramCombos: [{ moduleName: 'pandas.read_csv', params: { filepath_or_buffer: 'data.csv' } }],
    });

    const outputs = await store.list('module-output');
    expect(outputs).toHaveLength(2);

    const timings = await store.list('pipeline-timing');
    expect(timings).toHaveLength(1);
    expect((timings[0]?.data as { durationMs: number }).durationMs).toBe(3500);

    const combos = await store.list('param-combo');
    expect(combos).toHaveLength(1);
  });

  it('skips pipeline timing when no modules provided', async () => {
    const store = createInMemoryKnowledgeStore();

    await feedExecutionResults(store, {
      moduleOutputs: [],
      pipelinePattern: { moduleNames: [], durationMs: 0 },
      paramCombos: [],
    });

    const all = await store.list();
    expect(all).toHaveLength(0);
  });

  it('future predict_data_shape can read stored module outputs', async () => {
    const store = createInMemoryKnowledgeStore();

    await feedExecutionResults(store, {
      moduleOutputs: [
        { moduleName: 'sklearn.preprocessing.StandardScaler', outputType: 'ndarray' },
      ],
      pipelinePattern: { moduleNames: ['StandardScaler'], durationMs: 200 },
      paramCombos: [],
    });

    // Simulate what predict_data_shape would do: check KB first
    const cached = await store.list('module-output');
    const match = cached.find(
      (e) =>
        (e.data as { moduleName: string }).moduleName === 'sklearn.preprocessing.StandardScaler',
    );
    expect(match).toBeDefined();
    expect((match?.data as { outputType: string }).outputType).toBe('ndarray');
  });
});
