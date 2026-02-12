// apps/api/src/services/file-service.ts
// S3-compatible file storage for user workspaces

import {
    DeleteObjectCommand,
    GetObjectCommand,
    PutObjectCommand,
    type S3Client,
} from '@aws-sdk/client-s3';
import { nanoid } from 'nanoid';

import type { StorageUsage, WorkspaceFile } from '@flowcode/types';
import {
    ALLOWED_EXTENSIONS,
    FileValidationError,
    MAX_UPLOAD_SIZE_BYTES,
    STORAGE_QUOTA,
    StorageQuotaExceededError,
} from '@flowcode/types';

import type { PrismaClient } from '../generated/prisma/client';

// ============================================================
//  Types
// ============================================================

export interface FileServiceDeps {
  readonly prisma: PrismaClient;
  readonly s3: S3Client;
  readonly bucket: string;
}

export interface FileService {
  readonly upload: (
    userId: string,
    tier: string,
    filename: string,
    mimeType: string,
    data: Buffer,
  ) => Promise<WorkspaceFile>;
  readonly download: (
    userId: string,
    fileId: string,
  ) => Promise<{ data: Buffer; file: WorkspaceFile }>;
  readonly remove: (userId: string, fileId: string) => Promise<void>;
  readonly list: (userId: string) => Promise<readonly WorkspaceFile[]>;
  readonly rename: (userId: string, fileId: string, newName: string) => Promise<WorkspaceFile>;
  readonly copy: (userId: string, fileId: string) => Promise<WorkspaceFile>;
  readonly getStorageUsage: (userId: string, tier: string) => Promise<StorageUsage>;
  readonly getPreview: (
    userId: string,
    fileId: string,
  ) => Promise<{
    content: string;
    totalRows: number | null;
    columns: readonly string[] | null;
    truncated: boolean;
  }>;
}

// ============================================================
//  Helpers
// ============================================================

const validateUpload = (filename: string, sizeBytes: number): void => {
  const ext = filename.slice(filename.lastIndexOf('.')).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(ext as (typeof ALLOWED_EXTENSIONS)[number])) {
    throw new FileValidationError(
      `File type '${ext}' not allowed. Allowed: ${ALLOWED_EXTENSIONS.join(', ')}`,
      { extension: ext },
    );
  }
  if (sizeBytes > MAX_UPLOAD_SIZE_BYTES) {
    throw new FileValidationError(
      `File size ${String(Math.round(sizeBytes / 1024 / 1024))}MB exceeds ${String(MAX_UPLOAD_SIZE_BYTES / 1024 / 1024)}MB limit`,
      { sizeBytes, maxBytes: MAX_UPLOAD_SIZE_BYTES },
    );
  }
};

const toWorkspaceFile = (record: {
  id: string;
  userId: string;
  filename: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  s3Key: string;
  createdAt: Date;
  updatedAt: Date;
}): WorkspaceFile => ({
  id: record.id,
  userId: record.userId,
  filename: record.filename,
  originalName: record.originalName,
  mimeType: record.mimeType,
  sizeBytes: record.sizeBytes,
  s3Key: record.s3Key,
  createdAt: record.createdAt.toISOString(),
  updatedAt: record.updatedAt.toISOString(),
});

// ============================================================
//  Factory
// ============================================================

/**
 * Creates a file service backed by S3-compatible storage and Prisma.
 *
 * @param deps - Prisma client, S3 client, and bucket name
 * @returns FileService with upload/download/remove/list/getPreview
 */
export const createFileService = (deps: FileServiceDeps): FileService => {
  const { prisma, s3, bucket } = deps;

  const service: FileService = {
    async upload(userId, tier, filename, mimeType, data) {
      // Validate file type + size
      validateUpload(filename, data.length);

      // Check storage quota
      const usage = await service.getStorageUsage(userId, tier);
      if (usage.bytesUsed + data.length > usage.bytesLimit) {
        throw new StorageQuotaExceededError(usage.bytesUsed + data.length, usage.bytesLimit);
      }

      // Upload to S3
      const fileId = nanoid(10);
      const s3Key = `${userId}/${fileId}/${filename}`;

      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: s3Key,
          Body: data,
          ContentType: mimeType,
        }),
      );

      // Record in database
      const record = await prisma.workspaceFile.create({
        data: {
          id: fileId,
          userId,
          filename,
          originalName: filename,
          mimeType,
          sizeBytes: data.length,
          s3Key,
        },
      });

      return toWorkspaceFile(record);
    },

    async download(userId, fileId) {
      const file = await prisma.workspaceFile.findFirst({
        where: { id: fileId, userId },
      });

      if (!file) {
        throw new FileValidationError('File not found', { fileId });
      }

      const response = await s3.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: file.s3Key,
        }),
      );

      const chunks: Uint8Array[] = [];
      if (response.Body) {
        for await (const chunk of response.Body as AsyncIterable<Uint8Array>) {
          chunks.push(chunk);
        }
      }
      const data = Buffer.concat(chunks);

      return { data, file: toWorkspaceFile(file) };
    },

    async remove(userId, fileId) {
      const file = await prisma.workspaceFile.findFirst({
        where: { id: fileId, userId },
      });

      if (!file) {
        throw new FileValidationError('File not found', { fileId });
      }

      // Delete from S3
      await s3.send(
        new DeleteObjectCommand({
          Bucket: bucket,
          Key: file.s3Key,
        }),
      );

      // Delete from database
      await prisma.workspaceFile.delete({ where: { id: fileId } });
    },

    async list(userId) {
      const files = await prisma.workspaceFile.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      });

      return files.map(toWorkspaceFile);
    },

    async rename(userId, fileId, newName) {
      const file = await prisma.workspaceFile.findFirst({
        where: { id: fileId, userId },
      });
      if (!file) {
        throw new FileValidationError('File not found', { fileId });
      }

      // Copy object to new S3 key, delete old key
      const newS3Key = `${userId}/${fileId}/${newName}`;
      const oldData = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: file.s3Key }));
      const chunks: Uint8Array[] = [];
      if (oldData.Body) {
        for await (const chunk of oldData.Body as AsyncIterable<Uint8Array>) {
          chunks.push(chunk);
        }
      }
      await s3.send(
        new PutObjectCommand({ Bucket: bucket, Key: newS3Key, Body: Buffer.concat(chunks), ContentType: file.mimeType }),
      );
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: file.s3Key }));

      const updated = await prisma.workspaceFile.update({
        where: { id: fileId },
        data: { filename: newName, originalName: newName, s3Key: newS3Key },
      });
      return toWorkspaceFile(updated);
    },

    async copy(userId, fileId) {
      const file = await prisma.workspaceFile.findFirst({
        where: { id: fileId, userId },
      });
      if (!file) {
        throw new FileValidationError('File not found', { fileId });
      }

      // Download the original file
      const response = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: file.s3Key }));
      const chunks: Uint8Array[] = [];
      if (response.Body) {
        for await (const chunk of response.Body as AsyncIterable<Uint8Array>) {
          chunks.push(chunk);
        }
      }
      const data = Buffer.concat(chunks);

      // Generate new file entry
      const ext = file.originalName.slice(file.originalName.lastIndexOf('.'));
      const baseName = file.originalName.slice(0, file.originalName.lastIndexOf('.'));
      const copyName = `${baseName} (copy)${ext}`;
      const newFileId = nanoid(10);
      const newS3Key = `${userId}/${newFileId}/${copyName}`;

      await s3.send(
        new PutObjectCommand({ Bucket: bucket, Key: newS3Key, Body: data, ContentType: file.mimeType }),
      );

      const record = await prisma.workspaceFile.create({
        data: {
          id: newFileId,
          userId,
          filename: copyName,
          originalName: copyName,
          mimeType: file.mimeType,
          sizeBytes: data.length,
          s3Key: newS3Key,
        },
      });

      return toWorkspaceFile(record);
    },

    async getStorageUsage(userId, tier) {
      const agg = await prisma.workspaceFile.aggregate({
        where: { userId },
        _sum: { sizeBytes: true },
        _count: true,
      });

      const bytesLimit =
        tier in STORAGE_QUOTA
          ? STORAGE_QUOTA[tier as keyof typeof STORAGE_QUOTA]
          : STORAGE_QUOTA.free;

      return {
        userId,
        bytesUsed: agg._sum.sizeBytes ?? 0,
        bytesLimit,
        fileCount: agg._count,
      };
    },

    async getPreview(userId, fileId) {
      const { data, file } = await service.download(userId, fileId);
      const text = data.toString('utf8');

      // CSV preview: column names + first 100 rows
      if (file.mimeType === 'text/csv' || file.filename.endsWith('.csv')) {
        const lines = text.split('\n');
        const columns = lines[0]?.split(',').map((c) => c.trim().replace(/^"|"$/g, '')) ?? null;
        const previewLines = lines.slice(0, 101).join('\n');
        return {
          fileId,
          previewType: 'csv' as const,
          content: previewLines,
          totalRows: lines.length - 1, // minus header
          columns,
          truncated: lines.length > 101,
        };
      }

      // JSON preview: pretty-print first 10KB
      if (file.mimeType === 'application/json' || file.filename.endsWith('.json')) {
        try {
          const parsed = JSON.parse(text) as unknown;
          const pretty = JSON.stringify(parsed, null, 2);
          return {
            fileId,
            previewType: 'json' as const,
            content: pretty.slice(0, 10_240),
            totalRows: Array.isArray(parsed) ? parsed.length : null,
            columns: null,
            truncated: pretty.length > 10_240,
          };
        } catch {
          return {
            fileId,
            previewType: 'json' as const,
            content: text.slice(0, 10_240),
            totalRows: null,
            columns: null,
            truncated: true,
          };
        }
      }

      // Text fallback
      return {
        fileId,
        previewType: 'text' as const,
        content: text.slice(0, 10_240),
        totalRows: null,
        columns: null,
        truncated: text.length > 10_240,
      };
    },
  };

  return service;
};
