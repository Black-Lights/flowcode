import { describe, expect, it } from 'vitest';

import {
  AuthenticationError,
  AuthorizationError,
  FileValidationError,
  FlowCodeError,
  StorageQuotaExceededError,
} from '../errors';

describe('Phase 2A error classes', () => {
  it('AuthenticationError has correct defaults', () => {
    const error = new AuthenticationError();
    expect(error.name).toBe('AuthenticationError');
    expect(error.code).toBe('AUTHENTICATION_ERROR');
    expect(error.message).toBe('Authentication required');
    expect(error).toBeInstanceOf(FlowCodeError);
    expect(error).toBeInstanceOf(Error);
  });

  it('AuthenticationError accepts custom message', () => {
    const error = new AuthenticationError('Session expired');
    expect(error.message).toBe('Session expired');
    expect(error.code).toBe('AUTHENTICATION_ERROR');
  });

  it('AuthenticationError accepts context', () => {
    const error = new AuthenticationError('Invalid token', { tokenType: 'bearer' });
    expect(error.context).toEqual({ tokenType: 'bearer' });
  });

  it('AuthorizationError has correct defaults', () => {
    const error = new AuthorizationError();
    expect(error.name).toBe('AuthorizationError');
    expect(error.code).toBe('AUTHORIZATION_ERROR');
    expect(error.message).toBe('Insufficient permissions');
    expect(error).toBeInstanceOf(FlowCodeError);
  });

  it('AuthorizationError accepts custom message and context', () => {
    const error = new AuthorizationError('Admin only', { requiredRole: 'admin' });
    expect(error.message).toBe('Admin only');
    expect(error.context).toEqual({ requiredRole: 'admin' });
  });

  it('StorageQuotaExceededError formats message correctly', () => {
    const bytesUsed = 105 * 1024 * 1024; // 105 MB
    const bytesLimit = 100 * 1024 * 1024; // 100 MB
    const error = new StorageQuotaExceededError(bytesUsed, bytesLimit);

    expect(error.name).toBe('StorageQuotaExceededError');
    expect(error.code).toBe('STORAGE_QUOTA_EXCEEDED');
    expect(error.bytesUsed).toBe(bytesUsed);
    expect(error.bytesLimit).toBe(bytesLimit);
    expect(error.message).toContain('105MB');
    expect(error.message).toContain('100MB');
    expect(error).toBeInstanceOf(FlowCodeError);
  });

  it('StorageQuotaExceededError includes context', () => {
    const error = new StorageQuotaExceededError(200, 100);
    expect(error.context).toEqual({ bytesUsed: 200, bytesLimit: 100 });
  });

  it('FileValidationError has correct code', () => {
    const error = new FileValidationError('Unsupported file type: .exe');
    expect(error.name).toBe('FileValidationError');
    expect(error.code).toBe('FILE_VALIDATION_ERROR');
    expect(error.message).toBe('Unsupported file type: .exe');
    expect(error).toBeInstanceOf(FlowCodeError);
  });

  it('FileValidationError accepts context', () => {
    const error = new FileValidationError('File too large', {
      maxSize: 50 * 1024 * 1024,
      actualSize: 60 * 1024 * 1024,
    });
    expect(error.context).toEqual({
      maxSize: 50 * 1024 * 1024,
      actualSize: 60 * 1024 * 1024,
    });
  });
});
