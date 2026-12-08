import { startLocalServer } from './local-server';

/**
 * `pnpm canvas <folder>`: serves one project folder in local mode, whatever
 * `FLOWCODE_MODE` says.
 */
startLocalServer({ env: process.env, args: process.argv.slice(2) }).catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
