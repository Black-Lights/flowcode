import { describe, expect, it } from 'vitest';

import type { AgentContext } from '@flowcode/types';
import {
  createTestGraph,
  createTestNode,
  createTestParameter,
  createTestPort,
} from '@flowcode/types';

import { updateParametersTool } from './update-parameters';

// ============================================================
//  Helpers
// ============================================================

const makeContext = (): AgentContext => {
  const node = createTestNode({
    id: 'node_a',
    data: {
      moduleName: 'pandas.read_csv',
      label: 'Read CSV',
      description: 'Load a CSV file',
      category: 'data-io',
      ports: [
        createTestPort({ id: 'port_in', direction: 'input', dataType: 'file' }),
        createTestPort({ id: 'port_out', direction: 'output', dataType: 'dataframe' }),
      ],
      parameters: [
        createTestParameter({ id: 'param_sep', name: 'sep', type: 'string', value: ',' }),
        createTestParameter({ id: 'param_header', name: 'header', type: 'number', value: 0 }),
        createTestParameter({ id: 'param_index', name: 'index_col', type: 'string', value: '' }),
      ],
      aiGenerated: false,
      cached: false,
    },
  });

  return {
    graph: createTestGraph({ nodes: [node] }),
    artifacts: [],
    userId: 'u1',
    sessionId: 's1',
  };
};

// ============================================================
//  Tests
// ============================================================

describe('updateParametersTool', () => {
  it('should have correct name and description', () => {
    expect(updateParametersTool.name).toBe('update_parameters');
    expect(updateParametersTool.description).toContain('parameter');
  });

  it('should update a single parameter by name', async () => {
    const ctx = makeContext();

    const result = (await updateParametersTool.execute(
      { nodeId: 'node_a', parameters: { sep: '\\t' } },
      ctx,
    )) as { updated: boolean; updatedKeys: string[] };

    expect(result.updated).toBe(true);
    expect(result.updatedKeys).toEqual(['sep']);

    const param = ctx.graph.nodes[0]?.data.parameters.find((p) => p.name === 'sep');
    expect(param?.value).toBe('\\t');
  });

  it('should update multiple parameters at once', async () => {
    const ctx = makeContext();

    const result = (await updateParametersTool.execute(
      { nodeId: 'node_a', parameters: { sep: ';', header: 1, index_col: 'id' } },
      ctx,
    )) as { updated: boolean; updatedKeys: string[] };

    expect(result.updated).toBe(true);
    expect(result.updatedKeys).toHaveLength(3);
    expect(result.updatedKeys).toContain('sep');
    expect(result.updatedKeys).toContain('header');
    expect(result.updatedKeys).toContain('index_col');
  });

  it('should update a parameter by id when name does not match', async () => {
    const ctx = makeContext();

    const result = (await updateParametersTool.execute(
      { nodeId: 'node_a', parameters: { param_sep: '|' } },
      ctx,
    )) as { updated: boolean; updatedKeys: string[] };

    expect(result.updated).toBe(true);
    expect(result.updatedKeys).toEqual(['param_sep']);

    const param = ctx.graph.nodes[0]?.data.parameters.find((p) => p.id === 'param_sep');
    expect(param?.value).toBe('|');
  });

  it('should reject when node does not exist', async () => {
    const ctx = makeContext();

    await expect(
      updateParametersTool.execute({ nodeId: 'node_missing', parameters: { sep: ',' } }, ctx),
    ).rejects.toThrow('Node "node_missing" not found');
  });

  it('should reject when no parameters match', async () => {
    const ctx = makeContext();

    await expect(
      updateParametersTool.execute({ nodeId: 'node_a', parameters: { nonexistent: 'value' } }, ctx),
    ).rejects.toThrow('No matching parameters found');
  });

  it('should reject with empty nodeId', async () => {
    const ctx = makeContext();

    await expect(
      updateParametersTool.execute({ nodeId: '', parameters: { sep: ',' } }, ctx),
    ).rejects.toThrow();
  });
});
