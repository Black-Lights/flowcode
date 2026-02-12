// apps/api/src/services/file-service.test.ts
/* eslint-disable @typescript-eslint/require-await */

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FileValidationError, STORAGE_QUOTA, StorageQuotaExceededError } from '@flowcode/types';

import type { FileServiceDeps } from './file-service';
import { createFileService } from './file-service';

// ============================================================
//  Mock S3 + Prisma
// ============================================================

const createMockS3 = () => ({
  send: vi.fn().mockResolvedValue({}),
});

const createMockPrisma = () => ({
  workspaceFile: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    delete: vi.fn(),
    aggregate: vi.fn(),
  },
});

const createDeps = (overrides?: Partial<{ s3: unknown; prisma: unknown }>): FileServiceDeps => {
  const s3 = overrides?.s3 ?? createMockS3();
  const prisma = overrides?.prisma ?? createMockPrisma();
  return {
    s3: s3 as FileServiceDeps['s3'],
    prisma: prisma as FileServiceDeps['prisma'],
    bucket: 'test-bucket',
  };
};

const makeDbRecord = (overrides?: Partial<Record<string, unknown>>) => ({
  id: 'abc1234567',
  userId: 'user_01',
  filename: 'data.csv',
  originalName: 'data.csv',
  mimeType: 'text/csv',
  sizeBytes: 1024,
  s3Key: 'user_01/abc1234567/data.csv',
  createdAt: new Date('2025-07-01T00:00:00Z'),
  updatedAt: new Date('2025-07-01T00:00:00Z'),
  ...overrides,
});

// ============================================================
//  Tests
// ============================================================

describe('FileService', () => {
  let mockS3: ReturnType<typeof createMockS3>;
  let mockPrisma: ReturnType<typeof createMockPrisma>;

  beforeEach(() => {
    mockS3 = createMockS3();
    mockPrisma = createMockPrisma();
  });

  // ── Upload ──────────────────────────────────────────────

  describe('upload', () => {
    it('uploads a valid CSV file', async () => {
      const record = makeDbRecord();
      mockPrisma.workspaceFile.create.mockResolvedValue(record);
      mockPrisma.workspaceFile.aggregate.mockResolvedValue({
        _sum: { sizeBytes: 0 },
        _count: 0,
      });

      const svc = createFileService({
        s3: mockS3,
        prisma: mockPrisma,
        bucket: 'b',
      } as unknown as FileServiceDeps);
      const result = await svc.upload(
        'user_01',
        'free',
        'data.csv',
        'text/csv',
        Buffer.from('a,b\n1,2'),
      );

      expect(result.filename).toBe('data.csv');
      expect(result.createdAt).toBe('2025-07-01T00:00:00.000Z');
      expect(mockS3.send).toHaveBeenCalledTimes(1);
      expect(mockPrisma.workspaceFile.create).toHaveBeenCalledTimes(1);
    });

    it('rejects disallowed file extension', async () => {
      const svc = createFileService(createDeps({ s3: mockS3, prisma: mockPrisma }));

      await expect(
        svc.upload('user_01', 'free', 'script.exe', 'application/octet-stream', Buffer.from('x')),
      ).rejects.toThrow(FileValidationError);
    });

    it('rejects files exceeding 50MB', async () => {
      const svc = createFileService(createDeps({ s3: mockS3, prisma: mockPrisma }));
      const hugeBuffer = Buffer.alloc(51 * 1024 * 1024);

      await expect(
        svc.upload('user_01', 'free', 'big.csv', 'text/csv', hugeBuffer),
      ).rejects.toThrow(FileValidationError);
    });

    it('rejects when storage quota is exceeded', async () => {
      mockPrisma.workspaceFile.aggregate.mockResolvedValue({
        _sum: { sizeBytes: STORAGE_QUOTA.free - 10 },
        _count: 5,
      });

      const svc = createFileService(createDeps({ s3: mockS3, prisma: mockPrisma }));

      await expect(
        svc.upload('user_01', 'free', 'data.csv', 'text/csv', Buffer.alloc(100)),
      ).rejects.toThrow(StorageQuotaExceededError);
    });

    it('allows upload within pro quota', async () => {
      const record = makeDbRecord({ sizeBytes: 500 * 1024 * 1024 });
      mockPrisma.workspaceFile.create.mockResolvedValue(record);
      mockPrisma.workspaceFile.aggregate.mockResolvedValue({
        _sum: { sizeBytes: 500 * 1024 * 1024 },
        _count: 10,
      });

      const svc = createFileService(createDeps({ s3: mockS3, prisma: mockPrisma }));
      // Pro tier = 1GB, 500MB used + small file = OK
      const result = await svc.upload('user_01', 'pro', 'data.csv', 'text/csv', Buffer.from('x'));
      expect(result.filename).toBe('data.csv');
    });
  });

  // ── Download ────────────────────────────────────────────

  describe('download', () => {
    it('downloads an existing file', async () => {
      const record = makeDbRecord();
      mockPrisma.workspaceFile.findFirst.mockResolvedValue(record);

      // S3 Body as async iterable
      const body = {
        async *[Symbol.asyncIterator]() {
          yield Buffer.from('hello,world');
        },
      };
      mockS3.send.mockResolvedValue({ Body: body });

      const svc = createFileService(createDeps({ s3: mockS3, prisma: mockPrisma }));
      const { data, file } = await svc.download('user_01', 'abc1234567');

      expect(data.toString()).toBe('hello,world');
      expect(file.id).toBe('abc1234567');
    });

    it('throws when file not found', async () => {
      mockPrisma.workspaceFile.findFirst.mockResolvedValue(null);

      const svc = createFileService(createDeps({ s3: mockS3, prisma: mockPrisma }));
      await expect(svc.download('user_01', 'missing')).rejects.toThrow(FileValidationError);
    });
  });

  // ── Remove ──────────────────────────────────────────────

  describe('remove', () => {
    it('deletes from S3 and database', async () => {
      mockPrisma.workspaceFile.findFirst.mockResolvedValue(makeDbRecord());
      mockPrisma.workspaceFile.delete.mockResolvedValue(makeDbRecord());

      const svc = createFileService(createDeps({ s3: mockS3, prisma: mockPrisma }));
      await svc.remove('user_01', 'abc1234567');

      expect(mockS3.send).toHaveBeenCalledTimes(1);
      expect(mockPrisma.workspaceFile.delete).toHaveBeenCalledWith({
        where: { id: 'abc1234567' },
      });
    });

    it('throws when removing nonexistent file', async () => {
      mockPrisma.workspaceFile.findFirst.mockResolvedValue(null);
      const svc = createFileService(createDeps({ s3: mockS3, prisma: mockPrisma }));
      await expect(svc.remove('user_01', 'nope')).rejects.toThrow(FileValidationError);
    });
  });

  // ── List ────────────────────────────────────────────────

  describe('list', () => {
    it('returns files sorted by creation date', async () => {
      mockPrisma.workspaceFile.findMany.mockResolvedValue([
        makeDbRecord({ id: 'file_1', filename: 'a.csv' }),
        makeDbRecord({ id: 'file_2', filename: 'b.json' }),
      ]);

      const svc = createFileService(createDeps({ s3: mockS3, prisma: mockPrisma }));
      const files = await svc.list('user_01');

      expect(files).toHaveLength(2);
      expect(files[0]?.filename).toBe('a.csv');
      expect(files[1]?.filename).toBe('b.json');
    });
  });

  // ── Storage Usage ───────────────────────────────────────

  describe('getStorageUsage', () => {
    it('returns correct usage for free tier', async () => {
      mockPrisma.workspaceFile.aggregate.mockResolvedValue({
        _sum: { sizeBytes: 5_000_000 },
        _count: 3,
      });

      const svc = createFileService(createDeps({ s3: mockS3, prisma: mockPrisma }));
      const usage = await svc.getStorageUsage('user_01', 'free');

      expect(usage.bytesUsed).toBe(5_000_000);
      expect(usage.bytesLimit).toBe(STORAGE_QUOTA.free);
      expect(usage.fileCount).toBe(3);
    });

    it('falls back to free quota for unknown tier', async () => {
      mockPrisma.workspaceFile.aggregate.mockResolvedValue({
        _sum: { sizeBytes: 0 },
        _count: 0,
      });

      const svc = createFileService(createDeps({ s3: mockS3, prisma: mockPrisma }));
      const usage = await svc.getStorageUsage('user_01', 'unknown-tier');
      expect(usage.bytesLimit).toBe(STORAGE_QUOTA.free);
    });
  });

  // ── Preview ─────────────────────────────────────────────

  describe('getPreview', () => {
    it('parses CSV headers and content', async () => {
      const csvContent = 'name,age,city\nAlice,30,NYC\nBob,25,LA';
      const record = makeDbRecord({ mimeType: 'text/csv' });
      mockPrisma.workspaceFile.findFirst.mockResolvedValue(record);

      const body = {
        async *[Symbol.asyncIterator]() {
          yield Buffer.from(csvContent);
        },
      };
      mockS3.send.mockResolvedValue({ Body: body });

      const svc = createFileService(createDeps({ s3: mockS3, prisma: mockPrisma }));
      const preview = await svc.getPreview('user_01', 'abc1234567');

      expect(preview.columns).toEqual(['name', 'age', 'city']);
      expect(preview.totalRows).toBe(2);
      expect(preview.truncated).toBe(false);
    });

    it('pretty-prints JSON preview', async () => {
      const jsonContent = JSON.stringify([{ x: 1 }, { x: 2 }]);
      const record = makeDbRecord({ mimeType: 'application/json', filename: 'data.json' });
      mockPrisma.workspaceFile.findFirst.mockResolvedValue(record);

      const body = {
        async *[Symbol.asyncIterator]() {
          yield Buffer.from(jsonContent);
        },
      };
      mockS3.send.mockResolvedValue({ Body: body });

      const svc = createFileService(createDeps({ s3: mockS3, prisma: mockPrisma }));
      const preview = await svc.getPreview('user_01', 'abc1234567');

      expect(preview.totalRows).toBe(2);
      expect(preview.content).toContain('"x": 1');
    });

    it('falls back to text for unknown mime types', async () => {
      const textContent = 'hello world';
      const record = makeDbRecord({ mimeType: 'text/plain', filename: 'notes.txt' });
      mockPrisma.workspaceFile.findFirst.mockResolvedValue(record);

      const body = {
        async *[Symbol.asyncIterator]() {
          yield Buffer.from(textContent);
        },
      };
      mockS3.send.mockResolvedValue({ Body: body });

      const svc = createFileService(createDeps({ s3: mockS3, prisma: mockPrisma }));
      const preview = await svc.getPreview('user_01', 'abc1234567');

      expect(preview.content).toBe('hello world');
      expect(preview.totalRows).toBeNull();
      expect(preview.columns).toBeNull();
    });
  });
});
