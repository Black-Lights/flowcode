import { APP_MODE } from '@flowcode/types';
import type { AppMode } from '@flowcode/types';

/** Environment variable that selects the server mode. */
export const MODE_ENV = 'FLOWCODE_MODE';

/** Environment variable that names the project folder to open in local mode. */
export const PROJECT_ROOT_ENV = 'FLOWCODE_PROJECT_ROOT';

/** Environment variable with the comma-separated origins the web app is served from. */
export const TRUSTED_ORIGINS_ENV = 'FLOWCODE_TRUSTED_ORIGINS';

/** Origins of the web app's dev server, used when none are configured. */
export const DEFAULT_LOCAL_ORIGINS: readonly string[] = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

/**
 * Reads the server mode from the environment.
 * @param env - The process environment.
 * @returns `local` only when `FLOWCODE_MODE=local`; anything else is the hosted server.
 */
export function resolveAppMode(env: Record<string, string | undefined>): AppMode {
  return env[MODE_ENV]?.trim().toLowerCase() === APP_MODE.LOCAL ? APP_MODE.LOCAL : APP_MODE.CLOUD;
}

/**
 * Reads the list of origins the web app may call the API from.
 * @param env - The process environment.
 * @returns The configured origins, or the dev server's when none are set.
 */
export function resolveTrustedOrigins(env: Record<string, string | undefined>): string[] {
  const configured = (env[TRUSTED_ORIGINS_ENV] ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin !== '');
  return configured.length > 0 ? configured : [...DEFAULT_LOCAL_ORIGINS];
}
