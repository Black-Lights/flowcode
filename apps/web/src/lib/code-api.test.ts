import { describe, expect, it, vi } from 'vitest';

import { createTestLevelView } from '@flowcode/types';

import { CodeApiError, createCodeApi } from './code-api';

function answer(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

async function failure(promise: Promise<unknown>): Promise<CodeApiError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof CodeApiError) return error;
    throw error;
  }
  throw new Error('Expected the call to fail');
}

describe('createCodeApi', () => {
  it('should fetch a level by its encoded node ID and check the shape', async () => {
    const view = createTestLevelView();
    const fetcher = vi.fn(() => Promise.resolve(answer(200, { success: true, data: view })));
    const api = createCodeApi(fetcher);

    await expect(api.getLevel('py:src/app.py')).resolves.toEqual(view);
    expect(fetcher).toHaveBeenCalledWith('/api/v1/graph/py%3Asrc%2Fapp.py', { method: 'GET' });
  });

  it('should ask for the groups of a level, search, and reset the groups view', async () => {
    const view = createTestLevelView();
    const found = { query: 'on mount', total: 0, items: [] };
    const fetcher = vi.fn((path: string) =>
      Promise.resolve(
        answer(200, {
          success: true,
          data: path.includes('/search') ? found : path.includes('/layout') ? { saved: 0 } : view,
        }),
      ),
    );
    const api = createCodeApi(fetcher);

    await api.getLevel('py:a.py::A', true);
    await expect(api.search('on mount', 40)).resolves.toEqual(found);
    await api.search('a&b');
    await api.resetLayout('py:a.py::A', true);

    expect(fetcher.mock.calls.map(([path]) => path)).toEqual([
      '/api/v1/graph/py%3Aa.py%3A%3AA?view=groups',
      '/api/v1/search?q=on%20mount&limit=40',
      '/api/v1/search?q=a%26b',
      '/api/v1/layout/py%3Aa.py%3A%3AA?view=groups',
    ]);
  });

  it('should carry the session token on every request when the tab has one', async () => {
    const fetcher = vi.fn(() =>
      Promise.resolve(answer(200, { success: true, data: { saved: 1 } })),
    );
    const api = createCodeApi(fetcher, () => 'abc123');

    await api.resetLayout('dir:src');
    await api.saveLayout('dir:src', {});

    expect(fetcher).toHaveBeenNthCalledWith(1, '/api/v1/layout/dir%3Asrc', {
      method: 'DELETE',
      headers: { Authorization: 'Bearer abc123' },
    });
    expect(fetcher).toHaveBeenNthCalledWith(2, '/api/v1/layout/dir%3Asrc', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer abc123' },
      body: '{"positions":{}}',
    });
  });

  it('should send layout positions as JSON', async () => {
    const fetcher = vi.fn(() =>
      Promise.resolve(answer(200, { success: true, data: { saved: 1 } })),
    );
    const api = createCodeApi(fetcher);

    await expect(api.saveLayout('dir:src', { 'py:src/app.py': { x: 1, y: 2 } })).resolves.toEqual({
      saved: 1,
    });
    expect(fetcher).toHaveBeenCalledWith('/api/v1/layout/dir%3Asrc', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: '{"positions":{"py:src/app.py":{"x":1,"y":2}}}',
    });
  });

  it('should use DELETE to reset a layout and POST to index again', async () => {
    const fetcher = vi.fn((path: string) =>
      Promise.resolve(
        path.endsWith('/index')
          ? answer(202, {
              success: true,
              data: {
                status: 'indexing',
                rootName: 'p',
                rootPath: '/p',
                rootId: 'project:.',
                indexedAt: null,
                durationMs: null,
                summary: null,
                error: null,
                unseenChanges: 0,
              },
            })
          : answer(200, { success: true, data: { saved: 0 } }),
      ),
    );
    const api = createCodeApi(fetcher);

    await api.resetLayout('project:.');
    await expect(api.reindex()).resolves.toMatchObject({ status: 'indexing' });
    expect(fetcher).toHaveBeenNthCalledWith(1, '/api/v1/layout/project%3A.', { method: 'DELETE' });
    expect(fetcher).toHaveBeenNthCalledWith(2, '/api/v1/index', { method: 'POST' });
  });

  it('should turn an error answer into a CodeApiError with its code and status', async () => {
    const api = createCodeApi(() =>
      Promise.resolve(
        answer(404, {
          success: false,
          error: { code: 'CODE_NODE_NOT_FOUND', message: 'No node matches "x"' },
        }),
      ),
    );
    const error = await failure(api.getLevel('x'));

    expect(error.code).toBe('CODE_NODE_NOT_FOUND');
    expect(error.status).toBe(404);
    expect(error.message).toBe('No node matches "x"');
  });

  it('should refuse an answer with the wrong shape', async () => {
    const api = createCodeApi(() =>
      Promise.resolve(answer(200, { success: true, data: { container: 'nope' } })),
    );
    const error = await failure(api.getLevel('project:.'));

    expect(error.code).toBe('BAD_RESPONSE');
    expect(error.message).toContain('Unexpected answer from /api/v1/graph/project%3A.');
  });

  it('should say so when the server cannot be reached or answers without JSON', async () => {
    const down = createCodeApi(() => Promise.reject(new TypeError('Failed to fetch')));
    expect((await failure(down.getIndex())).code).toBe('UNREACHABLE');

    const html = createCodeApi(() => Promise.resolve(new Response('<html>', { status: 502 })));
    const error = await failure(html.getIndex());
    expect(error.code).toBe('BAD_RESPONSE');
    expect(error.status).toBe(502);
  });
});
