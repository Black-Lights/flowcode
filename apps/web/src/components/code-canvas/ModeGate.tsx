import { Suspense, lazy, useEffect, useState } from 'react';

import { APP_MODE } from '@flowcode/types';
import type { AppMode } from '@flowcode/types';

import { createCodeApi } from '../../lib/code-api';
import { MODE_STORAGE_KEY } from '../../lib/code-theme';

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

/**
 * Remembers the mode for the next visit: `index.html` reads it before the first paint, so
 * a page last opened in local mode starts on the canvas's own ground.
 */
function rememberMode(mode: AppMode): void {
  if (mode === APP_MODE.LOCAL) document.documentElement.setAttribute('data-mode', mode);
  else document.documentElement.removeAttribute('data-mode');
  try {
    window.localStorage.setItem(MODE_STORAGE_KEY, mode);
  } catch {
    // Storage can be blocked; the next visit then starts on the default ground.
  }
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
        if (cancelled) return;
        rememberMode(found);
        setMode(found);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // The answer comes from this machine in a few milliseconds: until then the page keeps
  // the ground index.html gave it, with nothing drawn on it.
  if (mode === null) return null;
  if (mode === APP_MODE.CLOUD) return <>{children}</>;
  return (
    <Suspense
      fallback={
        <p role="status" className="cc flex h-dvh items-center justify-center text-cc-ink-2">
          Loading the code canvas
        </p>
      }
    >
      <CodeCanvasShell />
    </Suspense>
  );
};
