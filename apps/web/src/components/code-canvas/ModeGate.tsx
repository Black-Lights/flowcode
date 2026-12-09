import { Suspense, lazy, useEffect, useRef, useState } from 'react';

import { APP_MODE } from '@flowcode/types';
import type { AppMode } from '@flowcode/types';

import { CodeApiError, SESSION_TOKEN_REQUIRED, createCodeApi } from '../../lib/code-api';
import type { CodeApi } from '../../lib/code-api';
import { MODE_STORAGE_KEY } from '../../lib/code-theme';
import { isPipelineHash } from '../../lib/local-mode';
import { forgetSessionToken, takeTokenFromAddress } from '../../lib/session-token';

import { BUTTON } from './controls';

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
  /**
   * The pipeline builder as local mode shows it, at `#/pipeline`: with no login, working
   * on the open project folder.
   */
  readonly pipelineCanvas?: React.ReactNode;
}

/**
 * What the page shows: nothing yet, the hosted app, the canvas, a request for the link, or
 * how to start the server.
 */
export const GATE = {
  ASKING: 'asking',
  CLOUD: 'cloud',
  LOCAL: 'local',
  /** A local server answered, and it wants the token of its current run. */
  LOCKED: 'locked',
  /** No server answered. */
  UNREACHABLE: 'unreachable',
} as const;

export type Gate = (typeof GATE)[keyof typeof GATE];

/** How often a page with no server asks again. */
const RETRY_MS = 3000;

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
 * @param api - The client. Replaced in tests.
 * @returns `locked` when a local server refuses the request for want of its session
 *   token, and `unreachable` when nothing that is a FlowCode server answers.
 */
export async function askServer(api: Pick<CodeApi, 'getHealth'> = createCodeApi()): Promise<Gate> {
  try {
    const health = await api.getHealth();
    return health.mode === APP_MODE.LOCAL ? GATE.LOCAL : GATE.CLOUD;
  } catch (error) {
    // Only a local server asks for a session token, so the refusal itself names the mode.
    if (error instanceof CodeApiError && error.code === SESSION_TOKEN_REQUIRED) return GATE.LOCKED;
    // Anything else (no connection, the dev server's proxy error, an answer that is not
    // FlowCode's) means there is no server to work with. Showing the pipeline builder
    // then would only lead to a login that cannot work.
    return GATE.UNREACHABLE;
  }
}

// ============================================================
//  Component
// ============================================================

/**
 * Asks the server which mode it runs in. A local server gets the code canvas and a hosted
 * server the app as it was. When no server answers, the page says how to start one.
 *
 * A local server answers only a page that carries the token of its current run. The token
 * arrives in the link the server prints; it is taken from the address here, before the
 * first request.
 */
export const ModeGate = ({ children, pipelineCanvas }: ModeGateProps) => {
  const [gate, setGate] = useState<Gate>(GATE.ASKING);
  // In local mode the address says which of the two canvases is open.
  const [onPipeline, setOnPipeline] = useState(() => isPipelineHash(window.location.hash));
  useEffect(() => {
    const onHashChange = (): void => {
      setOnPipeline(isPipelineHash(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);
  const askAgain = useRef<() => void>(() => undefined);

  // A page that found no server asks again by itself, while its tab is on screen, and
  // opens when the server is up. No other state of the gate repeats anything.
  useEffect(() => {
    if (gate !== GATE.UNREACHABLE) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') askAgain.current();
    }, RETRY_MS);
    return () => {
      clearInterval(timer);
    };
  }, [gate]);

  useEffect(() => {
    let cancelled = false;
    const ask = (): void => {
      takeTokenFromAddress();
      void askServer().then((found) => {
        if (cancelled) return;
        // A token the server refuses belongs to an earlier run of it.
        if (found === GATE.LOCKED) forgetSessionToken();
        // With no server the mode is unknown: the ground of the last visit is kept.
        if (found !== GATE.UNREACHABLE) {
          rememberMode(found === GATE.CLOUD ? APP_MODE.CLOUD : APP_MODE.LOCAL);
        }
        setGate(found);
      });
    };
    ask();
    askAgain.current = ask;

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
  if (gate === GATE.UNREACHABLE) {
    return (
      <ServerNotRunning
        onCheck={() => {
          askAgain.current();
        }}
      />
    );
  }
  if (onPipeline && pipelineCanvas !== undefined) return <>{pipelineCanvas}</>;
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
  <main className="cc h-dvh overflow-auto px-[8vw] pt-[14vh]">
    <div className="max-w-[62ch]">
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

/** True when the page is served from this machine, where the server would run too. */
function isThisMachine(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]' ||
    hostname.endsWith('.localhost')
  );
}

const COMMAND = 'block rounded-[2px] border border-cc-rule bg-cc-sheet px-3 py-2 font-cc-code';

/**
 * Shown when no FlowCode server answers. On the user's own machine it says which command
 * starts one; the page opens by itself when the server is up.
 */
const ServerNotRunning = ({ onCheck }: { readonly onCheck: () => void }) => {
  const local = isThisMachine(window.location.hostname);
  return (
    <main className="cc h-dvh overflow-auto px-[8vw] pt-[14vh]">
      <div className="max-w-[62ch]">
        <h1 className="text-[20px] font-semibold text-cc-ink">
          {local ? 'The FlowCode server is not running' : 'The FlowCode server does not answer'}
        </h1>
        {local ? (
          <>
            <p className="mt-3 text-[16px] text-cc-ink">
              This page is the interface only. It asks a server on this machine for the project, and
              nothing answers.
            </p>
            <p className="mt-4 text-[16px] text-cc-ink">
              To open a folder as a code canvas, run this in a terminal and open the link it prints:
            </p>
            <code className={`mt-2 text-[16px] text-cc-ink ${COMMAND}`}>
              flowcode &lt;folder&gt;
            </code>
            <p className="mt-4 text-[16px] text-cc-ink">
              Where the <code>flowcode</code> command is not installed yet, run it from the FlowCode
              repository:
            </p>
            <code className={`mt-2 text-[16px] text-cc-ink ${COMMAND}`}>
              node bin/flowcode.mjs &lt;folder&gt;
            </code>
            <p className="mt-4 text-[16px] text-cc-ink">
              For the pipeline builder with accounts, start the hosted server instead. It needs its
              database:
            </p>
            <code className={`mt-2 text-[16px] text-cc-ink ${COMMAND}`}>pnpm --filter api dev</code>
          </>
        ) : (
          <p className="mt-3 text-[16px] text-cc-ink">
            The page loaded, and the server behind it did not answer. Nothing is lost; the page
            needs the server to go on.
          </p>
        )}
        <p className="mt-4 text-cc-ink-2">
          This page asks again every few seconds and opens when the server answers.
        </p>
        <button type="button" className={`mt-3 ${BUTTON}`} onClick={onCheck}>
          Ask now
        </button>
      </div>
    </main>
  );
};
