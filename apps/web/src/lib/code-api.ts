import type { ZodType, ZodTypeDef } from 'zod';

import {
  HealthStatusSchema,
  IndexStatusSchema,
  LevelViewSchema,
  NodeDetailsSchema,
  NodeSourceSchema,
  SaveLayoutResultSchema,
} from '@flowcode/types';
import type {
  HealthStatus,
  IndexStatus,
  LevelPosition,
  LevelView,
  NodeDetails,
  NodeSource,
  SaveLayoutResult,
} from '@flowcode/types';

// ============================================================
//  Types
// ============================================================

/** The calls the code canvas makes to the local API. Replaced by a fake in tests. */
export interface CodeApi {
  getHealth: () => Promise<HealthStatus>;
  getIndex: () => Promise<IndexStatus>;
  reindex: () => Promise<IndexStatus>;
  getLevel: (nodeId: string) => Promise<LevelView>;
  getNode: (nodeId: string) => Promise<NodeDetails>;
  getSource: (nodeId: string) => Promise<NodeSource>;
  saveLayout: (
    levelId: string,
    positions: Record<string, LevelPosition>,
  ) => Promise<SaveLayoutResult>;
  resetLayout: (levelId: string) => Promise<SaveLayoutResult>;
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** An error answer from the API, or an answer that does not have the expected shape. */
export class CodeApiError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'CodeApiError';
  }
}

// ============================================================
//  Client
// ============================================================

const BASE = '/api/v1';

/**
 * Builds the path of a route that takes a node ID. IDs hold `/`, `:` and `.`, so the ID
 * travels as one encoded path segment.
 */
export function nodePath(route: string, nodeId: string): string {
  return `${BASE}/${route}/${encodeURIComponent(nodeId)}`;
}

/**
 * Creates the API client. Every answer is checked against its schema, so a server and a
 * web app that disagree on a shape fail loudly instead of drawing a wrong canvas.
 * @param fetcher - The fetch function. Replaced in tests.
 * @returns The client.
 */
export function createCodeApi(fetcher: Fetch = (input, init) => fetch(input, init)): CodeApi {
  const request = async <T>(
    method: string,
    path: string,
    schema: ZodType<T, ZodTypeDef, unknown>,
    body?: unknown,
  ): Promise<T> => {
    let response: Response;
    try {
      response = await fetcher(path, {
        method,
        ...(body === undefined
          ? {}
          : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      });
    } catch {
      throw new CodeApiError('Cannot reach the FlowCode server', 'UNREACHABLE', 0);
    }

    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new CodeApiError(
        `The server answered ${String(response.status)} with no JSON`,
        'BAD_RESPONSE',
        response.status,
      );
    }

    const envelope = json as {
      success?: boolean;
      data?: unknown;
      error?: { code?: string; message?: string };
    } | null;
    if (!envelope?.success) {
      throw new CodeApiError(
        envelope?.error?.message ?? 'The request failed',
        envelope?.error?.code ?? 'UNKNOWN',
        response.status,
      );
    }
    const parsed = schema.safeParse(envelope.data);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new CodeApiError(
        `Unexpected answer from ${path}: ${issue?.path.join('.') ?? ''} ${issue?.message ?? ''}`,
        'BAD_RESPONSE',
        response.status,
      );
    }
    return parsed.data;
  };

  return {
    getHealth: () => request('GET', `${BASE}/health`, HealthStatusSchema),
    getIndex: () => request('GET', `${BASE}/index`, IndexStatusSchema),
    reindex: () => request('POST', `${BASE}/index`, IndexStatusSchema),
    getLevel: (nodeId) => request('GET', nodePath('graph', nodeId), LevelViewSchema),
    getNode: (nodeId) => request('GET', nodePath('node', nodeId), NodeDetailsSchema),
    getSource: (nodeId) => request('GET', nodePath('source', nodeId), NodeSourceSchema),
    saveLayout: (levelId, positions) =>
      request('PUT', nodePath('layout', levelId), SaveLayoutResultSchema, { positions }),
    resetLayout: (levelId) =>
      request('DELETE', nodePath('layout', levelId), SaveLayoutResultSchema),
  };
}
