import { beforeEach, describe, expect, it, vi } from 'vitest';

// ============================================================
//  Mock global fetch
// ============================================================

const mockFetch = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', mockFetch);
  mockFetch.mockReset();
});

// ============================================================
//  Helpers — inline route handler logic for testing
//  (We test the route registration logic directly.)
// ============================================================

/**
 * Simulates the core route handler logic from pypi-routes.ts.
 * Extracted for unit testing without Fastify server.
 */
const handlePypiSearch = async (packageName: string) => {
  if (!packageName || packageName.trim().length === 0) {
    return {
      statusCode: 400,
      body: {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Package name is required.' },
      },
    };
  }

  try {
    const response = await fetch(`https://pypi.org/pypi/${encodeURIComponent(packageName)}/json`);

    if (!response.ok) {
      return {
        statusCode: 404,
        body: {
          success: false,
          error: {
            code: 'PACKAGE_NOT_FOUND',
            message: `Package '${packageName}' not found on PyPI`,
          },
        },
      };
    }

    const data = (await response.json()) as { info: Record<string, unknown> };
    return {
      statusCode: 200,
      body: { success: true, data: { info: data.info } },
    };
  } catch {
    return {
      statusCode: 502,
      body: {
        success: false,
        error: { code: 'PYPI_ERROR', message: 'Failed to query PyPI' },
      },
    };
  }
};

// ============================================================
//  Tests
// ============================================================

describe('PyPI search handler', () => {
  it('should return 400 for empty package name', async () => {
    const result = await handlePypiSearch('');
    expect(result.statusCode).toBe(400);
    expect(result.body.success).toBe(false);
  });

  it('should return 400 for whitespace-only package name', async () => {
    const result = await handlePypiSearch('   ');
    expect(result.statusCode).toBe(400);
  });

  it('should return package info for valid package', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          info: {
            name: 'pandas',
            version: '2.1.0',
            summary: 'Powerful data structures for data analysis.',
          },
        }),
    });

    const result = await handlePypiSearch('pandas');

    expect(result.statusCode).toBe(200);
    expect(result.body.success).toBe(true);

    const data = result.body as {
      success: true;
      data: { info: { name: string; version: string; summary: string } };
    };
    expect(data.data.info.name).toBe('pandas');
    expect(data.data.info.version).toBe('2.1.0');
  });

  it('should return 404 when package is not found', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 404,
    });

    const result = await handlePypiSearch('nonexistent-package-xyz');

    expect(result.statusCode).toBe(404);
    expect(result.body.success).toBe(false);

    const body = result.body as { success: false; error: { code: string } };
    expect(body.error.code).toBe('PACKAGE_NOT_FOUND');
  });

  it('should return 502 when fetch throws network error', async () => {
    mockFetch.mockRejectedValue(new Error('Network timeout'));

    const result = await handlePypiSearch('some-package');

    expect(result.statusCode).toBe(502);
    expect(result.body.success).toBe(false);

    const body = result.body as { success: false; error: { code: string } };
    expect(body.error.code).toBe('PYPI_ERROR');
  });

  it('should encode the package name in the URL', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          info: { name: 'my-package', version: '1.0.0', summary: 'Test' },
        }),
    });

    await handlePypiSearch('my-package');

    expect(mockFetch).toHaveBeenCalledWith('https://pypi.org/pypi/my-package/json');
  });

  it('should url-encode special characters in package name', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          info: { name: 'test', version: '1.0.0', summary: '' },
        }),
    });

    await handlePypiSearch('pack age');

    expect(mockFetch).toHaveBeenCalledWith('https://pypi.org/pypi/pack%20age/json');
  });
});
