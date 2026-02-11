import type { FastifyInstance } from 'fastify';

// ============================================================
//  PyPI Proxy Routes
// ============================================================

/**
 * Registers PyPI proxy routes on the Fastify instance.
 * Proxies requests to https://pypi.org to avoid CORS issues from the browser.
 * @param app - The Fastify application instance.
 */
export const registerPypiRoutes = (app: FastifyInstance): void => {
  /**
   * GET /api/v1/pypi/search/:package
   * Proxies a package lookup to the PyPI JSON API.
   */
  app.get<{ Params: { package: string } }>(
    '/api/v1/pypi/search/:package',
    async (request, reply) => {
      const packageName = request.params.package;

      if (!packageName || packageName.trim().length === 0) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Package name is required.',
          },
        });
      }

      try {
        const response = await fetch(
          `https://pypi.org/pypi/${encodeURIComponent(packageName)}/json`,
        );

        if (!response.ok) {
          return await reply.status(404).send({
            success: false,
            error: {
              code: 'PACKAGE_NOT_FOUND',
              message: `Package '${packageName}' not found on PyPI`,
            },
          });
        }

        const data = (await response.json()) as { info: Record<string, unknown> };

        return await reply.send({ success: true, data: { info: data.info } });
      } catch {
        return reply.status(502).send({
          success: false,
          error: { code: 'PYPI_ERROR', message: 'Failed to query PyPI' },
        });
      }
    },
  );
};
