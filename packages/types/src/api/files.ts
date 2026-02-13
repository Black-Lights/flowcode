// packages/types/src/api/files.ts
import { z } from 'zod';

// ============================================================
//  File Type Whitelist
// ============================================================

export const ALLOWED_FILE_TYPES = {
  CSV: 'text/csv',
  JSON: 'application/json',
  PARQUET: 'application/octet-stream',
  XLSX: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  TXT: 'text/plain',
  PYTHON: 'text/x-python',
  PICKLE: 'application/octet-stream',
  HDF5: 'application/x-hdf5',
} as const;

export const ALLOWED_EXTENSIONS = [
  '.csv',
  '.json',
  '.parquet',
  '.xlsx',
  '.txt',
  '.py',
  '.pkl',
  '.h5',
] as const;

export type AllowedExtension = (typeof ALLOWED_EXTENSIONS)[number];

// ============================================================
//  Max Upload Size
// ============================================================

/** Maximum single file upload size in bytes (50 MB). */
export const MAX_UPLOAD_SIZE_BYTES = 50 * 1024 * 1024;

// ============================================================
//  Storage Quotas (per tier, in bytes)
// ============================================================

export const STORAGE_QUOTA = {
  free: 100 * 1024 * 1024, // 100 MB
  pro: 1024 * 1024 * 1024, // 1 GB
  team: 10 * 1024 * 1024 * 1024, // 10 GB
  'self-hosted': Infinity,
} as const;

// ============================================================
//  Workspace File Interface
// ============================================================

export interface WorkspaceFile {
  readonly id: string;
  readonly userId: string;
  readonly filename: string;
  readonly originalName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly s3Key: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export const WorkspaceFileSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  filename: z.string().min(1),
  originalName: z.string().min(1),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  s3Key: z.string().min(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

// ============================================================
//  Upload Request
// ============================================================

export interface UploadRequest {
  readonly filename: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
}

export const UploadRequestSchema = z.object({
  filename: z.string().min(1).max(255),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().positive().max(MAX_UPLOAD_SIZE_BYTES),
});

// ============================================================
//  URL Reference
// ============================================================

export interface UrlReference {
  readonly url: string;
  readonly filename: string;
  readonly downloadTimeoutMs: number;
  readonly maxSizeBytes: number;
}

export const UrlReferenceSchema = z.object({
  url: z.string().url(),
  filename: z.string().min(1).max(255),
  downloadTimeoutMs: z.number().int().positive().default(30_000),
  maxSizeBytes: z
    .number()
    .int()
    .positive()
    .default(500 * 1024 * 1024),
});

// ============================================================
//  Storage Usage
// ============================================================

export interface StorageUsage {
  readonly userId: string;
  readonly bytesUsed: number;
  readonly bytesLimit: number;
  readonly fileCount: number;
}

export const StorageUsageSchema = z.object({
  userId: z.string().min(1),
  bytesUsed: z.number().int().nonnegative(),
  bytesLimit: z.number().int().positive(),
  fileCount: z.number().int().nonnegative(),
});

// ============================================================
//  File Preview (for CSV/JSON)
// ============================================================

export interface FilePreview {
  readonly fileId: string;
  readonly previewType: 'csv' | 'json' | 'text';
  readonly content: string;
  readonly totalRows: number | null;
  readonly columns: readonly string[] | null;
  readonly truncated: boolean;
}

export const FilePreviewSchema = z.object({
  fileId: z.string().min(1),
  previewType: z.enum(['csv', 'json', 'text']),
  content: z.string(),
  totalRows: z.number().int().nonnegative().nullable(),
  columns: z.array(z.string()).nullable(),
  truncated: z.boolean(),
});
