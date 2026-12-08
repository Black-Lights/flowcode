import { Suspense, lazy, useEffect, useState } from 'react';

import { APP_MODE } from '@flowcode/types';
import type { AppMode } from '@flowcode/types';

import { CodeApiError, SESSION_TOKEN_REQUIRED, createCodeApi } from '../../lib/code-api';
import { MODE_STORAGE_KEY } from '../../lib/code-theme';
import { forgetSessionToken, takeTokenFromAddress } from '../../lib/session-token';

// Loaded only in local mode, so the hosted app does not download the code canvas.
const CodeCanvasShell = lazy(() =>
  import('./CodeCanvasShell').then((module) => ({ default: module.CodeCanvasShell })),
);

// ============================================================
//  Types
// ============================================================

interface ModeGateProps {
  /** The hosted app: login and the pipeline builder. */
  readonly children: React.ReactNode;
}

/** What the page shows: nothing yet, the hosted app, the canvas, or a request for the link. */
const GATE = {
  ASKING: 'asking',
  CLOUD: 'cloud',
  LOCAL: 'local',
  /** A local server answered, and it wants the token of its current run. */
  LOCKED: 'locked',
} as const;

type Gate = (typeof GATE)[keyof typeof GATE];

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

/**
 * Asks the server which mode it runs in.
 * @returns `locked` when a local server refuses the request for want of its session token.
 */
async function askServer(): Promise<Gate> {
  try {
    const health = await createCodeApi().getHealth();
    return health.mode === APP_MODE.LOCAL ? GATE.LOCAL : GATE.CLOUD;
  } catch (error) {
    // Only a local server asks for a session token, so the refusal itself names the mode.
    if (error instanceof CodeApiError && error.code === SESSION_TOKEN_REQUIRED) return GATE.LOCKED;
    return GATE.CLOUD;
  }
}

// ============================================================
//  Component
// ============================================================

/**
 * Asks the server which mode it runs in. A local server gets the code canvas; a hosted
 * server, or one that cannot be reached, gets the app as it was.
 *
 * A local server answers only a page that carries the token of its current run. The token
 * arrives in the link the server prints; it is taken from the address here, before the
 * first request.
 */
export const ModeGate = ({ children }: ModeGateProps) => {
  const [gate, setGate] = useState<Gate>(GATE.ASKING);

  useEffect(() => {
    let cancelled = false;
    const ask = (): void => {
      takeTokenFromAddress();
      void askServer().then((found) => {
        if (cancelled) return;
        // A token the server refuses belongs to an earlier run of it.
        if (found === GATE.LOCKED) forgetSessionToken();
        rememberMode(found === GATE.CLOUD ? APP_MODE.CLOUD : APP_MODE.LOCAL);
        setGate(found);
      });
    };
    ask();

    // The link can also be pasted into a page that is already open and waiting for it.
    const onHashChange = (): void => {
      if (takeTokenFromAddress()) ask();
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      cancelled = true;
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  // The answer comes from this machine in a few milliseconds: until then the page keeps
  // the ground index.html gave it, with nothing drawn on it.
  if (gate === GATE.ASKING) return null;
  if (gate === GATE.CLOUD) return <>{children}</>;
  if (gate === GATE.LOCKED) return <SessionLinkNeeded />;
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

/**
 * Shown when a local server is running and this tab does not hold its session token.
 * It says what is missing and where to find it.
 */
const SessionLinkNeeded = () => (
  <main className="cc flex h-dvh items-center px-6">
    <div className="mx-auto max-w-[62ch]">
      <h1 className="text-[20px] font-semibold text-cc-ink">
        Open this canvas from its session link
      </h1>
      <p className="mt-3 text-[16px] text-cc-ink">
        FlowCode is serving a project on this machine. It can read and change that project, so it
        answers only a page that carries the token of the current server run, and this tab does not
        have it.
      </p>
      <p className="mt-3 text-[16px] text-cc-ink">
        The terminal where <code className="font-cc-code">pnpm canvas</code> was started printed a
        link that ends in <code className="font-cc-code">#token=</code> and a long code. Open that
        link, or paste it into this tab.
      </p>
      <p className="mt-3 text-cc-ink-2">
        The token is new every time the server starts, so a link from an earlier run no longer
        works.
      </p>
    </div>
  </main>
);
