import { describe, expect, it, vi } from 'vitest';

import {
  forgetSessionToken,
  parseTokenHash,
  readSessionToken,
  takeTokenFromAddress,
} from './session-token';
import type { TokenStorage } from './session-token';

function memoryStorage(): TokenStorage & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

describe('parseTokenHash', () => {
  it('should read the token of a session link', () => {
    expect(parseTokenHash('#token=abc-DEF_123')).toBe('abc-DEF_123');
  });

  it('should ignore every other fragment', () => {
    expect(parseTokenHash('')).toBeNull();
    expect(parseTokenHash('#/code/project%3A.')).toBeNull();
    expect(parseTokenHash('#token=')).toBeNull();
    expect(parseTokenHash('#token=a b')).toBeNull();
    expect(parseTokenHash('#token=abc&x=1')).toBeNull();
  });
});

describe('takeTokenFromAddress', () => {
  it('should keep the token for the tab and take it out of the address', () => {
    const storage = memoryStorage();
    const replace = vi.fn();

    const taken = takeTokenFromAddress(
      { hash: '#token=abc123', pathname: '/', search: '' },
      storage,
      replace,
    );

    expect(taken).toBe(true);
    expect(readSessionToken(storage)).toBe('abc123');
    expect(replace).toHaveBeenCalledWith('/');
  });

  it('should leave an ordinary address alone', () => {
    const storage = memoryStorage();
    const replace = vi.fn();

    expect(
      takeTokenFromAddress(
        { hash: '#/code/project%3A.', pathname: '/', search: '' },
        storage,
        replace,
      ),
    ).toBe(false);
    expect(readSessionToken(storage)).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });

  it('should still clean the address when storage is blocked', () => {
    const replace = vi.fn();
    const blocked: TokenStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };

    expect(
      takeTokenFromAddress({ hash: '#token=abc', pathname: '/', search: '' }, blocked, replace),
    ).toBe(true);
    expect(replace).toHaveBeenCalledWith('/');
    expect(readSessionToken(blocked)).toBeNull();
    expect(() => {
      forgetSessionToken(blocked);
    }).not.toThrow();
  });
});

describe('forgetSessionToken', () => {
  it('should drop the token', () => {
    const storage = memoryStorage();
    takeTokenFromAddress({ hash: '#token=abc', pathname: '/', search: '' }, storage, vi.fn());

    forgetSessionToken(storage);

    expect(readSessionToken(storage)).toBeNull();
  });
});
