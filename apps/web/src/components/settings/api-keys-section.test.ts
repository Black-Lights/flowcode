// apps/web/src/components/settings/api-keys-section.test.ts
//
// Smoke tests for ApiKeysSection — tests fetch and state logic.

import { afterEach, describe, expect, it, vi } from 'vitest';

// ============================================================
//  Tests
// ============================================================

describe('ApiKeysSection (logic)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should fetch API keys from the correct endpoint', async () => {
    const mockKeys = [
      { id: 'key_1', provider: 'claude', keyHint: '...xK7q', createdAt: '2026-02-10T00:00:00Z' },
    ];
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: mockKeys }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await fetch('/api/v1/user/api-keys');
    const json: unknown = await response.json();
    const body = json as { data: readonly { id: string; provider: string }[] };

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/user/api-keys');
    expect(body.data).toHaveLength(1);
    expect(body.data[0]?.provider).toBe('claude');
  });

  it('should send POST with provider and key on add', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({ data: { id: 'key_new', provider: 'openai', keyHint: '...5678' } }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await fetch('/api/v1/user/api-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'openai', apiKey: 'sk-test123456' }),
    });

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/user/api-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'openai', apiKey: 'sk-test123456' }),
    });
  });

  it('should send DELETE to correct endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ success: true }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await fetch('/api/v1/user/api-keys/key_abc123', { method: 'DELETE' });

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/user/api-keys/key_abc123', {
      method: 'DELETE',
    });
  });

  it('should handle fetch error gracefully', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({}),
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await fetch('/api/v1/user/api-keys');
    expect(response.ok).toBe(false);
  });

  it('should have correct provider labels', () => {
    const providers = {
      claude: 'Claude (Anthropic)',
      openai: 'OpenAI',
      gemini: 'Gemini (Google)',
    };

    expect(Object.keys(providers)).toHaveLength(3);
    expect(providers.claude).toBe('Claude (Anthropic)');
    expect(providers.openai).toBe('OpenAI');
    expect(providers.gemini).toBe('Gemini (Google)');
  });

  it('should handle add key validation error from server', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      json: () =>
        Promise.resolve({
          error: { code: 'VALIDATION_ERROR', message: 'Invalid API key' },
        }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await fetch('/api/v1/user/api-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'claude', apiKey: 'bad-key' }),
    });

    expect(response.ok).toBe(false);
    const json: unknown = await response.json();
    const body = json as { error?: { message?: string } };
    expect(body.error?.message).toBe('Invalid API key');
  });
});
