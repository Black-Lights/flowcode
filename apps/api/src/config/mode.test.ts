import { describe, expect, it } from 'vitest';

import { DEFAULT_LOCAL_ORIGINS, resolveAppMode, resolveTrustedOrigins } from './mode';

describe('resolveAppMode', () => {
  it('should be local only when FLOWCODE_MODE says so', () => {
    expect(resolveAppMode({ FLOWCODE_MODE: 'local' })).toBe('local');
    expect(resolveAppMode({ FLOWCODE_MODE: ' Local ' })).toBe('local');
  });

  it('should fall back to the hosted server for anything else', () => {
    expect(resolveAppMode({})).toBe('cloud');
    expect(resolveAppMode({ FLOWCODE_MODE: 'cloud' })).toBe('cloud');
    expect(resolveAppMode({ FLOWCODE_MODE: 'desktop' })).toBe('cloud');
    expect(resolveAppMode({ FLOWCODE_MODE: '' })).toBe('cloud');
  });
});

describe('resolveTrustedOrigins', () => {
  it('should default to the web dev server on both loopback names', () => {
    expect(resolveTrustedOrigins({})).toEqual([...DEFAULT_LOCAL_ORIGINS]);
    expect(resolveTrustedOrigins({ FLOWCODE_TRUSTED_ORIGINS: ' , ' })).toEqual([
      ...DEFAULT_LOCAL_ORIGINS,
    ]);
  });

  it('should read a comma-separated list', () => {
    expect(
      resolveTrustedOrigins({ FLOWCODE_TRUSTED_ORIGINS: 'http://localhost:4000, http://a.test' }),
    ).toEqual(['http://localhost:4000', 'http://a.test']);
  });
});
