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
        const { data: session } = await authClient.getSession();
        if (session?.user) {
          const raw = session.user as unknown as Record<string, unknown>;
          const user: FlowCodeUser = {
            id: session.user.id,
            email: session.user.email,
            name: session.user.name ?? null,
            avatarUrl: (raw['image'] as string) ?? null,
            tier: (raw['tier'] as string) ?? 'free',
            role: (raw['role'] as string) ?? 'user',
            createdAt: String(raw['createdAt'] ?? new Date().toISOString()),
            updatedAt: String(raw['updatedAt'] ?? new Date().toISOString()),
          };
          setUser(user);
        } else {
          setUser(null);
        }
      } catch {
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
