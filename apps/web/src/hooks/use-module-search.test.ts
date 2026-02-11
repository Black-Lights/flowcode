import { beforeEach, describe, expect, it, vi } from 'vitest';

// ============================================================
//  PyPI Search Function Testing
//  (Tests the searchPyPI logic extracted from use-module-search)
// ============================================================

const mockFetch = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', mockFetch);
  mockFetch.mockReset();
});

/**
 * Extracted PyPI search logic (mirrors the implementation in use-module-search.ts).
 */
const searchPyPI = async (
  query: string,
): Promise<{ name: string; version: string; description: string; found: boolean } | null> => {
  try {
    const response = await fetch(`/api/v1/pypi/search/${encodeURIComponent(query)}`);
    if (!response.ok) return null;

    const data = (await response.json()) as {
      success: boolean;
      data: { info: { name: string; version: string; summary: string } };
    };

    if (!data.success) return null;

    return {
      name: data.data.info.name,
      version: data.data.info.version,
      description: data.data.info.summary,
      found: true,
    };
  } catch {
    return null;
  }
};

describe('searchPyPI', () => {
  it('should return PyPI result for valid package', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          success: true,
          data: {
            info: {
              name: 'numpy',
              version: '1.26.0',
              summary: 'Fundamental package for array computing.',
            },
          },
        }),
    });

    const result = await searchPyPI('numpy');

    expect(result).not.toBeNull();
    expect(result?.name).toBe('numpy');
    expect(result?.version).toBe('1.26.0');
    expect(result?.found).toBe(true);
  });

  it('should return null when response is not ok', async () => {
    mockFetch.mockResolvedValue({ ok: false });

    const result = await searchPyPI('nonexistent');
    expect(result).toBeNull();
  });

  it('should return null when fetch throws', async () => {
    mockFetch.mockRejectedValue(new Error('Network error'));

    const result = await searchPyPI('some-package');
    expect(result).toBeNull();
  });

  it('should return null when success is false', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ success: false }),
    });

    const result = await searchPyPI('invalid');
    expect(result).toBeNull();
  });

  it('should call the correct API endpoint', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          success: true,
          data: {
            info: { name: 'test', version: '1.0', summary: '' },
          },
        }),
    });

    await searchPyPI('test-pkg');

    expect(mockFetch).toHaveBeenCalledWith('/api/v1/pypi/search/test-pkg');
  });
});
