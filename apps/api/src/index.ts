import cors from '@fastify/cors';
import Fastify from 'fastify';

import { registerPypiRoutes } from './routes/pypi-routes';

const PORT = Number(process.env.FLOWCODE_API_PORT) || 3001;

async function start(): Promise<void> {
  const app = Fastify({ logger: true });

  await app.register(cors, { origin: true });

  app.get('/api/v1/health', () => ({ success: true, data: { status: 'ok' } }));

  // Register route modules
  registerPypiRoutes(app);

  await app.listen({ port: PORT, host: '0.0.0.0' });
}

start().catch((err: unknown) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
