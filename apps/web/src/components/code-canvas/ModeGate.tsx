import { Suspense, lazy, useEffect, useState } from 'react';

import { APP_MODE } from '@flowcode/types';
import type { AppMode } from '@flowcode/types';

import { createCodeApi } from '../../lib/code-api';

// Loaded only in local mode, so the hosted app does not download the code canvas.
const CodeCanvasShell = lazy(() =>
  import('./CodeCanvasShell').then((module) => ({ default: module.CodeCanvasShell })),
);

// ============================================================
//  Props
// ============================================================

interface ModeGateProps {
  /** The hosted app: login and the pipeline builder. */
  readonly children: React.ReactNode;
}

// ============================================================
//  Component
// ============================================================

/**
 * Asks the server which mode it runs in. A local server gets the code canvas; a hosted
 * server, or one that cannot be reached, gets the app as it was.
 */
export const ModeGate = ({ children }: ModeGateProps) => {
  const [mode, setMode] = useState<AppMode | null>(null);

  useEffect(() => {
    let cancelled = false;
    void createCodeApi()
      .getHealth()
      .then((health) => health.mode)
      .catch((): AppMode => APP_MODE.CLOUD)
      .then((found) => {
        if (!cancelled) setMode(found);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (mode === null) return <Splash text="Starting…" />;
  if (mode === APP_MODE.CLOUD) return <>{children}</>;
  return (
    <Suspense fallback={<Splash text="Loading the code canvas…" />}>
      <CodeCanvasShell />
    </Suspense>
  );
};

const Splash = ({ text }: { readonly text: string }) => (
  <div className="flex min-h-screen items-center justify-center bg-surface text-sm text-secondary">
    {text}
  </div>
);
