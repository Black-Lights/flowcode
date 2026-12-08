import type { ZodType, ZodTypeDef } from 'zod';

import {
  HealthStatusSchema,
  IndexStatusSchema,
  LevelViewSchema,
  NodeDetailsSchema,
  NodeSourceSchema,
  SaveLayoutResultSchema,
  SaveSourceResultSchema,
  SearchResultSchema,
  SeenResultSchema,
} from '@flowcode/types';
import type {
  HealthStatus,
  IndexStatus,
  LevelPosition,
  LevelView,
  NodeDetails,
  NodeSource,
  SaveLayoutResult,
  SaveSourceResult,
  SearchResult,
  SeenResult,
} from '@flowcode/types';

import { readSessionToken } from './session-token';

// ============================================================
//  Types
// ============================================================

/** The calls the code canvas makes to the local API. Replaced by a fake in tests. */
export interface CodeApi {
  getHealth: () => Promise<HealthStatus>;
  getIndex: () => Promise<IndexStatus>;
  reindex: () => Promise<IndexStatus>;
  /**
   * One level. The ID is a node's, or a virtual group's.
   * @param groups - Ask for a large level as its virtual groups instead of all its blocks.
   */
  getLevel: (nodeId: string, groups?: boolean) => Promise<LevelView>;
  /** Searches the whole project by name and path. */
  search: (text: string, limit?: number) => Promise<SearchResult>;
  getNode: (nodeId: string) => Promise<NodeDetails>;
  getSource: (nodeId: string) => Promise<NodeSource>;
  saveLayout: (
    levelId: string,
    positions: Record<string, LevelPosition>,
  ) => Promise<SaveLayoutResult>;
  /**
   * Writes the edited file of a node. Fails with code `SOURCE_CONFLICT`, and the file on
   * disk in `details`, when the file changed since `baseHash` was read.
   */
  saveSource: (nodeId: string, text: string, baseHash: string) => Promise<SaveSourceResult>;
  /**
   * Marks changes as looked at: those in one node or group, or all of them with null.
   */
  markSeen: (nodeId: string | null) => Promise<SeenResult>;
  /** @param groups - Forget where the level's groups were put, not where its blocks were. */
  resetLayout: (levelId: string, groups?: boolean) => Promise<SaveLayoutResult>;
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** An error answer from the API, or an answer that does not have the expected shape. */
export class CodeApiError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
    /** What the server sent with the error, unchecked. */
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'CodeApiError';
  }
}

// ============================================================
//  Client
// ============================================================

const BASE = '/api/v1';
const GROUPS_QUERY = '?view=groups';

/**
 * Builds the path of a route that takes a node ID. IDs hold `/`, `:` and `.`, so the ID
 * travels as one encoded path segment.
 */
export function nodePath(route: string, nodeId: string): string {
  return `${BASE}/${route}/${encodeURIComponent(nodeId)}`;
}

/** Error code of a request the local server refused for want of the session token. */
export const SESSION_TOKEN_REQUIRED = 'SESSION_TOKEN_REQUIRED';

/**
 * Creates the API client. Every answer is checked against its schema, so a server and a
 * web app that disagree on a shape fail loudly instead of drawing a wrong canvas.
 * @param fetcher - The fetch function. Replaced in tests.
 * @param getToken - Gives the session token of the local server, or null. Every request
 *   carries it when there is one.
 * @returns The client.
 */
export function createCodeApi(
  fetcher: Fetch = (input, init) => fetch(input, init),
  getToken: () => string | null = readSessionToken,
): CodeApi {
  const request = async <T>(
    method: string,
    path: string,
    schema: ZodType<T, ZodTypeDef, unknown>,
    body?: unknown,
  ): Promise<T> => {
    let response: Response;
    try {
      const token = getToken();
      const headers: Record<string, string> = {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token === null ? {} : { Authorization: `Bearer ${token}` }),
      };
      response = await fetcher(path, {
        method,
        ...(Object.keys(headers).length === 0 ? {} : { headers }),
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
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
      error?: { code?: string; message?: string; details?: unknown };
    } | null;
    if (!envelope?.success) {
      throw new CodeApiError(
        envelope?.error?.message ?? 'The request failed',
        envelope?.error?.code ?? 'UNKNOWN',
        response.status,
        envelope?.error?.details,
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
    getLevel: (nodeId, groups = false) =>
      request('GET', nodePath('graph', nodeId) + (groups ? GROUPS_QUERY : ''), LevelViewSchema),
    search: (text, limit) =>
      request(
        'GET',
        `${BASE}/search?q=${encodeURIComponent(text)}` +
          (limit === undefined ? '' : `&limit=${String(limit)}`),
        SearchResultSchema,
      ),
    getNode: (nodeId) => request('GET', nodePath('node', nodeId), NodeDetailsSchema),
    getSource: (nodeId) => request('GET', nodePath('source', nodeId), NodeSourceSchema),
    saveLayout: (levelId, positions) =>
      request('PUT', nodePath('layout', levelId), SaveLayoutResultSchema, { positions }),
    saveSource: (nodeId, text, baseHash) =>
      request('PUT', nodePath('source', nodeId), SaveSourceResultSchema, { text, baseHash }),
    markSeen: (nodeId) =>
      request(
        'POST',
        nodeId === null ? `${BASE}/seen` : nodePath('seen', nodeId),
        SeenResultSchema,
      ),
    resetLayout: (levelId, groups = false) =>
      request(
        'DELETE',
        nodePath('layout', levelId) + (groups ? GROUPS_QUERY : ''),
        SaveLayoutResultSchema,
      ),
  };
}
