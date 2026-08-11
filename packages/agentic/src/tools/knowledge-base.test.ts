import { describe, expect, it } from 'vitest';

import type { AgentContext } from '@flowcode/types';

import { createKnowledgeStore } from '../knowledge/knowledge-store';

import { createKnowledgeBaseTool } from './knowledge-base';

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

// ============================================================
//  Tests
// ============================================================

describe('knowledge_base tool', () => {
  it('stores a pattern via store action', async () => {
    const store = createKnowledgeStore();
    const tool = createKnowledgeBaseTool(store);

    const result = (await tool.execute(
      { action: 'store', patternType: 'module-preference', patternData: { module: 'xgboost' } },
      makeContext(),
    )) as { success: boolean; patterns: Array<{ id: string }> };

    expect(result.success).toBe(true);
    expect(result.patterns).toHaveLength(1);
    expect(result.patterns[0]?.id).toBeTruthy();
  });

  it('retrieves a pattern via get action', async () => {
    const store = createKnowledgeStore();
    const tool = createKnowledgeBaseTool(store);

    // Store first
    const storeResult = (await tool.execute(
      {
        action: 'store',
        patternType: 'module-preference',
        patternId: 'kb_test123',
        patternData: { module: 'xgboost' },
      },
      makeContext(),
    )) as { success: boolean; patterns: Array<{ id: string }> };

    expect(storeResult.success).toBe(true);

    // Now get
    const getResult = (await tool.execute(
      { action: 'get', patternId: 'kb_test123' },
      makeContext(),
    )) as { success: boolean; patterns: Array<{ patternType: string }> };

    expect(getResult.success).toBe(true);
    expect(getResult.patterns).toHaveLength(1);
    expect(getResult.patterns[0]?.patternType).toBe('module-preference');
  });

  it('lists patterns filtered by type', async () => {
    const store = createKnowledgeStore();
    const tool = createKnowledgeBaseTool(store);

    await tool.execute(
      { action: 'store', patternType: 'module-preference', patternData: { a: 1 } },
      makeContext(),
    );
    await tool.execute(
      { action: 'store', patternType: 'parameter-default', patternData: { b: 2 } },
      makeContext(),
    );

    const result = (await tool.execute(
      { action: 'list', patternType: 'module-preference' },
      makeContext(),
    )) as { success: boolean; patterns: unknown[] };

    expect(result.success).toBe(true);
    expect(result.patterns).toHaveLength(1);
  });

  it('lists all patterns when no type filter given', async () => {
    const store = createKnowledgeStore();
    const tool = createKnowledgeBaseTool(store);

    await tool.execute(
      { action: 'store', patternType: 'module-preference', patternData: { a: 1 } },
      makeContext(),
    );
    await tool.execute(
      { action: 'store', patternType: 'parameter-default', patternData: { b: 2 } },
      makeContext(),
    );

    const result = (await tool.execute({ action: 'list' }, makeContext())) as {
      success: boolean;
      patterns: unknown[];
    };

    expect(result.success).toBe(true);
    expect(result.patterns).toHaveLength(2);
  });

  it('deletes a pattern via delete action', async () => {
    const store = createKnowledgeStore();
    const tool = createKnowledgeBaseTool(store);

    await tool.execute(
      { action: 'store', patternType: 'module-preference', patternId: 'kb_del1', patternData: {} },
      makeContext(),
    );

    const deleteResult = (await tool.execute(
      { action: 'delete', patternId: 'kb_del1' },
      makeContext(),
    )) as { success: boolean };

    expect(deleteResult.success).toBe(true);

    const getResult = (await tool.execute(
      { action: 'get', patternId: 'kb_del1' },
      makeContext(),
    )) as { success: boolean; patterns: unknown[] };

    expect(getResult.patterns).toHaveLength(0);
  });

  it('returns error message when get called without patternId', async () => {
    const store = createKnowledgeStore();
    const tool = createKnowledgeBaseTool(store);

    const result = (await tool.execute({ action: 'get' }, makeContext())) as {
      success: boolean;
      message: string;
    };

    expect(result.success).toBe(false);
    expect(result.message).toContain('patternId');
  });

  it('returns error message when store called without required fields', async () => {
    const store = createKnowledgeStore();
    const tool = createKnowledgeBaseTool(store);

    const result = (await tool.execute({ action: 'store' }, makeContext())) as {
      success: boolean;
      message: string;
    };

    expect(result.success).toBe(false);
    expect(result.message).toContain('patternType');
  });

  it('rejects invalid input schema', async () => {
    const store = createKnowledgeStore();
    const tool = createKnowledgeBaseTool(store);

    await expect(tool.execute({ action: 'invalid_action' }, makeContext())).rejects.toThrow();
  });
});
