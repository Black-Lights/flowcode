import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createResponseCache } from './response-cache';

describe('createResponseCache', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ── basic set/get ───────────────────────────────────────

  it('stores and retrieves a value', () => {
    const cache = createResponseCache<string>();
    cache.set('key1', 'value1');
    expect(cache.get('key1')).toBe('value1');
  });

  it('returns null for unknown key', () => {
    const cache = createResponseCache<string>();
    expect(cache.get('missing')).toBeNull();
  });

  it('has() returns true for existing key', () => {
    const cache = createResponseCache<string>();
    cache.set('key1', 'value1');
    expect(cache.has('key1')).toBe(true);
  });

  it('has() returns false for missing key', () => {
    const cache = createResponseCache<string>();
    expect(cache.has('missing')).toBe(false);
  });

  // ── TTL expiry ──────────────────────────────────────────

  it('returns null for expired entries', () => {
    const cache = createResponseCache<string>({ ttlMs: 1_000 });
    cache.set('key1', 'value1');

    vi.advanceTimersByTime(1_001);
    expect(cache.get('key1')).toBeNull();
  });

  it('has() returns false for expired entries', () => {
    const cache = createResponseCache<string>({ ttlMs: 1_000 });
    cache.set('key1', 'value1');

    vi.advanceTimersByTime(1_001);
    expect(cache.has('key1')).toBe(false);
  });

  it('returns data before TTL expires', () => {
    const cache = createResponseCache<string>({ ttlMs: 5_000 });
    cache.set('key1', 'value1');

    vi.advanceTimersByTime(4_999);
    expect(cache.get('key1')).toBe('value1');
  });

  // ── LRU eviction ──────────────────────────────────────

  it('evicts least-recently-accessed entry at capacity', () => {
    const cache = createResponseCache<string>({ maxSize: 2 });

    cache.set('a', '1');
    vi.advanceTimersByTime(10);
    cache.set('b', '2');
    vi.advanceTimersByTime(10);

    // Access 'a' so 'b' becomes LRU
    cache.get('a');
    vi.advanceTimersByTime(10);

    // Adding 'c' should evict 'b' (LRU)
    cache.set('c', '3');

    expect(cache.get('a')).toBe('1');
    expect(cache.get('b')).toBeNull();
    expect(cache.get('c')).toBe('3');
  });

  it('does not evict when under capacity', () => {
    const cache = createResponseCache<string>({ maxSize: 5 });
    cache.set('a', '1');
    cache.set('b', '2');
    expect(cache.get('a')).toBe('1');
    expect(cache.get('b')).toBe('2');
  });

  // ── invalidate / clear ─────────────────────────────────

  it('invalidate() removes a specific entry', () => {
    const cache = createResponseCache<string>();
    cache.set('key1', 'value1');
    cache.set('key2', 'value2');

    expect(cache.invalidate('key1')).toBe(true);
    expect(cache.get('key1')).toBeNull();
    expect(cache.get('key2')).toBe('value2');
  });

  it('invalidate() returns false for missing key', () => {
    const cache = createResponseCache<string>();
    expect(cache.invalidate('nonexistent')).toBe(false);
  });

  it('clear() removes all entries', () => {
    const cache = createResponseCache<string>();
    cache.set('a', '1');
    cache.set('b', '2');
    cache.clear();
    expect(cache.get('a')).toBeNull();
    expect(cache.get('b')).toBeNull();
  });

  // ── size ────────────────────────────────────────────────

  it('size reflects current non-expired entries', () => {
    const cache = createResponseCache<string>({ ttlMs: 5_000 });
    cache.set('a', '1');
    cache.set('b', '2');
    expect(cache.size).toBe(2);

    vi.advanceTimersByTime(6_000);
    expect(cache.size).toBe(0);
  });

  // ── key builders ────────────────────────────────────────

  it('blockKey builds correct format with version', () => {
    const cache = createResponseCache<string>();
    expect(cache.blockKey('pandas.read_csv', '1.5.3')).toBe('block:pandas.read_csv:1.5.3');
  });

  it('blockKey defaults to "latest" when no version', () => {
    const cache = createResponseCache<string>();
    expect(cache.blockKey('pandas.read_csv')).toBe('block:pandas.read_csv:latest');
  });

  it('validationKey builds correct format', () => {
    const cache = createResponseCache<string>();
    expect(cache.validationKey('dataframe', 'number')).toBe('validate:dataframe→number');
  });

  // ── overwrite ───────────────────────────────────────────

  it('set() overwrites existing key', () => {
    const cache = createResponseCache<string>();
    cache.set('key1', 'old');
    cache.set('key1', 'new');
    expect(cache.get('key1')).toBe('new');
  });
});
