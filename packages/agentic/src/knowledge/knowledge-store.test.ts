import { describe, expect, it } from 'vitest';

import {
  createKnowledgeEntry,
  createKnowledgeStore,
  KNOWLEDGE_PATTERN_TYPE,
} from './knowledge-store';

describe('createKnowledgeStore', () => {
  it('returns an empty list initially', async () => {
    const store = createKnowledgeStore();
    const all = await store.list();
    expect(all).toHaveLength(0);
  });

  it('upsert stores an entry and get retrieves it', async () => {
    const store = createKnowledgeStore();
    const entry = createKnowledgeEntry('module-preference', { moduleName: 'xgboost' });
    await store.upsert(entry);

    const retrieved = await store.get(entry.id);
    expect(retrieved).toBeDefined();
    expect(retrieved?.patternType).toBe('module-preference');
    expect(retrieved?.data).toEqual({ moduleName: 'xgboost' });
  });

  it('upsert overwrites existing entry with same ID', async () => {
    const store = createKnowledgeStore();
    const entry = createKnowledgeEntry('module-preference', { moduleName: 'rf' });
    await store.upsert(entry);
    await store.upsert({ ...entry, data: { moduleName: 'xgboost' } });

    const retrieved = await store.get(entry.id);
    expect(retrieved?.data).toEqual({ moduleName: 'xgboost' });

    const all = await store.list();
    expect(all).toHaveLength(1);
  });

  it('list filters by patternType when provided', async () => {
    const store = createKnowledgeStore();
    await store.upsert(createKnowledgeEntry('module-preference', { a: 1 }));
    await store.upsert(createKnowledgeEntry('pipeline-structure', { b: 2 }));
    await store.upsert(createKnowledgeEntry('module-preference', { c: 3 }));

    const prefs = await store.list('module-preference');
    expect(prefs).toHaveLength(2);

    const structs = await store.list('pipeline-structure');
    expect(structs).toHaveLength(1);

    const all = await store.list();
    expect(all).toHaveLength(3);
  });

  it('remove deletes an entry', async () => {
    const store = createKnowledgeStore();
    const entry = createKnowledgeEntry('parameter-default', { val: 42 });
    await store.upsert(entry);
    await store.remove(entry.id);

    const retrieved = await store.get(entry.id);
    expect(retrieved).toBeUndefined();
  });

  it('remove is idempotent for non-existent IDs', async () => {
    const store = createKnowledgeStore();
    await expect(store.remove('nonexistent')).resolves.toBeUndefined();
  });

  it('get returns undefined for non-existent IDs', async () => {
    const store = createKnowledgeStore();
    const result = await store.get('nonexistent');
    expect(result).toBeUndefined();
  });
});

describe('createKnowledgeEntry', () => {
  it('generates an ID with kb_ prefix', () => {
    const entry = createKnowledgeEntry('module-preference', {});
    expect(entry.id).toMatch(/^kb_/);
    expect(entry.id.length).toBe(13); // kb_ + 10
  });

  it('sets patternType and data correctly', () => {
    const data = { moduleName: 'xgboost', category: 'ml-model' };
    const entry = createKnowledgeEntry('module-preference', data);
    expect(entry.patternType).toBe('module-preference');
    expect(entry.data).toEqual(data);
  });

  it('includes createdAt timestamp', () => {
    const entry = createKnowledgeEntry('parameter-default', {});
    expect(entry.createdAt).toBeTruthy();
    expect(new Date(entry.createdAt).getTime()).not.toBeNaN();
  });
});

describe('KNOWLEDGE_PATTERN_TYPE', () => {
  it('exposes all pattern type constants', () => {
    expect(KNOWLEDGE_PATTERN_TYPE.MODULE_PREFERENCE).toBe('module-preference');
    expect(KNOWLEDGE_PATTERN_TYPE.PIPELINE_STRUCTURE).toBe('pipeline-structure');
    expect(KNOWLEDGE_PATTERN_TYPE.PARAMETER_DEFAULT).toBe('parameter-default');
    expect(KNOWLEDGE_PATTERN_TYPE.FILE_TYPE_HABIT).toBe('file-type-habit');
    expect(KNOWLEDGE_PATTERN_TYPE.MODULE_OUTPUT).toBe('module-output');
    expect(KNOWLEDGE_PATTERN_TYPE.PIPELINE_TIMING).toBe('pipeline-timing');
    expect(KNOWLEDGE_PATTERN_TYPE.PARAM_COMBO).toBe('param-combo');
  });
});
