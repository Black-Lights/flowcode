import { describe, expect, it } from 'vitest';

import {
  ALLOWED_EXTENSIONS,
  FilePreviewSchema,
  MAX_UPLOAD_SIZE_BYTES,
  STORAGE_QUOTA,
  StorageUsageSchema,
  UploadRequestSchema,
  UrlReferenceSchema,
  WorkspaceFileSchema,
} from './files';

describe('file schemas', () => {
  it('validates a valid WorkspaceFile', () => {
    const file = {
      id: 'file123456',
      userId: 'user123456',
      filename: 'data.csv',
      originalName: 'my_data.csv',
      mimeType: 'text/csv',
      sizeBytes: 1024,
      s3Key: 'user123456/file123456/data.csv',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    expect(WorkspaceFileSchema.parse(file)).toEqual(file);
  });

  it('rejects WorkspaceFile with negative size', () => {
    const file = {
      id: 'file123456',
      userId: 'user123456',
      filename: 'data.csv',
      originalName: 'my_data.csv',
      mimeType: 'text/csv',
      sizeBytes: -100,
      s3Key: 'user123456/file123456/data.csv',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    expect(() => WorkspaceFileSchema.parse(file)).toThrow();
  });

  it('validates a valid UploadRequest', () => {
    const req = {
      filename: 'report.csv',
      mimeType: 'text/csv',
      sizeBytes: 5000,
    };
    expect(UploadRequestSchema.parse(req)).toEqual(req);
  });

  it('rejects UploadRequest exceeding max size', () => {
    const req = {
      filename: 'large.csv',
      mimeType: 'text/csv',
      sizeBytes: MAX_UPLOAD_SIZE_BYTES + 1,
    };
    expect(() => UploadRequestSchema.parse(req)).toThrow();
  });

  it('validates a valid UrlReference', () => {
    const ref = {
      url: 'https://example.com/data.csv',
      filename: 'remote_data.csv',
    };
    const result = UrlReferenceSchema.parse(ref);
    expect(result.url).toBe(ref.url);
    expect(result.filename).toBe(ref.filename);
    expect(result.downloadTimeoutMs).toBe(30_000);
  });

  it('rejects UrlReference with invalid URL', () => {
    const ref = {
      url: 'not-a-url',
      filename: 'data.csv',
    };
    expect(() => UrlReferenceSchema.parse(ref)).toThrow();
  });

  it('validates StorageUsage', () => {
    const usage = {
      userId: 'user123456',
      bytesUsed: 50 * 1024 * 1024,
      bytesLimit: 100 * 1024 * 1024,
      fileCount: 5,
    };
    expect(StorageUsageSchema.parse(usage)).toEqual(usage);
  });

  it('validates FilePreview for CSV', () => {
    const preview = {
      fileId: 'file123456',
      previewType: 'csv' as const,
      content: 'col1,col2\nval1,val2',
      totalRows: 100,
      columns: ['col1', 'col2'],
      truncated: true,
    };
    expect(FilePreviewSchema.parse(preview)).toEqual(preview);
  });

  it('validates FilePreview with null columns for text', () => {
    const preview = {
      fileId: 'file123456',
      previewType: 'text' as const,
      content: 'Hello world',
      totalRows: null,
      columns: null,
      truncated: false,
    };
    expect(FilePreviewSchema.parse(preview)).toEqual(preview);
  });

  it('has correct STORAGE_QUOTA values', () => {
    expect(STORAGE_QUOTA.free).toBe(100 * 1024 * 1024);
    expect(STORAGE_QUOTA.pro).toBe(1024 * 1024 * 1024);
    expect(STORAGE_QUOTA.team).toBe(10 * 1024 * 1024 * 1024);
    expect(STORAGE_QUOTA['self-hosted']).toBe(Infinity);
  });

  it('has correct MAX_UPLOAD_SIZE_BYTES', () => {
    expect(MAX_UPLOAD_SIZE_BYTES).toBe(50 * 1024 * 1024);
  });

  it('has expected allowed extensions', () => {
    expect(ALLOWED_EXTENSIONS).toContain('.csv');
    expect(ALLOWED_EXTENSIONS).toContain('.json');
    expect(ALLOWED_EXTENSIONS).toContain('.py');
    expect(ALLOWED_EXTENSIONS).toContain('.parquet');
    expect(ALLOWED_EXTENSIONS.length).toBe(8);
  });
});
