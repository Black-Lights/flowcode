// apps/web/src/lib/api-client.ts
//
// Lightweight fetch wrapper for FlowCode API calls.

const BASE_URL =
  (import.meta as unknown as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL ??
  'http://localhost:3001';

/** Standard FlowCode API response shape. */
interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
}

/**
 * Performs a typed GET request against the FlowCode API.
 * @param path - API path (e.g. `/api/v1/quota`)
 * @returns Parsed response data
 * @throws Error if the response indicates failure
 */
export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`);
  const json: unknown = await res.json();
  const body = json as ApiResponse<T>;
  if (!body.success || !body.data) {
    throw new Error(body.error?.message ?? 'API request failed');
  }
  return body.data;
}

/**
 * Performs a typed POST request against the FlowCode API.
 * @param path - API path (e.g. `/api/v1/ai/generate-block`)
 * @param payload - Request body (JSON-serializable)
 * @returns Parsed response data
 * @throws Error if the response indicates failure
 */
export async function apiPost<T>(path: string, payload: unknown): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json: unknown = await res.json();
  const body = json as ApiResponse<T>;
  if (!body.success || !body.data) {
    throw new Error(body.error?.message ?? 'API request failed');
  }
  return body.data;
}
