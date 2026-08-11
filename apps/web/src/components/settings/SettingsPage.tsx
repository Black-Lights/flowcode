// apps/web/src/components/settings/SettingsPage.tsx
import { useCallback } from 'react';

import { authClient } from '../../lib/auth-client';
import { useAuthStore } from '../../stores/auth-store';
import { useQuotaStore } from '../../stores/quota-store';

import { ApiKeysSection } from './ApiKeysSection';
import { AutonomySection } from './AutonomySection';

// ============================================================
//  Props
// ============================================================

interface SettingsPageProps {
  readonly onClose: () => void;
}

// ============================================================
//  Component
// ============================================================

export const SettingsPage = ({ onClose }: SettingsPageProps) => {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const creditsUsed = useQuotaStore((s) => s.creditsUsed);
  const creditsLimit = useQuotaStore((s) => s.creditsLimit);
  const tier = useQuotaStore((s) => s.tier);

  const handleLogout = useCallback(async () => {
    try {
      await authClient.signOut();
    } catch {
      // Best-effort signout
    }
    logout();
  }, [logout]);

  const usagePercent = creditsLimit > 0 ? Math.round((creditsUsed / creditsLimit) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto space-y-6 rounded-xl bg-surface p-8 shadow-lg">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-primary">Settings</h1>
          <button
            type="button"
            onClick={onClose}
            className="text-secondary transition-colors hover:text-primary"
          >
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Profile Section */}
        {user ? (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-primary">Profile</h2>
            <div className="flex items-center gap-4 rounded-lg bg-surface-elevated p-4">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name ?? 'User'}
                  className="h-12 w-12 rounded-full"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-primary text-lg font-bold text-primary">
                  {(user.name ?? user.email).charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-primary">{user.name ?? 'Unknown'}</p>
                <p className="truncate text-sm text-secondary">{user.email}</p>
              </div>
              <span className="rounded-full bg-accent-primary/20 px-3 py-1 text-xs font-medium text-accent-primary">
                {tier}
              </span>
            </div>
          </section>
        ) : (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-primary">Profile</h2>
            <p className="text-sm text-secondary">
              Not signed in. Sign in to track your usage and manage API keys.
            </p>
          </section>
        )}

        {/* Usage Section */}
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-primary">Usage</h2>
          <div className="space-y-2 rounded-lg bg-surface-elevated p-4">
            <div className="flex justify-between text-sm">
              <span className="text-secondary">AI Credits</span>
              <span className="text-primary">
                {creditsUsed} / {creditsLimit}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface">
              <div
                className="h-full rounded-full bg-accent transition-all"
                style={{ width: `${String(Math.min(usagePercent, 100))}%` }}
              />
            </div>
            <p className="text-xs text-muted">{String(usagePercent)}% used this period</p>
          </div>
        </section>

        {/* API Keys (BYOK) */}
        <ApiKeysSection />

        {/* Autonomy Settings */}
        <AutonomySection />

        {/* Logout */}
        {user && (
          <button
            type="button"
            onClick={() => {
              void handleLogout();
            }}
            className="w-full rounded-lg bg-error/10 px-4 py-3 text-sm font-medium text-error transition-colors hover:bg-error/20"
          >
            Sign Out
          </button>
        )}
      </div>
    </div>
  );
};
