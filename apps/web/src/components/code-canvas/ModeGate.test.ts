import { describe, expect, it } from 'vitest';

import { APP_MODE } from '@flowcode/types';
import type { HealthStatus } from '@flowcode/types';

import { CodeApiError, SESSION_TOKEN_REQUIRED } from '../../lib/code-api';

import { GATE, askServer } from './ModeGate';

const health = (mode: HealthStatus['mode']): HealthStatus =>
  ({ status: 'ok', mode }) as HealthStatus;

const failing = (error: unknown) => ({
  getHealth: () => Promise.reject(error instanceof Error ? error : new Error(String(error))),
});

describe('askServer', () => {
  it('opens the code canvas for a local server and the app for a hosted one', async () => {
    expect(await askServer({ getHealth: () => Promise.resolve(health(APP_MODE.LOCAL)) })).toBe(
      GATE.LOCAL,
    );
    expect(await askServer({ getHealth: () => Promise.resolve(health(APP_MODE.CLOUD)) })).toBe(
      GATE.CLOUD,
    );
  });

  it('asks for the session link when a local server refuses the request', async () => {
    const refused = new CodeApiError('token', SESSION_TOKEN_REQUIRED, 401);
    expect(await askServer(failing(refused))).toBe(GATE.LOCKED);
  });

  it('says the server is not running when nothing answers', async () => {
    const offline = new CodeApiError('Cannot reach the FlowCode server', 'UNREACHABLE', 0);
    expect(await askServer(failing(offline))).toBe(GATE.UNREACHABLE);
  });

  it('does not show the pipeline builder for a proxy error or a foreign answer', async () => {
    const proxy = new CodeApiError('The server answered 500 with no JSON', 'BAD_RESPONSE', 500);
    expect(await askServer(failing(proxy))).toBe(GATE.UNREACHABLE);
    expect(await askServer(failing(new Error('boom')))).toBe(GATE.UNREACHABLE);
  });
});
