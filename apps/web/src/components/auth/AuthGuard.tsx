// apps/web/src/components/auth/AuthGuard.tsx
import { useEffect } from 'react';

import type { FlowCodeUser } from '@flowcode/types';

import { authClient } from '../../lib/auth-client';
import { useAuthStore } from '../../stores/auth-store';

// ============================================================
//  Props
// ============================================================

interface AuthGuardProps {
  readonly children: React.ReactNode;
  readonly fallback: React.ReactNode;
}

// ============================================================
//  Component
// ============================================================

export const AuthGuard = ({ children, fallback }: AuthGuardProps) => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isLoading = useAuthStore((s) => s.isLoading);
  const setUser = useAuthStore((s) => s.setUser);
  const setLoading = useAuthStore((s) => s.setLoading);

  useEffect(() => {
    const checkSession = async () => {
      setLoading(true);
      try {
        // Race the session check against a timeout so the UI never gets stuck
        const SESSION_TIMEOUT_MS = 5_000;
        const timeout = new Promise<never>((_, reject) => {
          setTimeout(() => { reject(new Error('Session check timed out')); }, SESSION_TIMEOUT_MS);
        });

        const { data: session } = await Promise.race([
          authClient.getSession(),
          timeout,
        ]);

        if (session?.user) {
          const raw = session.user as unknown as Record<string, unknown>;
          const user: FlowCodeUser = {
            id: session.user.id,
            email: session.user.email,
            name: session.user.name || null,
            avatarUrl: typeof raw['image'] === 'string' ? raw['image'] : null,
            tier: typeof raw['tier'] === 'string' ? raw['tier'] : 'free',
            role: typeof raw['role'] === 'string' ? raw['role'] : 'user',
            createdAt: typeof raw['createdAt'] === 'string' ? raw['createdAt'] : new Date().toISOString(),
            updatedAt: typeof raw['updatedAt'] === 'string' ? raw['updatedAt'] : new Date().toISOString(),
          };
          setUser(user);
        } else {
          setUser(null);
        }
      } catch {
        // Backend unreachable or timeout — show login page
        setUser(null);
      }
    };

    void checkSession();
  }, [setUser, setLoading]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-secondary">Loading...</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
};
