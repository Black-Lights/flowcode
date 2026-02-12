// apps/api/src/routes/files.ts
// File management routes — upload, download, list, delete, preview

import type { FastifyInstance } from 'fastify';

import type { FileService } from '../services/file-service';

// ============================================================
//  Types
// ============================================================

interface AuthenticatedUser {
  readonly id: string;
  readonly tier: string;
}

// ============================================================
//  Route Registration
// ============================================================

/**
 * Registers file management routes under /api/v1/files.
 *
 * @param app - Fastify instance
 * @param fileService - File service with S3 + DB operations
 */
export const registerFileRoutes = (app: FastifyInstance, fileService: FileService): void => {
  // ── List user files ─────────────────────────────────────

  app.get('/api/v1/files', async (request, reply) => {
    const user = (request as unknown as { user: AuthenticatedUser }).user;
    const files = await fileService.list(user.id);
    return reply.send({ success: true, data: files });
  });

  // ── Upload (multipart) ─────────────────────────────────

  app.post('/api/v1/files/upload', async (request, reply) => {
    const user = (request as unknown as { user: AuthenticatedUser }).user;

    const data = await (
      request as unknown as {
        file: () => Promise<
          | {
              filename: string;
              mimetype: string;
              toBuffer: () => Promise<Buffer>;
            }
          | undefined
        >;
      }
    ).file();

    if (!data) {
      return reply
        .status(400)
        .send({ success: false, error: { code: 'NO_FILE', message: 'No file provided' } });
    }

    const buffer = await data.toBuffer();
    const file = await fileService.upload(user.id, user.tier, data.filename, data.mimetype, buffer);

    return reply.status(201).send({ success: true, data: file });
  });

  // ── Download ────────────────────────────────────────────

  app.get('/api/v1/files/:id', async (request, reply) => {
    const user = (request as unknown as { user: AuthenticatedUser }).user;
    const { id } = request.params as { id: string };

    const { data, file } = await fileService.download(user.id, id);

    return reply
      .header('content-type', file.mimeType)
      .header('content-disposition', `attachment; filename="${file.originalName}"`)
      .send(data);
  });

  // ── Delete ──────────────────────────────────────────────

  app.delete('/api/v1/files/:id', async (request, reply) => {
    const user = (request as unknown as { user: AuthenticatedUser }).user;
    const { id } = request.params as { id: string };

    await fileService.remove(user.id, id);

    return reply.send({ success: true, data: { deleted: true } });
  });

  // ── Rename ─────────────────────────────────────────────

  app.put('/api/v1/files/:id/rename', async (request, reply) => {
    const user = (request as unknown as { user: AuthenticatedUser }).user;
    const { id } = request.params as { id: string };
    const body = request.body as { name?: string } | undefined;

    if (!body?.name || typeof body.name !== 'string' || body.name.trim().length === 0) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Name is required' },
      });
    }

    const file = await fileService.rename(user.id, id, body.name.trim());
    return reply.send({ success: true, data: file });
  });

  // ── Copy ───────────────────────────────────────────────

  app.post('/api/v1/files/:id/copy', async (request, reply) => {
    const user = (request as unknown as { user: AuthenticatedUser }).user;
    const { id } = request.params as { id: string };

    const file = await fileService.copy(user.id, id);
    return reply.status(201).send({ success: true, data: file });
  });

  // ── Preview ─────────────────────────────────────────────

  app.get('/api/v1/files/:id/preview', async (request, reply) => {
    const user = (request as unknown as { user: AuthenticatedUser }).user;
    const { id } = request.params as { id: string };

    const preview = await fileService.getPreview(user.id, id);

    return reply.send({ success: true, data: preview });
  });

  // ── Storage usage ───────────────────────────────────────

  app.get('/api/v1/files/storage', async (request, reply) => {
    const user = (request as unknown as { user: AuthenticatedUser }).user;
    const usage = await fileService.getStorageUsage(user.id, user.tier);
    return reply.send({ success: true, data: usage });
  });
};
