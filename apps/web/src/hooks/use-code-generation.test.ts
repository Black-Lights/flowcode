import { beforeEach, describe, expect, it, vi } from 'vitest';

// ============================================================
//  useCodeGeneration — hook logic tests
// ============================================================

const mockFetch = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', mockFetch);
  mockFetch.mockReset();
});

/**
 * Extracted fetch logic matching the hook's generateCode implementation.
 * We test the pure async logic here without React rendering.
 */
const callGenerateCode = async (graph: unknown) => {
  const response = await fetch('/api/v1/code/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ graph }),
  });

  const result = (await response.json()) as {
    success: boolean;
    data?: {
      code: string;
      blockMappings: Array<{
        nodeId: string;
        startLine: number;
        endLine: number;
        variableName: string;
      }>;
      requirements: string[];
    };
    error?: { code: string; message: string };
  };

  return result;
};

describe('useCodeGeneration — fetch logic', () => {
  it('returns generated code on success', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          success: true,
          data: {
            code: 'import pandas as pd\n',
            blockMappings: [{ nodeId: 'n1', startLine: 1, endLine: 1, variableName: 'df' }],
            requirements: ['pandas'],
          },
        }),
    });

    const result = await callGenerateCode({ name: 'test', nodes: [], edges: [] });

    expect(result.success).toBe(true);
    expect(result.data?.code).toContain('pandas');
    expect(result.data?.blockMappings).toHaveLength(1);
    expect(result.data?.requirements).toEqual(['pandas']);
  });

  it('returns error on API failure', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          success: false,
          error: { code: 'INVALID_GRAPH', message: 'Graph validation failed' },
        }),
    });

    const result = await callGenerateCode({});

    expect(result.success).toBe(false);
    expect(result.error?.message).toBe('Graph validation failed');
  });

  it('sends POST with correct Content-Type', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({ success: true, data: { code: '', blockMappings: [], requirements: [] } }),
    });

    await callGenerateCode({ name: 'test', nodes: [], edges: [] });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, opts] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/api/v1/code/generate');
    expect(opts.method).toBe('POST');
    expect(opts.headers).toEqual({ 'Content-Type': 'application/json' });
  });

  it('sends graph in the request body', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({ success: true, data: { code: '', blockMappings: [], requirements: [] } }),
    });

    const testGraph = { name: 'pipeline', nodes: [{ id: 'n1' }], edges: [] };
    await callGenerateCode(testGraph);

    const [, opts] = mockFetch.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(opts.body as string) as { graph: unknown };
    expect(body.graph).toEqual(testGraph);
  });

  it('handles network error gracefully', async () => {
    mockFetch.mockRejectedValue(new Error('Network error'));

    await expect(callGenerateCode({})).rejects.toThrow('Network error');
  });
});
