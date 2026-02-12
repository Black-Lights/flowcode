// apps/web/src/components/settings/ApiKeysSection.tsx

import { useCallback, useEffect, useState } from 'react';

// ============================================================
//  Types
// ============================================================

interface ApiKeyInfo {
  readonly id: string;
  readonly provider: string;
  readonly keyHint: string;
  readonly createdAt: string;
}

interface ApiKeysSectionProps {
  readonly className?: string;
}

// ============================================================
//  Constants
// ============================================================

const PROVIDERS = ['claude', 'openai', 'gemini'] as const;

const PROVIDER_LABELS: Readonly<Record<string, string>> = {
  claude: 'Claude (Anthropic)',
  openai: 'OpenAI',
  gemini: 'Gemini (Google)',
};

// ============================================================
//  Component
// ============================================================

export const ApiKeysSection = ({ className = '' }: ApiKeysSectionProps) => {
  const [keys, setKeys] = useState<readonly ApiKeyInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [serverKeyConfigured, setServerKeyConfigured] = useState<boolean | null>(null);
  const [serverModel, setServerModel] = useState<string | null>(null);

  // Add key form state
  const [provider, setProvider] = useState<string>(PROVIDERS[0]);
  const [apiKey, setApiKey] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // -------------------------------------------------------
  //  Fetch keys
  // -------------------------------------------------------

  const fetchKeys = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/v1/user/api-keys', { credentials: 'include' });
      if (!response.ok) throw new Error('Failed to load API keys');
      const json: unknown = await response.json();
      const body = json as { data: readonly ApiKeyInfo[] };
      setKeys(body.data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchKeys();

    // Fetch server key status (lightweight, no DB needed)
    const fetchStatus = async () => {
      try {
        const res = await fetch('/api/v1/ai/status', { credentials: 'include' });
        if (res.ok) {
          const json: unknown = await res.json();
          const body = json as { data: { serverKeyConfigured: boolean; model: string | null } };
          setServerKeyConfigured(body.data.serverKeyConfigured);
          setServerModel(body.data.model);
        }
      } catch {
        // Server unreachable — ignore
      }
    };
    void fetchStatus();
  }, [fetchKeys]);

  // -------------------------------------------------------
  //  Add key
  // -------------------------------------------------------

  const handleAddKey = useCallback(async () => {
    if (!apiKey.trim()) return;

    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch('/api/v1/user/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ provider, apiKey }),
      });
      if (!response.ok) {
        const json: unknown = await response.json();
        const err = json as { error?: { message?: string } };
        throw new Error(err.error?.message ?? 'Failed to add API key');
      }
      setApiKey('');
      setSuccess(`${PROVIDER_LABELS[provider] ?? provider} key saved successfully`);
      await fetchKeys();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setSaving(false);
    }
  }, [apiKey, provider, fetchKeys]);

  // -------------------------------------------------------
  //  Delete key
  // -------------------------------------------------------

  const handleDelete = useCallback(
    async (id: string) => {
      setError(null);
      setSuccess(null);
      try {
        const response = await fetch(`/api/v1/user/api-keys/${id}`, {
          method: 'DELETE',
          credentials: 'include',
        });
        if (!response.ok) throw new Error('Failed to delete API key');
        setDeleteConfirmId(null);
        setSuccess('API key removed');
        await fetchKeys();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unknown error');
      }
    },
    [fetchKeys],
  );

  const handleProviderChange = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
    setProvider(e.target.value);
  }, []);

  const handleApiKeyChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setApiKey(e.target.value);
  }, []);

  // -------------------------------------------------------
  //  Render
  // -------------------------------------------------------

  return (
    <section className={`space-y-3 ${className}`}>
      <h2 className="text-lg font-semibold text-primary">API Keys (BYOK)</h2>

      {/* Server key status banner */}
      {serverKeyConfigured !== null && (
        <div
          className={`rounded-lg px-3 py-2 text-sm ${
            serverKeyConfigured
              ? 'bg-emerald-500/10 text-emerald-400'
              : 'bg-amber-500/10 text-amber-400'
          }`}
        >
          {serverKeyConfigured ? (
            <>
              <span className="font-medium">Server key active</span>
              {serverModel && <span className="text-muted"> — {serverModel}</span>}
              <span className="block text-xs text-muted mt-0.5">
                The server has a Claude API key configured via environment variable. AI features
                work without adding a personal key below.
              </span>
            </>
          ) : (
            <>
              <span className="font-medium">No server key configured</span>
              <span className="block text-xs text-muted mt-0.5">
                Add your own API key below to enable AI features.
              </span>
            </>
          )}
        </div>
      )}

      {/* Status messages */}
      {error && <div className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">{error}</div>}
      {success && (
        <div className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-400">
          {success}
        </div>
      )}

      {/* Existing keys */}
      <div className="space-y-2 rounded-lg bg-surface-elevated p-4">
        {loading && <p className="text-sm text-secondary">Loading keys…</p>}

        {!loading && keys.length === 0 && (
          <p className="text-sm text-muted">
            No API keys configured. Add one below to use your own provider keys.
          </p>
        )}

        {keys.map((key) => (
          <div key={key.id} className="flex items-center justify-between rounded-md bg-surface p-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-primary">
                {PROVIDER_LABELS[key.provider] ?? key.provider}
              </p>
              <p className="text-xs text-muted">
                {key.keyHint} · Added {new Date(key.createdAt).toLocaleDateString()}
              </p>
            </div>
            {deleteConfirmId === key.id ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void handleDelete(key.id);
                  }}
                  className="rounded bg-error/20 px-2 py-1 text-xs text-error hover:bg-error/30"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteConfirmId(null);
                  }}
                  className="rounded bg-surface-secondary px-2 py-1 text-xs text-secondary hover:bg-surface"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmId(key.id);
                }}
                className="text-xs text-secondary transition-colors hover:text-error"
              >
                Remove
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Add key form */}
      <div className="space-y-3 rounded-lg bg-surface-elevated p-4">
        <h3 className="text-sm font-medium text-primary">Add API Key</h3>
        <div className="flex gap-2">
          <select
            value={provider}
            onChange={handleProviderChange}
            className="rounded-md bg-surface px-3 py-2 text-sm text-primary"
          >
            {PROVIDERS.map((p) => (
              <option key={p} value={p}>
                {PROVIDER_LABELS[p]}
              </option>
            ))}
          </select>
          <input
            type="password"
            value={apiKey}
            onChange={handleApiKeyChange}
            placeholder="Paste your API key"
            className="min-w-0 flex-1 rounded-md bg-surface px-3 py-2 text-sm text-primary placeholder-muted"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            void handleAddKey();
          }}
          disabled={saving || !apiKey.trim()}
          className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-accent/80 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? 'Validating…' : 'Save Key'}
        </button>
      </div>
    </section>
  );
};
