import { APP_MODE } from '@flowcode/types';

import { resolveAppMode } from './config/mode';

/**
 * Entry point. `FLOWCODE_MODE=local` serves one project folder with no accounts; anything
 * else starts the hosted server. Each mode is imported only when chosen, so local mode
 * never loads the database, auth or storage clients.
 */
async function main(): Promise<void> {
  if (resolveAppMode(process.env) === APP_MODE.LOCAL) {
    const { startLocalServer } = await import('./local/local-server');
    await startLocalServer({ env: process.env, args: process.argv.slice(2) });
    return;
  }
  const { startCloudServer } = await import('./cloud-server');
  await startCloudServer();
}

main().catch((err: unknown) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
