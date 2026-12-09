import {
  PIPELINE_EXISTS,
  SavePipelineResultSchema,
  pipelineFileName,
  PIPELINES_FOLDER,
} from '@flowcode/types';
import type { FlowEdge, FlowGraph, FlowNode, SavePipelineResult } from '@flowcode/types';

import { readSessionToken } from './session-token';

/**
 * What the pipeline canvas needs to work in local mode, where the server is the one that
 * serves an open project folder: requests carry the session token, and a built pipeline
 * can be saved into that folder as an ordinary Python file.
 */

/** True when the page talks to a local server. `ModeGate` writes the mode on `<html>`. */
export function isLocalMode(
  root: Pick<HTMLElement, 'getAttribute'> = document.documentElement,
): boolean {
  return root.getAttribute('data-mode') === 'local';
}

/** Address of the pipeline canvas inside the page, in local mode. */
export const PIPELINE_HASH = '#/pipeline';

/** Whether a URL fragment asks for the pipeline canvas. */
export function isPipelineHash(hash: string): boolean {
  return hash === PIPELINE_HASH || hash.startsWith(`${PIPELINE_HASH}/`);
}

/**
 * `fetch` with the session token of the local server, when this tab holds one. The hosted
 * server never gives a token, so its requests go out as they always did.
 */
export function localFetch(
  input: string,
  init: RequestInit = {},
  token: string | null = readSessionToken(),
): Promise<Response> {
  if (token === null) return fetch(input, init);
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  return fetch(input, { ...init, headers });
}

/** The pipeline on the canvas as the graph the server transpiles. */
export function toFlowGraph(
  id: string,
  name: string,
  nodes: readonly FlowNode[],
  edges: readonly FlowEdge[],
  now: Date = new Date(),
): FlowGraph {
  const stamp = now.toISOString();
  return {
    id,
    version: '1.0',
    name,
    language: 'python',
    nodes: [...nodes],
    edges: [...edges],
    metadata: { createdAt: stamp, updatedAt: stamp, description: '', tags: [] },
  };
}

/** Where a pipeline of this name is saved in the project, e.g. `pipelines/sales.py`. */
export function pipelinePath(name: string): string {
  return `${PIPELINES_FOLDER}/${pipelineFileName(name)}.py`;
}

export type SavePipelineOutcome =
  | { status: 'saved'; result: SavePipelineResult }
  /** A file of that name is there with other content. Nothing was written. */
  | { status: 'exists'; path: string }
  | { status: 'failed'; message: string };

/**
 * Saves a pipeline into the open project (`POST /api/v1/pipelines`).
 * @param overwrite - Replace a file of that name whose content differs.
 * @param send - The fetch function. Replaced in tests.
 */
export async function savePipelineToProject(
  graph: FlowGraph,
  overwrite: boolean,
  send: (input: string, init: RequestInit) => Promise<Response> = localFetch,
): Promise<SavePipelineOutcome> {
  try {
    const response = await send('/api/v1/pipelines', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: graph.name, graph, overwrite }),
    });
    const body = (await response.json()) as {
      success?: boolean;
      data?: unknown;
      error?: { code?: string; message?: string; details?: { path?: unknown } };
    } | null;
    if (body?.success === true) {
      const parsed = SavePipelineResultSchema.safeParse(body.data);
      if (parsed.success) return { status: 'saved', result: parsed.data };
      return {
        status: 'failed',
        message: 'The server answered in a form this page does not know.',
      };
    }
    if (body?.error?.code === PIPELINE_EXISTS) {
      const path = body.error.details?.path;
      return { status: 'exists', path: typeof path === 'string' ? path : pipelinePath(graph.name) };
    }
    return {
      status: 'failed',
      message: body?.error?.message ?? 'The pipeline could not be saved.',
    };
  } catch {
    return { status: 'failed', message: 'The FlowCode server did not answer.' };
  }
}
