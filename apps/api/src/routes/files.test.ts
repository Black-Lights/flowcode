// apps/api/src/routes/files.test.ts
/* eslint-disable @typescript-eslint/require-await */

import Fastify from 'fastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FileValidationError, StorageQuotaExceededError } from '@flowcode/types';

import { registerFileRoutes } from './files';

// ============================================================
//  Mocks
// ============================================================

const createMockFileService = () => ({
  list: vi.fn().mockResolvedValue([]),
  upload: vi.fn(),
  download: vi.fn(),
  remove: vi.fn(),
  getStorageUsage: vi.fn(),
  getPreview: vi.fn(),
  rename: vi.fn(),
  copy: vi.fn(),
});

const mockUser = { id: 'user_01', tier: 'free' };

const buildApp = async (fileService: ReturnType<typeof createMockFileService>) => {
  const app = Fastify();

  // Inject fake authenticated user
  app.addHook('preHandler', async (request) => {
    (request as unknown as { user: typeof mockUser }).user = mockUser;
  });

  registerFileRoutes(app, fileService);
  return app;
};

// ============================================================
//  Tests
// ============================================================

describe('File Routes', () => {
  let mockFileService: ReturnType<typeof createMockFileService>;

  beforeEach(() => {
    mockFileService = createMockFileService();
  });

  // ── GET /api/v1/files ───────────────────────────────────

  describe('GET /api/v1/files', () => {
    it('returns a list of files', async () => {
      const files = [
        { id: 'f1', filename: 'data.csv', sizeBytes: 1024 },
        { id: 'f2', filename: 'config.json', sizeBytes: 512 },
      ];
      mockFileService.list.mockResolvedValue(files);

      const app = await buildApp(mockFileService);
      const res = await app.inject({ method: 'GET', url: '/api/v1/files' });
      const body = JSON.parse(res.body) as { success: boolean; data: unknown[] };

      expect(res.statusCode).toBe(200);
      expect(body.success).toBe(true);
      expect(body.data).toHaveLength(2);
      expect(mockFileService.list).toHaveBeenCalledWith('user_01');
    });
  });

  // ── POST /api/v1/files/upload ───────────────────────────

  describe('POST /api/v1/files/upload', () => {
    it('uploads a file via multipart', async () => {
      const uploaded = {
        id: 'f_new',
        filename: 'sales.csv',
        mimeType: 'text/csv',
        sizeBytes: 100,
      };
      mockFileService.upload.mockResolvedValue(uploaded);

      const app = await buildApp(mockFileService);

      // Simulate multipart by patching request.file
      app.addHook('preHandler', async (request) => {
        (request as unknown as { file: () => Promise<unknown> }).file = () =>
          Promise.resolve({
            filename: 'sales.csv',
            mimetype: 'text/csv',
            toBuffer: () => Promise.resolve(Buffer.from('a,b\n1,2')),
          });
      });

      const res = await app.inject({ method: 'POST', url: '/api/v1/files/upload' });
      const body = JSON.parse(res.body) as { success: boolean; data: { id: string } };

      expect(res.statusCode).toBe(201);
      expect(body.success).toBe(true);
      expect(body.data.id).toBe('f_new');
    });

    it('returns 400 when no file provided', async () => {
      const app = await buildApp(mockFileService);

      // Patch request.file to return undefined
      app.addHook('preHandler', async (request) => {
        (request as unknown as { file: () => Promise<undefined> }).file = () =>
          Promise.resolve(undefined);
      });

      const res = await app.inject({ method: 'POST', url: '/api/v1/files/upload' });
      const body = JSON.parse(res.body) as { success: boolean; error: { code: string } };

      expect(res.statusCode).toBe(400);
      expect(body.error.code).toBe('NO_FILE');
    });

    it('propagates FileValidationError from service', async () => {
      mockFileService.upload.mockRejectedValue(new FileValidationError('Bad extension'));

      const app = Fastify();
      app.setErrorHandler(async (error, _req, reply) => {
        if (error instanceof FileValidationError) {
          return reply.status(400).send({
            success: false,
            error: { code: 'FILE_VALIDATION_ERROR', message: error.message },
          });
        }
        return reply
          .status(500)
          .send({ success: false, error: { code: 'INTERNAL', message: 'Internal error' } });
      });
      app.addHook('preHandler', async (request) => {
        (request as unknown as { user: typeof mockUser }).user = mockUser;
        (request as unknown as { file: () => Promise<unknown> }).file = () =>
          Promise.resolve({
            filename: 'bad.exe',
            mimetype: 'application/octet-stream',
            toBuffer: () => Promise.resolve(Buffer.from('x')),
          });
      });
      registerFileRoutes(app, mockFileService);

      const res = await app.inject({ method: 'POST', url: '/api/v1/files/upload' });
      const body = JSON.parse(res.body) as { success: boolean; error: { code: string } };

      expect(res.statusCode).toBe(400);
      expect(body.error.code).toBe('FILE_VALIDATION_ERROR');
    });

    it('propagates StorageQuotaExceededError from service', async () => {
      mockFileService.upload.mockRejectedValue(
        new StorageQuotaExceededError(200_000_000, 100_000_000),
      );

      const app = Fastify();
      app.setErrorHandler(async (error, _req, reply) => {
        if (error instanceof StorageQuotaExceededError) {
          return reply.status(413).send({
            success: false,
            error: { code: 'STORAGE_QUOTA_EXCEEDED', message: error.message },
          });
        }
        return reply
          .status(500)
          .send({ success: false, error: { code: 'INTERNAL', message: 'Internal error' } });
      });
      app.addHook('preHandler', async (request) => {
        (request as unknown as { user: typeof mockUser }).user = mockUser;
        (request as unknown as { file: () => Promise<unknown> }).file = () =>
          Promise.resolve({
            filename: 'data.csv',
            mimetype: 'text/csv',
            toBuffer: () => Promise.resolve(Buffer.alloc(100)),
          });
      });
      registerFileRoutes(app, mockFileService);

      const res = await app.inject({ method: 'POST', url: '/api/v1/files/upload' });
      const body = JSON.parse(res.body) as { success: boolean; error: { code: string } };

      expect(res.statusCode).toBe(413);
      expect(body.error.code).toBe('STORAGE_QUOTA_EXCEEDED');
    });
  });

  // ── GET /api/v1/files/:id ───────────────────────────────

  describe('GET /api/v1/files/:id', () => {
    it('downloads a file with correct headers', async () => {
      mockFileService.download.mockResolvedValue({
        data: Buffer.from('csv,content'),
        file: { id: 'f1', mimeType: 'text/csv', originalName: 'data.csv' },
      });

      const app = await buildApp(mockFileService);
      const res = await app.inject({ method: 'GET', url: '/api/v1/files/f1' });

      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toBe('text/csv');
      expect(res.headers['content-disposition']).toContain('data.csv');
    });

    it('returns 404 when file not found', async () => {
      mockFileService.download.mockRejectedValue(new FileValidationError('File not found'));

      const app = Fastify();
      app.setErrorHandler(async (error, _req, reply) => {
        if (error instanceof FileValidationError && error.message.includes('not found')) {
          return reply.status(404).send({
            success: false,
            error: { code: 'NOT_FOUND', message: error.message },
          });
        }
        return reply
          .status(500)
          .send({ success: false, error: { code: 'INTERNAL', message: 'Internal error' } });
      });
      app.addHook('preHandler', async (request) => {
        (request as unknown as { user: typeof mockUser }).user = mockUser;
      });
      registerFileRoutes(app, mockFileService);

      const res = await app.inject({ method: 'GET', url: '/api/v1/files/missing' });
      expect(res.statusCode).toBe(404);
    });
  });

  // ── DELETE /api/v1/files/:id ────────────────────────────

  describe('DELETE /api/v1/files/:id', () => {
    it('deletes a file', async () => {
      mockFileService.remove.mockResolvedValue(undefined);

      const app = await buildApp(mockFileService);
      const res = await app.inject({ method: 'DELETE', url: '/api/v1/files/f1' });
      const body = JSON.parse(res.body) as { success: boolean; data: { deleted: boolean } };

      expect(res.statusCode).toBe(200);
      expect(body.data.deleted).toBe(true);
      expect(mockFileService.remove).toHaveBeenCalledWith('user_01', 'f1');
    });
  });

  // ── GET /api/v1/files/:id/preview ───────────────────────

  describe('GET /api/v1/files/:id/preview', () => {
    it('returns CSV preview', async () => {
      mockFileService.getPreview.mockResolvedValue({
        content: 'name,age\nAlice,30',
        totalRows: 1,
        columns: ['name', 'age'],
        truncated: false,
      });

      const app = await buildApp(mockFileService);
      const res = await app.inject({ method: 'GET', url: '/api/v1/files/f1/preview' });
      const body = JSON.parse(res.body) as {
        success: boolean;
        data: { columns: string[]; totalRows: number };
      };

      expect(res.statusCode).toBe(200);
      expect(body.data.columns).toEqual(['name', 'age']);
      expect(body.data.totalRows).toBe(1);
    });
  });

  // ── GET /api/v1/files/storage ───────────────────────────

  describe('GET /api/v1/files/storage', () => {
    it('returns storage usage', async () => {
      mockFileService.getStorageUsage.mockResolvedValue({
        userId: 'user_01',
        bytesUsed: 5_000_000,
        bytesLimit: 100_000_000,
        fileCount: 3,
      });

      const app = await buildApp(mockFileService);
      const res = await app.inject({ method: 'GET', url: '/api/v1/files/storage' });
      const body = JSON.parse(res.body) as {
        success: boolean;
        data: { bytesUsed: number; fileCount: number };
      };

      expect(res.statusCode).toBe(200);
      expect(body.data.bytesUsed).toBe(5_000_000);
      expect(body.data.fileCount).toBe(3);
    });
  });
});
