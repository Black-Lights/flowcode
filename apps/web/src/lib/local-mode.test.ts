import { describe, expect, it, vi } from 'vitest';

import { createTestGraph } from '@flowcode/types';

import {
  isLocalMode,
  isPipelineHash,
  localFetch,
  pipelinePath,
  savePipelineToProject,
  toFlowGraph,
} from './local-mode';

const answer = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('local mode', () => {
  it('should read the mode the page was given', () => {
    expect(isLocalMode({ getAttribute: () => 'local' })).toBe(true);
    expect(isLocalMode({ getAttribute: () => null })).toBe(false);
  });

  it('should know the address of the pipeline canvas', () => {
    expect(isPipelineHash('#/pipeline')).toBe(true);
    expect(isPipelineHash('#/pipeline/x')).toBe(true);
    expect(isPipelineHash('#/pipelines')).toBe(false);
    expect(isPipelineHash('#/code/project%3A.')).toBe(false);
    expect(isPipelineHash('')).toBe(false);
  });

  it('should send the session token when the tab has one, and nothing extra when not', async () => {
    const fetched = vi.fn((_input: string, _init?: RequestInit) =>
      Promise.resolve(answer(200, {})),
    );
    vi.stubGlobal('fetch', fetched);
    try {
      await localFetch('/api/v1/code/generate', { method: 'POST' }, 'abc');
      await localFetch('/api/v1/code/generate', { method: 'POST' }, null);
    } finally {
      vi.unstubAllGlobals();
    }
    const first = new Headers(fetched.mock.calls[0]?.[1]?.headers);
    expect(first.get('Authorization')).toBe('Bearer abc');
    expect(fetched.mock.calls[1]?.[1]).toEqual({ method: 'POST' });
  });

  it('should say where a pipeline is saved', () => {
    expect(pipelinePath('Monthly Sales')).toBe('pipelines/monthly_sales.py');
    expect(pipelinePath('???')).toBe('pipelines/pipeline.py');
  });

  it('should make a graph the server accepts from what is on the canvas', () => {
    const source = createTestGraph();
    const graph = toFlowGraph('p1', 'Report', source.nodes, source.edges, new Date(0));
    expect(graph).toMatchObject({ id: 'p1', name: 'Report', language: 'python', version: '1.0' });
    expect(graph.metadata.createdAt).toBe('1970-01-01T00:00:00.000Z');
    expect(graph.nodes).toEqual(source.nodes);
  });
});

describe('savePipelineToProject', () => {
  const graph = createTestGraph({ name: 'Report' });
  const saved = {
    path: 'pipelines/report.py',
    projectFile: 'pipelines/report.fc',
    nodeId: 'py:pipelines/report.py',
    replaced: false,
  };

  it('should post the pipeline and give back where it was saved', async () => {
    const send = vi.fn(() => Promise.resolve(answer(200, { success: true, data: saved })));
    const outcome = await savePipelineToProject(graph, false, send);

    expect(outcome).toEqual({ status: 'saved', result: saved });
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/pipelines');
    expect(JSON.parse(init.body as string)).toMatchObject({ name: 'Report', overwrite: false });
  });

  it('should report a file that is in the way without failing', async () => {
    const send = () =>
      Promise.resolve(
        answer(409, {
          success: false,
          error: {
            code: 'PIPELINE_EXISTS',
            message: 'x',
            details: { path: 'pipelines/report.py' },
          },
        }),
      );
    expect(await savePipelineToProject(graph, false, send)).toEqual({
      status: 'exists',
      path: 'pipelines/report.py',
    });
  });

  it('should say what the server said when it refuses, and say so when it does not answer', async () => {
    const refused = () =>
      Promise.resolve(
        answer(400, { success: false, error: { code: 'INVALID_SOURCE', message: 'No blocks' } }),
      );
    expect(await savePipelineToProject(graph, false, refused)).toEqual({
      status: 'failed',
      message: 'No blocks',
    });
    const down = () => Promise.reject(new Error('network'));
    expect(await savePipelineToProject(graph, false, down)).toEqual({
      status: 'failed',
      message: 'The FlowCode server did not answer.',
    });
  });
});
